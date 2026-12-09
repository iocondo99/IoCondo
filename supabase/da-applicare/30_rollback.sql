-- =============================================================================
-- Rollback Migrazione 30: rimuove policy, helper RLS e bucket `manuali-utente`
-- =============================================================================
-- Nota: per eliminare il bucket da SQL è necessario aver prima rimosso eventuali
-- file caricati nel bucket `manuali-utente` dalla dashboard Storage di Supabase.
-- =============================================================================

begin;

drop policy if exists manuali_utente_select on storage.objects;
drop policy if exists manuali_utente_insert on storage.objects;
drop policy if exists manuali_utente_update on storage.objects;
drop policy if exists manuali_utente_delete on storage.objects;

drop function if exists private.can_read_manuale_utente(text);

delete from storage.buckets
where id = 'manuali-utente'
  and not exists (
      select 1 from storage.objects o where o.bucket_id = 'manuali-utente'
  );

commit;
