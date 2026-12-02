import { assertOk, invokeFunction, unwrap, type TypedSupabaseClient } from '@iocondo/supabase-client';
import {
  etichettaRuoloInvitoAdmin,
  ruoloInvitoDaFlags,
  trasformaInvitoRawInView,
  type InvitoPendenteRaw,
  type RigaInvitoAdminView,
  type RuoloInvitabileAdmin,
} from './invitiAdminLogic.ts';

export interface NuovoInvitoAdminInput {
  email: string;
  /** Nome e cognome del destinatario: pre-popola il profilo utente alla registrazione. */
  nomeCognome: string;
  ruolo: RuoloInvitabileAdmin;
  condominioId: string;
  unitaId?: string | null;
  flagPortiere?: boolean;
}

export interface AggiornaRuoloInvitoInput {
  token: string;
  condominioId: string;
  email: string;
  stato: RigaInvitoAdminView['stato'];
  utenteId?: string | null;
  unitaId?: string | null;
  ruoloCondomino: boolean;
  ruoloPortiere: boolean;
}

export interface OpzioneUnitaInvito {
  id: string;
  label: string;
  palazzoId: string;
  palazzoNome: string;
  interno: string;
}

interface RuoliUtenteLive {
  utenteId: string;
  nomeCognome: string | null;
  hasCondomino: boolean;
  hasPortiere: boolean;
}

function dataIsoOggi(): string {
  return new Date().toISOString().slice(0, 10);
}

