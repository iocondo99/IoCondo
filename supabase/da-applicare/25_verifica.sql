-- =====================================================================
-- 25_verifica.sql
-- Script di verifica per la migrazione 25_notifiche_e_stato_ticket.sql.
-- =====================================================================

-- 1. Verifica policy UPDATE su `ticket_testata` (deve includere is_admin_of e PORTIERE)
select policyname, cmd, roles, qual, with_check
  from pg_policies
 where schemaname = 'public'
   and tablename = 'ticket_testata'
   and policyname = 'ticket_testata_update';

-- 2. Verifica funzioni SECURITY DEFINER, search_path fisso e permessi di esecuzione revocati
select
    p.proname,
    p.prosecdef,
    p.proconfig,
    pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
    pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in (
       'modulo_condominio_attivo',
       'destinatari_admin_condominio',
       'destinatari_residenti_generali_notifiche',
       'destinatari_ticket_residenti_notifiche',
       'destinatari_pacco_notifiche',
       'trg_notifica_ticket_testata',
       'trg_notifica_ticket_messaggi',
       'trg_notifica_bacheca_post',
       'trg_notifica_assemblea',
       'trg_notifica_raccolta_insert',
       'trg_notifica_raccolta_update',
       'trg_notifica_registro_pacchi'
   )
 order by p.proname;

-- 3. Verifica trigger attivi su tutte le tabelle coperte
select event_object_table as tabella, trigger_name, event_manipulation, action_timing, action_orientation
  from information_schema.triggers
 where trigger_schema = 'public'
   and trigger_name in (
       'trg_notifica_ticket_testata',
       'trg_notifica_ticket_messaggi',
       'trg_notifica_bacheca_post',
       'trg_notifica_assemblea',
       'trg_notifica_raccolta_insert',
       'trg_notifica_raccolta_update',
       'trg_notifica_registro_pacchi'
   )
 order by event_object_table, trigger_name, event_manipulation;

-- 4. Verifica presenza di `public.notifiche` nella publication `supabase_realtime`
select pubname, schemaname, tablename
  from pg_publication_tables
 where pubname = 'supabase_realtime'
   and schemaname = 'public'
   and tablename = 'notifiche';
