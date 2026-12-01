import { unwrap, type TypedSupabaseClient } from '@iocondo/supabase-client';
import { oggiIso } from '../home/homeLogic.ts';

/**
 * Restituisce gli ID dei palazzi visibili all'utente nelle Comunicazioni / Home:
 * - se ha ruolo PORTIERE nel condominio selezionato, include tutti i palazzi del condominio;
 * - altrimenti include esclusivamente i palazzi delle proprie unità immobiliari attive.
 */
export async function palazziVisibiliUtente(
  db: TypedSupabaseClient,
  userId: string,
  condominioId: string,
): Promise<string[]> {
  if (!userId || !condominioId) return [];

  const oggi = oggiIso();
  const [anagraficheRes, ruoliUnitaRes, ruoliPortiereRes, palazziCondominioRes] = await Promise.all([
    db
      .from('anagrafiche_unita')
      .select('unita_id')
      .eq('utente_id', userId)
      .or(`data_fine.is.null,data_fine.gte.${oggi}`),
    db
      .from('utente_entita_ruolo')
      .select('unita_id')
      .eq('utente_id', userId)
      .not('unita_id', 'is', null),
    db
      .from('utente_entita_ruolo')
      .select('condominio_id, unita_id, ruoli_piattaforma!inner(codice)')
      .eq('utente_id', userId)
      .eq('ruoli_piattaforma.codice', 'PORTIERE'),
    db.from('palazzi').select('id').eq('condominio_id', condominioId),
  ]);

  const palazziIds = unwrap(palazziCondominioRes).map((p) => p.id);
  if (palazziIds.length === 0) return [];

  const righePortiere = (ruoliPortiereRes.data ?? []) as Array<{
    condominio_id: string | null;
    unita_id: string | null;
  }>;
  if (righePortiere.some((r) => r.condominio_id === condominioId)) {
    return palazziIds;
  }

  const unitaCandidate = new Set<string>();
  for (const r of unwrap(anagraficheRes)) unitaCandidate.add(r.unita_id);
  for (const r of unwrap(ruoliUnitaRes)) if (r.unita_id) unitaCandidate.add(r.unita_id);
  if (unitaCandidate.size === 0) return [];

  const unita = unwrap(
    await db
      .from('unita_immobiliari')
      .select('id, palazzo_id')
      .in('id', [...unitaCandidate])
      .in('palazzo_id', palazziIds),
  );

  // Portiere assegnato su un'unità specifica di questo condominio vede comunque tutti i palazzi del condominio.
  const unitaSet = new Set(unita.map((u) => u.id));
  if (righePortiere.some((r) => r.unita_id && unitaSet.has(r.unita_id))) {
    return palazziIds;
  }

  return [...new Set(unita.map((u) => u.palazzo_id))];
}
