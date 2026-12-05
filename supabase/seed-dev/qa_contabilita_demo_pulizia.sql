-- =============================================================================
-- PULIZIA DEMO QA: rimuove TUTTO cio' che riguarda i condomini "[QA-DEMO] ..."
-- =============================================================================
-- Elimina sia i dati seminati (qa_contabilita_demo_seed.sql) sia quelli generati
-- durante i test dal browser: spese, riparti, preventivi, rate, bollettini,
-- incassi, riconciliazioni, conguagli, notifiche, coda email, audit e fornitori [QA-DEMO].
-- Non tocca i condomini reali ne' gli utenti.
-- Idempotente. Da eseguire nel SQL Editor di Supabase (ruolo postgres).
-- Nota: azzera gli importi pagati delle rate prima del DELETE perche' il trigger
-- trg_block_delete_rate_pagate blocca la cancellazione di rate pagate.
-- =============================================================================

do $cleanup_qa_contabilita_demo$
declare
  v_cond uuid[];
  v_unita uuid[];
  v_forn uuid[];
begin
  select coalesce(array_agg(id), '{}') into v_cond from public.condomini where nome like '[QA-DEMO]%';
  select coalesce(array_agg(u.id), '{}') into v_unita
    from public.unita_immobiliari u join public.palazzi p on p.id = u.palazzo_id
   where p.condominio_id = any(v_cond);
  select coalesce(array_agg(id), '{}') into v_forn
    from public.fornitori where ragione_sociale like '[QA-DEMO]%' or condominio_id = any(v_cond);

  -- Comunicazioni generate
  delete from public.notifiche where condominio_id = any(v_cond);
  delete from public.coda_email where condominio_id = any(v_cond);

  -- Morosita' e recupero crediti
  delete from public.solleciti_morosita where unita_id = any(v_unita);
  delete from public.scadenziario_recupero_crediti where condominio_id = any(v_cond) or unita_id = any(v_unita);
  delete from public.conguagli_unita where condominio_id = any(v_cond) or unita_id = any(v_unita);

  -- Incassi
  delete from public.riconciliazioni_log where condominio_id = any(v_cond);
  delete from public.pagamenti_rate where condominio_id = any(v_cond) and storno_di_id is not null;
  delete from public.pagamenti_rate where condominio_id = any(v_cond);
  delete from public.transazioni_bancarie where condominio_id = any(v_cond) and storno_di_id is not null;
  delete from public.transazioni_bancarie where condominio_id = any(v_cond);

  -- Sblocca il trigger anti-cancellazione e scollega i bollettini
  update public.rate_dettaglio
     set bollettino_id = null, importo_pagato = 0, importo_pagato_centesimi = 0, stato = 'DA_PAGARE'
   where condominio_id = any(v_cond) or unita_id = any(v_unita);

  -- Bollettini
  delete from public.bollettini_righe where condominio_id = any(v_cond) or unita_id = any(v_unita);
  update public.bollettini set sostituisce_id = null, sostituito_da_id = null where condominio_id = any(v_cond);
  delete from public.bollettini where condominio_id = any(v_cond);

  -- Rate e preventivi
  delete from public.rate_dettaglio where condominio_id = any(v_cond) or unita_id = any(v_unita);
  delete from public.rate_testata where condominio_id = any(v_cond);
  delete from public.preventivi_voci where condominio_id = any(v_cond);
  update public.preventivi set precedente_id = null where condominio_id = any(v_cond);
  delete from public.preventivi where condominio_id = any(v_cond);

  -- Spese e riparti
  delete from public.riparti_spese where condominio_id = any(v_cond) or unita_id = any(v_unita);
  delete from public.movimenti_fondo where condominio_id = any(v_cond);
  delete from public.movimenti_contabili where condominio_id = any(v_cond) and storno_di_id is not null;
  delete from public.movimenti_contabili where condominio_id = any(v_cond);
  delete from public.fondi where condominio_id = any(v_cond);
  delete from public.saldi_pregressi where condominio_id = any(v_cond) or unita_id = any(v_unita);
  delete from public.gestioni_esercizio where condominio_id = any(v_cond);
  delete from public.esercizi_contabili where condominio_id = any(v_cond);
  delete from public.voci_spesa_catalogo where condominio_id = any(v_cond);

  -- Anagrafica contabile e struttura
  delete from public.soggetti_contabili where condominio_id = any(v_cond) or fornitore_id = any(v_forn);
  update public.tabelle_millesimali set precedente_id = null, tabella_sorgente_id = null where condominio_id = any(v_cond);
  delete from public.quote_millesimali where condominio_id = any(v_cond) or unita_id = any(v_unita);
  delete from public.tabelle_millesimali where condominio_id = any(v_cond);
  delete from public.anagrafiche_unita where condominio_id = any(v_cond) or unita_id = any(v_unita);
  delete from public.utente_entita_ruolo where condominio_id = any(v_cond) or unita_id = any(v_unita);
  delete from public.fornitori where id = any(v_forn);
  delete from public.log_errori where condominio_id = any(v_cond);
  delete from public.log_sicurezza where condominio_id = any(v_cond);

  -- Audit generato dai trigger (prima della cancellazione dei condomini, poi sweep finale)
  delete from public.audit_logs where condominio_id = any(v_cond);

  -- Condomini (cascata: palazzi, scale, unita', configurazioni, storico immobile, ...)
  delete from public.condomini where id = any(v_cond);

  delete from public.audit_logs
   where (valore_prima ->> 'nome') like '[QA-DEMO]%'
      or (valore_dopo ->> 'nome') like '[QA-DEMO]%'
      or (valore_prima ->> 'ragione_sociale') like '[QA-DEMO]%'
      or (valore_dopo ->> 'ragione_sociale') like '[QA-DEMO]%'
      or record_id = any(v_cond)
      or record_id = any(v_forn);

  raise notice 'Pulizia QA contabilita completata (% condomini rimossi).', coalesce(array_length(v_cond, 1), 0);
end
$cleanup_qa_contabilita_demo$;
