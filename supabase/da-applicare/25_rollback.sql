-- =====================================================================
-- 25_rollback.sql
-- Rollback sicuro della migrazione 25_notifiche_e_stato_ticket.sql.
-- =====================================================================

begin;

drop trigger if exists trg_notifica_ticket_testata on public.ticket_testata;
drop trigger if exists trg_notifica_ticket_messaggi on public.ticket_messaggi;
drop trigger if exists trg_notifica_bacheca_post on public.bacheca_post;
drop trigger if exists trg_notifica_assemblea on public.assemblee_testata;
drop trigger if exists trg_notifica_raccolta_insert on public.raccolta_differenziata;
drop trigger if exists trg_notifica_raccolta_update on public.raccolta_differenziata;
drop trigger if exists trg_notifica_registro_pacchi on public.registro_pacchi;

drop function if exists public.trg_notifica_ticket_testata();
drop function if exists public.trg_notifica_ticket_messaggi();
drop function if exists public.trg_notifica_bacheca_post();
drop function if exists public.trg_notifica_assemblea();
drop function if exists public.trg_notifica_raccolta_insert();
drop function if exists public.trg_notifica_raccolta_update();
drop function if exists public.trg_notifica_registro_pacchi();

drop function if exists public.nome_giorno_settimana_it(smallint);
drop function if exists public.destinatari_pacco_notifiche(uuid, uuid);
drop function if exists public.destinatari_ticket_residenti_notifiche(uuid, uuid, uuid, uuid);
drop function if exists public.destinatari_residenti_generali_notifiche(uuid, uuid, text);
drop function if exists public.destinatari_admin_condominio(uuid);
drop function if exists public.modulo_condominio_attivo(uuid, uuid, text);

-- Eventuali residui delle firme preliminari
drop function if exists public.destinatari_ticket_notifiche(uuid, uuid, uuid, uuid);
drop function if exists public.destinatari_comunicazione_notifiche(uuid, uuid);

do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and exists (
           select 1
             from pg_publication_tables
            where pubname = 'supabase_realtime'
              and schemaname = 'public'
              and tablename = 'notifiche'
       )
    then
        alter publication supabase_realtime drop table public.notifiche;
    end if;
end $$;

commit;
