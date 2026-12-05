-- Verifica sola lettura per 29_fix_contabilita_rls_e_audit.sql

select
    exists (
        select 1
          from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.proname = 'registra_audit_contabile'
    ) as rpc_registra_audit_contabile_presente,
    (
        select pg_get_constraintdef(c.oid)
          from pg_constraint c
         where c.conrelid = 'public.rate_dettaglio'::regclass
           and c.conname = 'rate_dettaglio_stato_check'
    ) as constraint_rate_dettaglio_stato,
    (
        select qual
          from pg_policies
         where schemaname = 'public'
           and tablename = 'condomini'
           and policyname = 'condomini_select'
    ) as policy_condomini_select,
    exists (
        select 1
          from pg_trigger t
          join pg_class c on c.oid = t.tgrelid
          join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public'
           and c.relname = 'anagrafiche_unita'
           and t.tgname = 'trg_anagrafiche_unita_sync_condominio'
           and not t.tgisinternal
    ) as trigger_anagrafiche_condominio_presente,
    (
        select count(*)
          from public.anagrafiche_unita
         where condominio_id is null
    ) as anagrafiche_senza_condominio_attese_0;
