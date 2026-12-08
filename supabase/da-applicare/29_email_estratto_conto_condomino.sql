-- =============================================================================
-- Migrazione 29: Supporto evento email riservato ESTRATTO_CONTO_CONDOMINO
-- =============================================================================
-- Idempotente: rieseguibile senza errori.
-- Non eseguire direttamente da agente: applicare a mano dal SQL Editor di Supabase.
-- =============================================================================

begin;

do $$
declare
    v_constraint record;
begin
    for v_constraint in
        select c.conname
          from pg_constraint c
          join pg_class t on t.oid = c.conrelid
          join pg_namespace n on n.oid = t.relnamespace
         where n.nspname = 'public'
           and t.relname = 'coda_email'
           and c.contype = 'c'
           and pg_get_constraintdef(c.oid) ilike '%tipo_evento%'
    loop
        execute format('alter table public.coda_email drop constraint %I', v_constraint.conname);
    end loop;
end
$$;

alter table public.coda_email
    add constraint coda_email_tipo_evento_check
    check (
        tipo_evento in (
            'BOLLETTINO_EMESSO',
            'CONVOCAZIONE_ASSEMBLEA',
            'COMUNICAZIONE_IMPORTANTE',
            'ESTRATTO_CONTO_CONDOMINO'
        )
    );

commit;
