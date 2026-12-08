-- =============================================================================
-- Verifica Migrazione 29: constraint tipo_evento su public.coda_email
-- =============================================================================

select
    c.conname as constraint_name,
    pg_get_constraintdef(c.oid) as definition,
    case
        when pg_get_constraintdef(c.oid) like '%ESTRATTO_CONTO_CONDOMINO%' then 'OK'
        else 'ERRORE: ESTRATTO_CONTO_CONDOMINO mancante'
    end as esito
from pg_constraint c
join pg_class t on t.oid = c.conrelid
join pg_namespace n on n.oid = t.relnamespace
where n.nspname = 'public'
  and t.relname = 'coda_email'
  and c.contype = 'c'
  and pg_get_constraintdef(c.oid) ilike '%tipo_evento%';
