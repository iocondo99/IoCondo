-- =====================================================================
-- 26_verifica.sql
-- Verifica della funzione `public.trg_check_ambito_condominio()` aggiornata.
-- =====================================================================

select
    p.proname,
    p.prosecdef,
    p.proconfig,
    pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
    pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
    (p.prosrc like '%to_jsonb(new)%') as usa_to_jsonb
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname = 'trg_check_ambito_condominio';
