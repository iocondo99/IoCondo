-- =====================================================================
-- 29_fix_contabilita_rls_e_audit.sql
-- Script idempotente per risolvere i problemi lato database rilevati in
-- docs/QA_CONTABILITA_PRE_DEMO.md:
--   1. B-01/B-02: RPC SECURITY DEFINER `registra_audit_contabile` per
--      eventi applicativi di audit contabile (senza riaprire INSERT
--      diretti su `public.audit_logs`).
--   2. B-08: Aggiunta dello stato 'PARZIALE' su `public.rate_dettaglio.stato`
--      con backfill idempotente delle rate parzialmente incassate.
--   3. B-13: Fix policy `condomini_select` per consentire `INSERT ... RETURNING`
--      all'amministratore proprietario senza falso 403.
--   4. B-14: Trigger su `public.anagrafiche_unita` per popolare
--      automaticamente `condominio_id` + backfill delle righe esistenti.
--
-- Idempotente: rieseguibile senza errori.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. B-01 / B-02: RPC sicura per audit contabile applicativo
-- ---------------------------------------------------------------------
create or replace function public.registra_audit_contabile(
    p_azione       text,
    p_condominio   uuid,
    p_tabella      text default null,
    p_record       uuid default null,
    p_valore_prima jsonb default null,
    p_valore_dopo  jsonb default null,
    p_motivo       text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_id  uuid;
begin
    if v_uid is null then
        raise exception 'Utente non autenticato' using errcode = '42501';
    end if;

    if not (public.is_superadmin() or public.is_admin_of(p_condominio)) then
        raise exception 'Permessi insufficienti per registrare eventi di audit su questo condominio'
            using errcode = '42501';
    end if;

    insert into public.audit_logs (
        utente_id,
        azione,
        tabella,
        record_id,
        condominio_id,
        valore_prima,
        valore_dopo,
        motivo,
        origine
    )
    values (
        v_uid,
        upper(left(coalesce(nullif(btrim(p_azione), ''), 'EVENTO_CONTABILE'), 80)),
        nullif(btrim(p_tabella), ''),
        p_record,
        p_condominio,
        public.audit_pulisci(p_valore_prima),
        public.audit_pulisci(p_valore_dopo),
        left(p_motivo, 500),
        'APP'
    )
    returning id into v_id;

    return v_id;
end;
$$;

revoke all on function public.registra_audit_contabile(text, uuid, text, uuid, jsonb, jsonb, text) from public, anon;
grant execute on function public.registra_audit_contabile(text, uuid, text, uuid, jsonb, jsonb, text) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2. B-08: Stato 'PARZIALE' su public.rate_dettaglio
-- ---------------------------------------------------------------------
alter table public.rate_dettaglio
    drop constraint if exists rate_dettaglio_stato_check;

alter table public.rate_dettaglio
    add constraint rate_dettaglio_stato_check
    check (stato in ('DA_PAGARE', 'PARZIALE', 'PAGATO', 'RITARDO'));

update public.rate_dettaglio
   set stato = 'PARZIALE'
 where importo_pagato_centesimi > 0
   and importo_pagato_centesimi < importo_dovuto_centesimi
   and stato = 'DA_PAGARE';

-- ---------------------------------------------------------------------
-- 3. B-13: Fix policy `condomini_select` per INSERT ... RETURNING
-- ---------------------------------------------------------------------
drop policy if exists condomini_select on public.condomini;
create policy condomini_select on public.condomini
    for select to authenticated
    using (
        public.is_superadmin()
        or admin_id = (select auth.uid())
        or exists (
            select 1
              from private.user_condomini((select auth.uid())) x(id)
             where x.id = condomini.id
        )
    );

-- ---------------------------------------------------------------------
-- 4. B-14: Sync automatico `condominio_id` su `public.anagrafiche_unita`
-- ---------------------------------------------------------------------
create or replace function public.sync_anagrafica_condominio_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if new.unita_id is not null and (new.condominio_id is null or tg_op = 'UPDATE' and new.unita_id is distinct from old.unita_id) then
        new.condominio_id := public.cond_of_unita(new.unita_id);
    end if;
    return new;
end;
$$;

revoke all on function public.sync_anagrafica_condominio_id() from public, anon, authenticated;

drop trigger if exists trg_anagrafiche_unita_sync_condominio on public.anagrafiche_unita;
create trigger trg_anagrafiche_unita_sync_condominio
    before insert or update on public.anagrafiche_unita
    for each row
    execute function public.sync_anagrafica_condominio_id();

update public.anagrafiche_unita a
   set condominio_id = public.cond_of_unita(a.unita_id)
 where a.condominio_id is null
   and a.unita_id is not null;

commit;
