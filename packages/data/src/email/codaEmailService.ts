import { invokeFunction, unwrap, type TypedSupabaseClient } from '@iocondo/supabase-client';
import type { ICodaEmail } from '@iocondo/shared-types';
import {
  costruisciMittenteAmministratore,
  isEmailValida,
  type MittenteAmministratore,
  type TipoEventoEmail,
} from './codaEmailLogic.ts';

export interface AccodaEmailInput {
  condominioId: string;
  tipoEvento: TipoEventoEmail;
  riferimentoId: string;
  riferimentoIds?: string[];
  secondaConvocazione?: string | null;
  unitaId?: string | null;
  esercizioId?: string | null;
  /** Se true, ricava subito i destinatari tramite RLS senza chiamare prima la Edge Function (es. BOZZA). */
  preferisciLocale?: boolean;
}

export interface AccodaEmailResult {
  accodate: number;
  saltate_senza_email: number;
  from_email: string;
  reply_to_email: string | null;
  worker_avviato: boolean;
}

export interface DestinatarioEmailAnteprima {
  email: string;
  nome: string | null;
}

export interface AnteprimaDestinatariResult {
  destinatari: DestinatarioEmailAnteprima[];
  saltate_senza_email: number;
}

export interface ElaboraCodaResult {
  claimed: number;
  sent: number;
  retried: number;
  failed: number;
}

export interface AnteprimaMittenteAdmin {
  nomeCognome: string | null;
  email: string | null;
  mittente: MittenteAmministratore;
}

async function risolviDestinatariCondominioFallback(
  db: TypedSupabaseClient,
  condominioId: string,
): Promise<DestinatarioEmailAnteprima[]> {
  let callerUserId: string | null = null;
  try {
    const authRes = await db.auth.getUser();
    callerUserId = authRes?.data?.user?.id ?? null;
  } catch {
    callerUserId = null;
  }

  const userIds = new Set<string>();
  const oggi = new Date().toISOString().slice(0, 10);

  const [condRoles, palazzi] = await Promise.all([
    db.from('utente_entita_ruolo').select('utente_id').eq('condominio_id', condominioId),
    db.from('palazzi').select('id').eq('condominio_id', condominioId),
  ]);

  for (const r of condRoles.data ?? []) {
    if (r.utente_id) userIds.add(r.utente_id);
  }

  const palazziIds = (palazzi.data ?? []).map((p) => p.id);
  if (palazziIds.length > 0) {
    const { data: unita } = await db
      .from('unita_immobiliari')
      .select('id')
      .in('palazzo_id', palazziIds);
    const unitaIds = (unita ?? []).map((u) => u.id);
    if (unitaIds.length > 0) {
      const [unitRoles, anag] = await Promise.all([
        db.from('utente_entita_ruolo').select('utente_id').in('unita_id', unitaIds),
        db
          .from('anagrafiche_unita')
          .select('utente_id')
          .in('unita_id', unitaIds)
          .or(`data_fine.is.null,data_fine.gte.${oggi}`),
      ]);
      for (const r of unitRoles.data ?? []) {
        if (r.utente_id) userIds.add(r.utente_id);
      }
      for (const a of anag.data ?? []) {
        if (a.utente_id) userIds.add(a.utente_id);
      }
    }
  }

  if (callerUserId) userIds.delete(callerUserId);

  const idsList = [...userIds];
  if (idsList.length === 0) return [];

  const { data: utenti } = await db
    .from('utenti')
    .select('id, email, nome_cognome')
    .in('id', idsList);

  const mappa = new Map<string, DestinatarioEmailAnteprima>();
  for (const u of utenti ?? []) {
    if (isEmailValida(u.email)) {
      const emailNorm = u.email.trim().toLowerCase();
      if (!mappa.has(emailNorm)) {
        mappa.set(emailNorm, {
          email: emailNorm,
          nome: u.nome_cognome ?? null,
        });
      }
    }
  }

  return [...mappa.values()].sort((a, b) =>
    (a.nome ?? a.email).localeCompare(b.nome ?? b.email, 'it'),
  );
}

/**
 * Servizio per l'accodamento email via Edge Function `accoda-email`,
 * l'elaborazione batch tramite `invia-coda-email` e la consultazione dei log `coda_email`.
 */
