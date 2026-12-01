-- =============================================================================
-- Migrazione 24: titolo personalizzato per le assemblee
-- =============================================================================
-- Aggiunge la colonna facoltativa `titolo` su `public.assemblee_testata`
-- per consentire all'amministratore di personalizzare il titolo di assemblee
-- ordinarie e straordinarie (con fallback automatico lato app se assente).
-- Non modifica le policy RLS esistenti. Rollback: 24_rollback.sql.
-- =============================================================================

begin;

alter table public.assemblee_testata
  add column if not exists titolo text;

commit;
