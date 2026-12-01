import type { TypedSupabaseClient } from '@iocondo/supabase-client';
import { oggiIso } from '../home/homeLogic.ts';

/**
 * Individua tutti i destinatari residenti (`CONDOMINO` e `PORTIERE`) di un condominio
 * o di un singolo palazzo, escludendo sempre l'attore dell'azione e gli amministratori (`ADMIN`)
 * del condominio (che non devono ricevere notifiche su assemblee, comunicazioni o raccolta).
 */
export async function risolviDestinatariResidentiCondominio(
  db: TypedSupabaseClient,
  params: {
    condominioId: string;
    palazzoId?: string | null;
    escludiUtenteId?: string | null;
  },
): Promise<string[]> {
  const oggi = oggiIso();
  const destinatariSet = new Set<string>();
  const adminSet = new Set<string>();

  const [condominioRes, ruoliCondominioRes, palazziRes] = await Promise.all([
    db.from('condomini').select('admin_id').eq('id', params.condominioId).maybeSingle(),
    db
      .from('utente_entita_ruolo')
      .select('utente_id, ruoli_piattaforma!inner(codice)')
      .eq('condominio_id', params.condominioId),
    db.from('palazzi').select('id').eq('condominio_id', params.condominioId),
  ]);

  const condoAdminId = (condominioRes.data as { admin_id?: string | null } | null)?.admin_id ?? null;
  if (condoAdminId) adminSet.add(condoAdminId);

  for (const r of (ruoliCondominioRes.data ?? []) as Array<{
    utente_id: string | null;
    ruoli_piattaforma?: { codice?: string } | null;
  }>) {
    if (!r.utente_id) continue;
    const codice = r.ruoli_piattaforma?.codice;
    if (codice === 'ADMIN') {
      adminSet.add(r.utente_id);
    } else if (codice === 'PORTIERE' || (!params.palazzoId && codice === 'CONDOMINO')) {
      destinatariSet.add(r.utente_id);
    }
  }

  const tuttiPalazziIds = (palazziRes.data ?? []).map((p) => p.id);
  const palazziTargetIds = params.palazzoId ? [params.palazzoId] : tuttiPalazziIds;

  if (palazziTargetIds.length > 0) {
    const { data: unitaTarget } = await db
      .from('unita_immobiliari')
      .select('id')
      .in('palazzo_id', palazziTargetIds);

    const unitaTargetIds = (unitaTarget ?? []).map((u) => u.id);
    for (let i = 0; i < unitaTargetIds.length; i += 150) {
      const chunkIds = unitaTargetIds.slice(i, i + 150);
      const [anagraficheRes, ruoliUnitaRes] = await Promise.all([
        db
          .from('anagrafiche_unita')
          .select('utente_id')
          .in('unita_id', chunkIds)
          .or(`data_fine.is.null,data_fine.gte.${oggi}`),
        db
          .from('utente_entita_ruolo')
          .select('utente_id')
          .in('unita_id', chunkIds),
      ]);

      for (const a of anagraficheRes.data ?? []) {
        if (a.utente_id) destinatariSet.add(a.utente_id);
      }
      for (const r of ruoliUnitaRes.data ?? []) {
        if (r.utente_id) destinatariSet.add(r.utente_id);
      }
    }
  }

  // Eventuali portieri assegnati solo tramite unità in altri palazzi dello stesso condominio
  if (params.palazzoId && tuttiPalazziIds.length > 0) {
    const { data: tutteUnita } = await db
      .from('unita_immobiliari')
      .select('id')
      .in('palazzo_id', tuttiPalazziIds);
    const tutteUnitaIds = (tutteUnita ?? []).map((u) => u.id);
    for (let i = 0; i < tutteUnitaIds.length; i += 150) {
      const chunkIds = tutteUnitaIds.slice(i, i + 150);
      const { data: portieriUnita } = await db
        .from('utente_entita_ruolo')
        .select('utente_id, ruoli_piattaforma!inner(codice)')
        .in('unita_id', chunkIds)
        .eq('ruoli_piattaforma.codice', 'PORTIERE');
      for (const p of (portieriUnita ?? []) as Array<{ utente_id: string | null }>) {
        if (p.utente_id) destinatariSet.add(p.utente_id);
      }
    }
  }

  for (const adminId of adminSet) {
    destinatariSet.delete(adminId);
  }
  if (params.escludiUtenteId) {
    destinatariSet.delete(params.escludiUtenteId);
  }

  return [...destinatariSet];
}

/**
 * Inserisce notifiche in `public.notifiche` evitando duplicati qualora un trigger DB
 * abbia già generato le righe per lo stesso riferimento (e titolo opzionale).
 */
export async function inserisciNotificheInAppSeAssenti(
  db: TypedSupabaseClient,
  params: {
    condominioId: string;
    userIds: readonly string[];
    titolo: string;
    corpo: string | null;
    tipo: string;
    riferimentoTabella: string;
    riferimentoId: string;
    chiaveTitoloDedup?: string;
  },
): Promise<number> {
  if (params.userIds.length === 0) return 0;

  const giaNotificati = new Set<string>();
  for (let i = 0; i < params.userIds.length; i += 150) {
    const chunkUids = params.userIds.slice(i, i + 150);
    let q = db
      .from('notifiche')
      .select('utente_id')
      .eq('riferimento_tabella', params.riferimentoTabella)
      .eq('riferimento_id', params.riferimentoId)
      .in('utente_id', chunkUids);
    if (params.chiaveTitoloDedup) {
      q = q.eq('titolo', params.chiaveTitoloDedup);
    }
    const { data: esistenti } = await q;
    for (const e of esistenti ?? []) {
      if (e.utente_id) giaNotificati.add(e.utente_id);
    }
  }

  const daInserire = params.userIds.filter((uid) => !giaNotificati.has(uid));
  if (daInserire.length === 0) return 0;

  const righe = daInserire.map((utenteId) => ({
    utente_id: utenteId,
    condominio_id: params.condominioId,
    titolo: params.titolo,
    corpo: params.corpo,
    tipo: params.tipo,
    riferimento_tabella: params.riferimentoTabella,
    riferimento_id: params.riferimentoId,
    letta: false,
  }));

  let inserite = 0;
  for (let i = 0; i < righe.length; i += 500) {
    const blocco = righe.slice(i, i + 500);
    const { error } = await db.from('notifiche').insert(blocco);
    if (error) {
      console.warn('Avviso: inserimento notifiche non riuscito:', error.message);
      continue;
    }
    inserite += blocco.length;
  }

  return inserite;
}