export function createCodaEmailService(db: TypedSupabaseClient) {
  return {
    /**
     * Elenco ultimi invii in `public.coda_email` per il condominio attivo.
     */
    async listCodaEmail(condominioId: string, limit = 100): Promise<ICodaEmail[]> {
      const rows = unwrap(
        await db
          .from('coda_email')
          .select('*')
          .eq('condominio_id', condominioId)
          .order('created_at', { ascending: false })
          .limit(limit),
      );
      return rows ?? [];
    },

    /**
     * Ricava in sola lettura i dati dell'amministratore del condominio attivo
     * per mostrare l'anteprima di `From` e `Reply-To` nella vista Log & Coda Email.
     */
    async getAnteprimaMittente(
      condominioId: string,
      utenteCorrenteId?: string | null,
    ): Promise<AnteprimaMittenteAdmin> {
      const { data: condominio } = await db
        .from('condomini')
        .select('admin_id')
        .eq('id', condominioId)
        .maybeSingle();

      const adminId = utenteCorrenteId || condominio?.admin_id || null;
      let nomeCognome: string | null = null;
      let email: string | null = null;

      if (adminId) {
        const { data: utente } = await db
          .from('utenti')
          .select('nome_cognome, email')
          .eq('id', adminId)
          .maybeSingle();
        nomeCognome = utente?.nome_cognome ?? null;
        email = utente?.email ?? null;
      }

      return {
        nomeCognome,
        email,
        mittente: costruisciMittenteAmministratore({
          nomeCognome,
          email,
        }),
      };
    },

    /**
     * Accoda le email per un evento (`BOLLETTINO_EMESSO`, `CONVOCAZIONE_ASSEMBLEA`, `COMUNICAZIONE_IMPORTANTE`).
     */
    async accodaEmail(input: AccodaEmailInput): Promise<AccodaEmailResult> {
      return await invokeFunction<AccodaEmailResult>(db, 'accoda-email', {
        condominio_id: input.condominioId,
        tipo_evento: input.tipoEvento,
        riferimento_id: input.riferimentoId,
        riferimento_ids: input.riferimentoIds,
        seconda_convocazione: input.secondaConvocazione ?? null,
        unita_id: input.unitaId ?? null,
        esercizio_id: input.esercizioId ?? null,
      });
    },

    /**
     * Destinatari che riceverebbero l'email per l'evento, senza accodare nulla (es. per la conferma).
     * Se la Edge Function fallisce (es. assemblea ancora in BOZZA prima del deploy) o non restituisce
     * destinatari per convocazione condominiale, ricava l'anteprima in sola lettura tramite RLS.
     */
    async anteprimaDestinatari(input: AccodaEmailInput): Promise<AnteprimaDestinatariResult> {
      if (input.preferisciLocale) {
        const destinatari = await risolviDestinatariCondominioFallback(db, input.condominioId);
        return { destinatari, saltate_senza_email: 0 };
      }

      try {
        const res = await invokeFunction<AnteprimaDestinatariResult>(db, 'accoda-email', {
          condominio_id: input.condominioId,
          tipo_evento: input.tipoEvento,
          riferimento_id: input.riferimentoId,
          riferimento_ids: input.riferimentoIds,
          seconda_convocazione: input.secondaConvocazione ?? null,
          anteprima: true,
        });
        if (res?.destinatari && (res.destinatari.length > 0 || input.tipoEvento !== 'CONVOCAZIONE_ASSEMBLEA')) {
          return res;
        }
        const fallback = await risolviDestinatariCondominioFallback(db, input.condominioId);
        return {
          destinatari: fallback,
          saltate_senza_email: res?.saltate_senza_email ?? 0,
        };
      } catch (err) {
        if (input.tipoEvento !== 'CONVOCAZIONE_ASSEMBLEA') {
          throw err;
        }
        const fallback = await risolviDestinatariCondominioFallback(db, input.condominioId);
        return {
          destinatari: fallback,
          saltate_senza_email: 0,
        };
      }
    },

    /**
     * Annulla un'email ancora in coda (stato PENDING o FAILED): passa a CANCELLED e non viene piu' inviata.
     * Il controllo dei permessi e' sul database (RPC `annulla_email_coda`, script 17).
     * Restituisce false se l'email non era piu' annullabile (gia' inviata o in invio).
     */
    async annullaEmail(id: string): Promise<boolean> {
      const { data, error } = await (db.rpc as any)('annulla_email_coda', { p_id: id });
      if (error) throw new Error(error.message);
      return data === true;
    },

    /**
     * Avvia manualmente l'elaborazione della coda email per il condominio attivo.
     */
    async elaboraCodaOra(condominioId: string, limit = 25): Promise<ElaboraCodaResult> {
      return await invokeFunction<ElaboraCodaResult>(db, 'invia-coda-email', {
        condominio_id: condominioId,
        limit,
      });
    },

    /**
     * Rimette in coda le email `FAILED` del condominio attivo e avvia subito un giro di invio.
     */
    async riprovaFallite(condominioId: string, limit = 25): Promise<ElaboraCodaResult> {
      return await invokeFunction<ElaboraCodaResult>(db, 'invia-coda-email', {
        condominio_id: condominioId,
        action: 'retry_failed',
        limit,
      });
    },
  };
}

export type CodaEmailService = ReturnType<typeof createCodaEmailService>;
