-- =====================================================================
-- 26_fix_trigger_ambito_bacheca.sql
-- Risolve l'errore `record "new" has no field "unita_id"` generato da
-- `public.trg_check_ambito_condominio()` durante INSERT/UPDATE su tabelle
-- che non possiedono la colonna `unita_id` (tra cui `bacheca_post`,
-- `eventi_calendario`, `tabelle_millesimali`, `movimenti_fondo`,
-- `preventivi_voci`).
--
-- Utilizza `to_jsonb(new)` mantenendo invariati tutti i controlli di
-- coerenza cross-tenant e `REVOKE ALL` / `SECURITY DEFINER`.
-- Idempotente: rieseguibile senza errori.
-- =====================================================================

begin;

create or replace function public.trg_check_ambito_condominio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_row           jsonb := to_jsonb(new);
    v_cond_id       uuid  := (v_row ->> 'condominio_id')::uuid;
    v_palazzo_id    uuid  := (v_row ->> 'palazzo_id')::uuid;
    v_scala_id      uuid  := (v_row ->> 'scala_colonna_id')::uuid;
    v_unita_id      uuid  := (v_row ->> 'unita_id')::uuid;
    v_fondo_id      uuid  := (v_row ->> 'fondo_id')::uuid;
    v_preventivo_id uuid  := (v_row ->> 'preventivo_id')::uuid;
    v_bollettino_id uuid  := (v_row ->> 'bollettino_id')::uuid;
    v_scala_palazzo uuid;
    v_ref_cond      uuid;
begin
    if tg_table_name in ('ticket_testata', 'bacheca_post', 'eventi_calendario', 'tabelle_millesimali') then
        if v_palazzo_id is not null and public.cond_of_palazzo(v_palazzo_id) is distinct from v_cond_id then
            raise exception 'palazzo_id non appartiene al condominio specificato' using errcode = '22023';
        end if;
    end if;

    if tg_table_name in ('ticket_testata', 'tabelle_millesimali') then
        if v_scala_id is not null then
            select sc.palazzo_id into v_scala_palazzo
              from public.scale_colonne sc
             where sc.id = v_scala_id;
            if v_scala_palazzo is null or public.cond_of_palazzo(v_scala_palazzo) is distinct from v_cond_id then
                raise exception 'scala_colonna_id non appartiene al condominio specificato' using errcode = '22023';
            end if;
            if tg_table_name = 'ticket_testata' and v_palazzo_id is not null and v_palazzo_id is distinct from v_scala_palazzo then
                raise exception 'scala_colonna_id non coerente con palazzo_id' using errcode = '22023';
            end if;
        end if;
    end if;

    if tg_table_name = 'ticket_testata' and v_unita_id is not null then
        if public.cond_of_unita(v_unita_id) is distinct from v_cond_id then
            raise exception 'unita_id non appartiene al condominio specificato' using errcode = '22023';
        end if;
    end if;

    if tg_table_name = 'movimenti_fondo' then
        select f.condominio_id into v_ref_cond from public.fondi f where f.id = v_fondo_id;
        if v_ref_cond is distinct from v_cond_id then
            raise exception 'fondo_id non appartiene al condominio specificato' using errcode = '22023';
        end if;
    end if;

    if tg_table_name = 'preventivi_voci' then
        select p.condominio_id into v_ref_cond from public.preventivi p where p.id = v_preventivo_id;
        if v_ref_cond is distinct from v_cond_id then
            raise exception 'preventivo_id non appartiene al condominio specificato' using errcode = '22023';
        end if;
    end if;

    if tg_table_name = 'bollettini_righe' then
        select b.condominio_id into v_ref_cond from public.bollettini b where b.id = v_bollettino_id;
        if v_ref_cond is distinct from v_cond_id then
            raise exception 'bollettino_id non appartiene al condominio specificato' using errcode = '22023';
        end if;
    end if;

    return new;
end;
$$;

revoke all on function public.trg_check_ambito_condominio() from public, anon, authenticated;

commit;
