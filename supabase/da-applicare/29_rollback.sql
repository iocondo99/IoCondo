-- =============================================================================
-- Rollback Migrazione 29: ripristina i 3 eventi originali su public.coda_email
-- =============================================================================

begin;

alter table public.coda_email drop constraint if exists coda_email_tipo_evento_check;

delete from public.coda_email where tipo_evento = 'ESTRATTO_CONTO_CONDOMINO';

alter table public.coda_email
    add constraint coda_email_tipo_evento_check
    check (
        tipo_evento in (
            'BOLLETTINO_EMESSO',
            'CONVOCAZIONE_ASSEMBLEA',
            'COMUNICAZIONE_IMPORTANTE'
        )
    );

commit;
