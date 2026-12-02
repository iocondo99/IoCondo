-- Rollback per 27_notifiche_documenti.sql

begin;

drop trigger if exists trg_notifica_documenti_metadata on public.documenti_metadata;
drop function if exists public.trg_notifica_documenti_metadata();
drop function if exists public.destinatari_documento_unita_notifiche(uuid, uuid);

commit;
