-- Rollback per 29_fix_contabilita_rls_e_audit.sql

begin;

-- 1. Rimozione trigger e funzione sync condominio_id su anagrafiche_unita
drop trigger if exists trg_anagrafiche_unita_sync_condominio on public.anagrafiche_unita;
drop function if exists public.sync_anagrafica_condominio_id();

-- 2. Ripristino policy condomini_select precedente (13_superadmin_saas_sospensione.sql)
drop policy if exists condomini_select on public.condomini;
create policy condomini_select on public.condomini
    for select to authenticated
    using (
        public.is_superadmin()
        or exists (
            select 1
              from private.user_condomini(auth.uid()) x(id)
             where x.id = condomini.id
        )
    );

-- 3. Ripristino constraint originale su rate_dettaglio.stato
update public.rate_dettaglio
   set stato = 'DA_PAGARE'
 where stato = 'PARZIALE';

alter table public.rate_dettaglio
    drop constraint if exists rate_dettaglio_stato_check;

alter table public.rate_dettaglio
    add constraint rate_dettaglio_stato_check
    check (stato in ('DA_PAGARE', 'PAGATO', 'RITARDO'));

-- 4. Rimozione RPC audit contabile
drop function if exists public.registra_audit_contabile(text, uuid, text, uuid, jsonb, jsonb, text);

commit;
