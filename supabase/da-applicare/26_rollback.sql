-- =====================================================================
-- 26_rollback.sql
-- Nessun cambio di schema o trigger: per eventuale rollback eseguire
-- nuovamente il blocco della sezione 6.3 di `21_fix_sicurezza.sql`
-- (non necessario se la funzione usa `to_jsonb(new)`).
-- =====================================================================
select 'Migrazione 26 solo correzione compilazione PL/pgSQL su to_jsonb(new)' as nota;