function dataIsoIeri(oggi: string): string {
  const d = new Date(`${oggi}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

async function elencaUnitaIdsCondominio(
  db: TypedSupabaseClient,
  condominioId: string,
): Promise<string[]> {
  const palazzi = unwrap(
    await db.from('palazzi').select('id').eq('condominio_id', condominioId),
  );
  if (palazzi.length === 0) return [];
  const unita = unwrap(
    await db
      .from('unita_immobiliari')
      .select('id')
      .in('palazzo_id', palazzi.map((p) => p.id)),
  );
  return unita.map((u) => u.id);
}

async function caricaMappaRuoliAttivi(
  db: TypedSupabaseClient,
  condominioId: string,
): Promise<Map<string, RuoliUtenteLive>> {
  const mappa = new Map<string, RuoliUtenteLive>();
  const oggi = dataIsoOggi();
  const unitaIds = await elencaUnitaIdsCondominio(db, condominioId);

  const [ruoliCondRes, ruoliUnitaRes, anagAttiveRes] = await Promise.all([
    db
      .from('utente_entita_ruolo')
      .select('utente_id, ruoli_piattaforma!inner(codice)')
      .eq('condominio_id', condominioId),
    unitaIds.length > 0
      ? db
          .from('utente_entita_ruolo')
          .select('utente_id, ruoli_piattaforma!inner(codice)')
          .in('unita_id', unitaIds)
      : Promise.resolve({ data: [], error: null }),
    unitaIds.length > 0
      ? db
          .from('anagrafiche_unita')
          .select('utente_id')
          .in('unita_id', unitaIds)
          .or(`data_fine.is.null,data_fine.gte.${oggi}`)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const perUtente = new Map<string, { condomino: boolean; portiere: boolean }>();
  const assicura = (uid: string) => {
    let cur = perUtente.get(uid);
    if (!cur) {
      cur = { condomino: false, portiere: false };
      perUtente.set(uid, cur);
    }
    return cur;
  };

  for (const r of [...(ruoliCondRes.data ?? []), ...(ruoliUnitaRes.data ?? [])] as Array<{
    utente_id: string | null;
    ruoli_piattaforma?: { codice?: string } | Array<{ codice?: string }> | null;
  }>) {
    if (!r.utente_id) continue;
    const rel = Array.isArray(r.ruoli_piattaforma)
      ? r.ruoli_piattaforma[0]
      : r.ruoli_piattaforma;
    const codice = rel?.codice;
    if (codice === 'CONDOMINO') assicura(r.utente_id).condomino = true;
    else if (codice === 'PORTIERE') assicura(r.utente_id).portiere = true;
  }

  for (const a of (anagAttiveRes.data ?? []) as Array<{ utente_id: string | null }>) {
    if (a.utente_id) assicura(a.utente_id).condomino = true;
  }

  const userIds = [...perUtente.keys()];
  if (userIds.length === 0) return mappa;

  const { data: utenti } = await db
    .from('utenti')
    .select('id, email, nome_cognome')
    .in('id', userIds);

  for (const u of (utenti ?? []) as Array<{
    id: string;
    email: string | null;
    nome_cognome: string | null;
  }>) {
    const emailNorm = u.email?.trim().toLowerCase();
    const flags = perUtente.get(u.id);
    if (!emailNorm || !flags) continue;
    mappa.set(emailNorm, {
      utenteId: u.id,
      nomeCognome: u.nome_cognome ?? null,
      hasCondomino: flags.condomino,
      hasPortiere: flags.portiere,
    });
  }

  return mappa;
}

export function createInvitiAdminService(db: TypedSupabaseClient) {
  return {
    /**
     * Lettura degli inviti del condominio attivo da `inviti_pendenti` con JOIN/relazione
     * su `unita_immobiliari`, `palazzi` e `ruoli_piattaforma`.
     */
    async list(condominioId: string): Promise<RigaInvitoAdminView[]> {
      const res = unwrap(
        await db
          .from('inviti_pendenti')
          .select(`
            token,
            email,
            ruolo_proposto,
            flag_portiere,
            condominio_id,
            unita_id,
            scadenza,
            accettato_at,
            ruoli_piattaforma:ruolo_proposto (
              id,
              codice
            ),
            unita_immobiliari:unita_id (
              id,
              interno,
              piano,
              palazzi:palazzo_id (
                id,
                nome_identificativo
              )
            )
          `)
          .eq('condominio_id', condominioId)
          .order('scadenza', { ascending: false }),
      );

      const righe = (res as unknown as InvitoPendenteRaw[]) ?? [];
      const adesso = new Date();
      let mappaLive = new Map<string, RuoliUtenteLive>();
      try {
        mappaLive = await caricaMappaRuoliAttivi(db, condominioId);
      } catch {
        // Fallback trasparente sui dati storici dell'invito se la lettura ruoli live non è disponibile.
      }

      return righe.map((r) => {
        const view = trasformaInvitoRawInView(r, adesso);
        const live = mappaLive.get(view.email.trim().toLowerCase());
        if (!live || view.ruoloCodice === 'ADMIN') {
          return view;
        }
        const ruoloLive = ruoloInvitoDaFlags(live.hasCondomino, live.hasPortiere);
        if (!ruoloLive) {
          return {
            ...view,
            utenteId: live.utenteId,
            nomeCognome: live.nomeCognome,
          };
        }
        return {
          ...view,
          utenteId: live.utenteId,
          nomeCognome: live.nomeCognome,
          ruoloCodice: ruoloLive.ruoloCodice,
          flagPortiere: ruoloLive.flagPortiere,
          ruoloEtichetta: etichettaRuoloInvitoAdmin(
            ruoloLive.ruoloCodice,
            ruoloLive.flagPortiere,
          ),
          unitaId: ruoloLive.ruoloCodice === 'PORTIERE' ? null : view.unitaId,
          unitaEtichetta:
            ruoloLive.ruoloCodice === 'PORTIERE' ? 'Personale condominiale' : view.unitaEtichetta,
        };
      });
    },

    /**
     * Carica le unità del condominio raggruppate per Edificio/Scala/Interno
     * per popolare il menu a tendina dinamico della modale di invito.
     */
    async listUnita(condominioId: string): Promise<OpzioneUnitaInvito[]> {
      const palazzi = unwrap(
        await db
          .from('palazzi')
          .select('id, nome_identificativo')
          .eq('condominio_id', condominioId)
          .order('nome_identificativo'),
      );

      if (palazzi.length === 0) return [];
      const palazzoIds = palazzi.map((p) => p.id);
      const nomePalazzoDi = new Map(palazzi.map((p) => [p.id, p.nome_identificativo]));

      // Carica scale/colonne per arricchire l'etichetta
      const scale = unwrap(
        await db
          .from('scale_colonne')
          .select('id, palazzo_id, nome, tipo')
          .in('palazzo_id', palazzoIds),
      );
      const nomeScalaDi = new Map(scale.map((s) => [s.id, s.nome]));

      const unita = unwrap(
        await db
          .from('unita_immobiliari')
          .select('id, palazzo_id, scala_colonna_id, interno, piano')
          .in('palazzo_id', palazzoIds)
          .order('interno'),
      );

      return unita
        .map((u) => {
          const palazzoNome = nomePalazzoDi.get(u.palazzo_id) ?? 'Edificio';
          const scalaNome = u.scala_colonna_id ? nomeScalaDi.get(u.scala_colonna_id) : null;
          const parteScala = scalaNome ? ` • Scala ${scalaNome}` : '';
          const partePiano = u.piano != null ? ` (P. ${u.piano})` : '';
          const label = `${palazzoNome}${parteScala} • Int. ${u.interno}${partePiano}`;

          return {
            id: u.id,
            label,
            palazzoId: u.palazzo_id,
            palazzoNome,
            interno: u.interno,
          };
        })
        .sort((a, b) => a.label.localeCompare(b.label, 'it', { numeric: true }));
    },

    /**
     * Invocazione Edge Function `invita-utente` (`supabase.functions.invoke('invita-utente', { body: ... })`).
     * Ritorna messaggio uniforme "Invito registrato." come da requisiti di sicurezza.
     * Dispone di fallback sicuro sulla RPC `crea_invito` se la funzione edge non è raggiungibile.
     */
    async invia(invito: NuovoInvitoAdminInput): Promise<{ messaggio: string }> {
      try {
        await invokeFunction<{ ok: true }>(db, 'invita-utente', {
          email: invito.email.trim().toLowerCase(),
          // Va nei metadati dell'invito: il trigger handle_new_user lo copia in utenti.nome_cognome.
          nome_cognome: invito.nomeCognome.trim(),
          ruolo: invito.ruolo,
          condominio_id: invito.condominioId,
          unita_id: invito.unitaId ?? null,
          flag_portiere: Boolean(invito.flagPortiere),
        });
      } catch (err: unknown) {
        // Fallback resiliente: esecuzione diretta della RPC crea_invito controllata da DB (auth.uid())
        const { error } = await (db.rpc as any)('crea_invito', {
          p_email: invito.email.trim().toLowerCase(),
          p_ruolo: invito.ruolo,
          p_condominio: invito.condominioId,
          p_unita: invito.unitaId ?? null,
          p_flag_portiere: Boolean(invito.flagPortiere),
        });
        if (error) {
          throw err;
        }
      }

      return { messaggio: 'Invito registrato.' };
    },

    /**
     * Azione di revoca/eliminazione invito pendente su `inviti_pendenti`.
     */
    async revoca(token: string): Promise<void> {
      assertOk(await db.from('inviti_pendenti').delete().eq('token', token));
    },

    /**
     * Azione di sollecito invito (reinvio email e aggiornamento scadenza a +7 giorni).
     * In conformità con le policy di sicurezza di 08_inviti_sicuri.sql, la scrittura
     * passa da Edge Function o dalla RPC `crea_invito`.
     */
    async sollecita(invito: {
      token: string;
      email: string;
      ruolo: RuoloInvitabileAdmin;
      condominioId: string;
      unitaId?: string | null;
      flagPortiere?: boolean;
    }): Promise<void> {
      try {
        await invokeFunction<{ ok: true }>(db, 'invita-utente', {
          email: invito.email.trim().toLowerCase(),
          ruolo: invito.ruolo,
          condominio_id: invito.condominioId,
          unita_id: invito.unitaId ?? null,
          flag_portiere: Boolean(invito.flagPortiere),
        });
      } catch {
        const { error } = await (db.rpc as any)('crea_invito', {
          p_email: invito.email.trim().toLowerCase(),
          p_ruolo: invito.ruolo,
          p_condominio: invito.condominioId,
          p_unita: invito.unitaId ?? null,
          p_flag_portiere: Boolean(invito.flagPortiere),
        });
        if (error) {
          throw error;
        }
      }
    },

    /**
     * Azione di rinnovo invito scaduto (+7 giorni e reinvio).
     */
    async rinnova(
      _token: string,
      invito?: {
        email: string;
        ruolo: RuoloInvitabileAdmin;
        condominioId: string;
        unitaId?: string | null;
        flagPortiere?: boolean;
      },
    ): Promise<void> {
      if (invito) {
        try {
          await invokeFunction<{ ok: true }>(db, 'invita-utente', {
            email: invito.email.trim().toLowerCase(),
            ruolo: invito.ruolo,
            condominio_id: invito.condominioId,
            unita_id: invito.unitaId ?? null,
            flag_portiere: Boolean(invito.flagPortiere),
          });
        } catch {
          const { error } = await (db.rpc as any)('crea_invito', {
            p_email: invito.email.trim().toLowerCase(),
            p_ruolo: invito.ruolo,
            p_condominio: invito.condominioId,
            p_unita: invito.unitaId ?? null,
            p_flag_portiere: Boolean(invito.flagPortiere),
          });
          if (error) {
            throw error;
          }
        }
      }
    },

    /**
     * Aggiorna i ruoli (`Condòmino`, `Portiere` o entrambi) di un utente già registrato
     * o di un invito ancora pendente/scaduto nel condominio attivo.
     */
    async aggiornaRuolo(input: AggiornaRuoloInvitoInput): Promise<{
      ruoloCodice: 'CONDOMINO' | 'PORTIERE';
      flagPortiere: boolean;
      ruoloEtichetta: string;
    }> {
      const target = ruoloInvitoDaFlags(input.ruoloCondomino, input.ruoloPortiere);
      if (!target) {
        throw new Error('Seleziona almeno un ruolo: Condòmino e/o Portiere.');
      }

      const emailNorm = input.email.trim().toLowerCase();
      let utenteId = input.utenteId ?? null;
      if (!utenteId && input.stato === 'ACCETTATO') {
        const { data: utenteRow } = await db
          .from('utenti')
          .select('id')
          .ilike('email', emailNorm)
          .maybeSingle();
        utenteId = utenteRow?.id ?? null;
      }

      if (utenteId) {
        const ruoliPiattaforma = unwrap(
          await db
            .from('ruoli_piattaforma')
            .select('id, codice')
            .in('codice', ['CONDOMINO', 'PORTIERE']),
        );
        const ruoloIdDi = new Map(ruoliPiattaforma.map((r) => [r.codice, r.id]));
        const condominoRoleId = ruoloIdDi.get('CONDOMINO');
        const portiereRoleId = ruoloIdDi.get('PORTIERE');
        if (!condominoRoleId || !portiereRoleId) {
          throw new Error('Ruoli piattaforma non disponibili.');
        }

        const unitaIds = await elencaUnitaIdsCondominio(db, input.condominioId);
        const [ruoliCondRes, ruoliUnitaRes] = await Promise.all([
          db
            .from('utente_entita_ruolo')
            .select('id, ruolo_id, condominio_id, unita_id')
            .eq('utente_id', utenteId)
            .eq('condominio_id', input.condominioId),
          unitaIds.length > 0
            ? db
                .from('utente_entita_ruolo')
                .select('id, ruolo_id, condominio_id, unita_id')
                .eq('utente_id', utenteId)
                .in('unita_id', unitaIds)
            : Promise.resolve({ data: [], error: null }),
        ]);

        const perId = new Map<string, { id: string; ruolo_id: string }>();
        for (const r of [...unwrap(ruoliCondRes), ...(ruoliUnitaRes.data ?? [])]) {
          perId.set(r.id, { id: r.id, ruolo_id: r.ruolo_id });
        }
        const tutteRighe = [...perId.values()];
        const condominoIds = tutteRighe
          .filter((r) => r.ruolo_id === condominoRoleId)
          .map((r) => r.id);
        const portiereIds = tutteRighe
          .filter((r) => r.ruolo_id === portiereRoleId)
          .map((r) => r.id);

        if (input.ruoloPortiere && portiereIds.length === 0) {
          assertOk(
            await db.from('utente_entita_ruolo').insert({
              utente_id: utenteId,
              ruolo_id: portiereRoleId,
              condominio_id: input.condominioId,
              unita_id: null,
            }),
          );
        } else if (!input.ruoloPortiere && portiereIds.length > 0) {
          assertOk(await db.from('utente_entita_ruolo').delete().in('id', portiereIds));
        }

        const oggi = dataIsoOggi();
        if (input.ruoloCondomino) {
          if (condominoIds.length === 0) {
            assertOk(
              await db.from('utente_entita_ruolo').insert({
                utente_id: utenteId,
                ruolo_id: condominoRoleId,
                condominio_id: input.condominioId,
                unita_id: input.unitaId ?? null,
              }),
            );
          }

          if (input.unitaId) {
            const anagEsistente = unwrap(
              await db
                .from('anagrafiche_unita')
                .select('id')
                .eq('unita_id', input.unitaId)
                .eq('utente_id', utenteId)
                .or(`data_fine.is.null,data_fine.gte.${oggi}`)
                .limit(1),
            );
            if (anagEsistente.length === 0) {
              const altriOccupanti = unwrap(
                await db
                  .from('anagrafiche_unita')
                  .select('id')
                  .eq('unita_id', input.unitaId)
                  .is('data_fine', null)
                  .limit(1),
              );
              if (altriOccupanti.length === 0) {
                assertOk(
                  await db.from('anagrafiche_unita').insert({
                    unita_id: input.unitaId,
                    utente_id: utenteId,
                    tipo_possesso: 'PROPRIETARIO',
                    quota_possesso: 100,
                    data_inizio: oggi,
                  }),
                );
              }
            }
          }
        } else {
          if (condominoIds.length > 0) {
            assertOk(await db.from('utente_entita_ruolo').delete().in('id', condominoIds));
          }
          if (unitaIds.length > 0) {
            const anagAttive = unwrap(
              await db
                .from('anagrafiche_unita')
                .select('id, data_inizio')
                .eq('utente_id', utenteId)
                .in('unita_id', unitaIds)
                .or(`data_fine.is.null,data_fine.gte.${oggi}`),
            );
            const ieri = dataIsoIeri(oggi);
            for (const a of anagAttive) {
              if (a.data_inizio > ieri) {
                assertOk(await db.from('anagrafiche_unita').delete().eq('id', a.id));
              } else {
                assertOk(
                  await db.from('anagrafiche_unita').update({ data_fine: ieri }).eq('id', a.id),
                );
              }
            }
          }
        }
      } else {
        assertOk(await db.from('inviti_pendenti').delete().eq('token', input.token));
        const { error } = await (db.rpc as any)('crea_invito', {
          p_email: emailNorm,
          p_ruolo: target.ruoloCodice,
          p_condominio: input.condominioId,
          p_unita: target.ruoloCodice === 'PORTIERE' ? null : (input.unitaId ?? null),
          p_flag_portiere: target.flagPortiere,
        });
        if (error) {
          throw error;
        }
      }

      return {
        ruoloCodice: target.ruoloCodice,
        flagPortiere: target.flagPortiere,
        ruoloEtichetta: etichettaRuoloInvitoAdmin(target.ruoloCodice, target.flagPortiere),
      };
    },
  };
}

export type InvitiAdminService = ReturnType<typeof createInvitiAdminService>;

