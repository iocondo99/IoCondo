-- =====================================================================
-- 28_tipologia_utenti.sql
-- Aggiunge la colonna `tipologia` su `public.utenti` (visibile in
-- Supabase Studio -> Table Editor -> utenti) e sincronizza la stessa
-- chiave `tipologia` dentro `auth.users.raw_app_meta_data` (visibile in
-- Supabase Studio -> Authentication -> Users -> dettaglio utente ->
-- App Metadata).
--
-- Valori possibili:
--   Condomino | Amministratore | Portiere | SuperAdmin
--   In caso di piu' ruoli attivi sullo stesso account: valori separati
--   da virgola senza spazio, es. "Amministratore,Condomino" (X,Y).
--   Ordine deterministico: SuperAdmin, Amministratore, Portiere, Condomino.
--   NULL se l'utente non ha ancora alcun ruolo assegnato.
--
-- Aggiornamento automatico tramite trigger su:
--   - public.utenti (insert / update is_superadmin)
--   - public.condomini (insert / update admin_id / delete)
--   - public.utente_entita_ruolo (insert / update / delete)
--   - public.anagrafiche_unita (insert / update / delete)
--
-- Idempotente: rieseguibile senza errori.
-- Prerequisito: `21_fix_sicurezza.sql` gia' applicata.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Colonna `tipologia` su `public.utenti`
-- ---------------------------------------------------------------------
alter table public.utenti
    add column if not exists tipologia text;

-- ---------------------------------------------------------------------
-- 2. Protezione della colonna `tipologia` da modifiche dirette via client
-- ---------------------------------------------------------------------
create or replace function public.trg_utenti_protect_sensitive_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_is_trusted boolean :=
        coalesce(auth.role(), '') = 'service_role'
        or current_user in ('postgres', 'supabase_admin', 'supabase_auth_admin');
begin
    if new.is_superadmin is distinct from old.is_superadmin and not v_is_trusted then
        raise exception 'Modifica diretta di is_superadmin non consentita' using errcode = '42501';
    end if;

    if new.email is distinct from old.email
       and not v_is_trusted
       and coalesce(current_setting('iocondo.sync_email', true), '') <> '1'
    then
        raise exception 'Modifica diretta di email su public.utenti non consentita' using errcode = '42501';
    end if;

    if new.tipologia is distinct from old.tipologia
       and not v_is_trusted
       and coalesce(current_setting('iocondo.sync_tipologia', true), '') <> '1'
    then
        raise exception 'Modifica diretta di tipologia su public.utenti non consentita' using errcode = '42501';
    end if;

    return new;
end;
$$;

revoke all on function public.trg_utenti_protect_sensitive_fields() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Calcolo deterministico e sincronizzazione su `public.utenti` + `auth.users`
-- ---------------------------------------------------------------------
create or replace function public.calcola_tipologia_utente(
    p_utente_id uuid
)
returns text
language sql
stable
security definer
set search_path = public
as $$
    with ruoli as (
        select
            exists (
                select 1
                  from public.utenti u
                 where u.id = p_utente_id
                   and u.is_superadmin = true
            ) as is_superadmin,
            (
                exists (
                    select 1
                      from public.condomini c
                     where c.admin_id = p_utente_id
                )
                or exists (
                    select 1
                      from public.utente_entita_ruolo r
                      join public.ruoli_piattaforma rp on rp.id = r.ruolo_id
                     where r.utente_id = p_utente_id
                       and rp.codice = 'ADMIN'
                )
            ) as is_admin,
            exists (
                select 1
                  from public.utente_entita_ruolo r
                  join public.ruoli_piattaforma rp on rp.id = r.ruolo_id
                 where r.utente_id = p_utente_id
                   and rp.codice = 'PORTIERE'
            ) as is_portiere,
            (
                exists (
                    select 1
                      from public.utente_entita_ruolo r
                      join public.ruoli_piattaforma rp on rp.id = r.ruolo_id
                     where r.utente_id = p_utente_id
                       and rp.codice = 'CONDOMINO'
                )
                or exists (
                    select 1
                      from public.anagrafiche_unita a
                     where a.utente_id = p_utente_id
                       and (a.data_fine is null or a.data_fine >= current_date)
                )
            ) as is_condomino
    )
    select nullif(
        array_to_string(
            array_remove(
                array[
                    case when is_superadmin then 'SuperAdmin' end,
                    case when is_admin      then 'Amministratore' end,
                    case when is_portiere   then 'Portiere' end,
                    case when is_condomino  then 'Condomino' end
                ],
                null
            ),
            ','
        ),
        ''
    )
    from ruoli;
$$;

revoke all on function public.calcola_tipologia_utente(uuid) from public, anon, authenticated;

create or replace function public.sync_tipologia_utente(
    p_utente_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
    v_tipologia text;
begin
    if p_utente_id is null then
        return;
    end if;

    if not exists (select 1 from public.utenti where id = p_utente_id) then
        return;
    end if;

    v_tipologia := public.calcola_tipologia_utente(p_utente_id);

    perform set_config('iocondo.sync_tipologia', '1', true);

    update public.utenti
       set tipologia = v_tipologia
     where id = p_utente_id
       and tipologia is distinct from v_tipologia;

    update auth.users
       set raw_app_meta_data = case
               when v_tipologia is null then coalesce(raw_app_meta_data, '{}'::jsonb) - 'tipologia'
               else coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('tipologia', v_tipologia)
           end
     where id = p_utente_id
       and (
           (raw_app_meta_data ->> 'tipologia') is distinct from v_tipologia
           or (v_tipologia is null and coalesce(raw_app_meta_data, '{}'::jsonb) ? 'tipologia')
       );
exception
    when others then
        raise warning 'sync_tipologia_utente fallita per utente %: % (%)', p_utente_id, sqlerrm, sqlstate;
end;
$$;

revoke all on function public.sync_tipologia_utente(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Trigger sulle tabelle che determinano i ruoli
-- ---------------------------------------------------------------------
create or replace function public.trg_sync_tipologia_utenti()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    perform public.sync_tipologia_utente(new.id);
    return null;
end;
$$;

revoke all on function public.trg_sync_tipologia_utenti() from public, anon, authenticated;

drop trigger if exists trg_sync_tipologia_utenti on public.utenti;
create trigger trg_sync_tipologia_utenti
    after insert or update of is_superadmin on public.utenti
    for each row
    execute function public.trg_sync_tipologia_utenti();

create or replace function public.trg_sync_tipologia_condomini()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if tg_op in ('INSERT', 'UPDATE') and new.admin_id is not null then
        perform public.sync_tipologia_utente(new.admin_id);
    end if;

    if tg_op in ('UPDATE', 'DELETE')
       and old.admin_id is not null
       and (tg_op = 'DELETE' or old.admin_id is distinct from new.admin_id)
    then
        perform public.sync_tipologia_utente(old.admin_id);
    end if;

    return null;
end;
$$;

revoke all on function public.trg_sync_tipologia_condomini() from public, anon, authenticated;

drop trigger if exists trg_sync_tipologia_condomini on public.condomini;
create trigger trg_sync_tipologia_condomini
    after insert or update of admin_id or delete on public.condomini
    for each row
    execute function public.trg_sync_tipologia_condomini();

create or replace function public.trg_sync_tipologia_ruoli()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if tg_op in ('INSERT', 'UPDATE') and new.utente_id is not null then
        perform public.sync_tipologia_utente(new.utente_id);
    end if;

    if tg_op in ('UPDATE', 'DELETE')
       and old.utente_id is not null
       and (tg_op = 'DELETE' or old.utente_id is distinct from new.utente_id)
    then
        perform public.sync_tipologia_utente(old.utente_id);
    end if;

    return null;
end;
$$;

revoke all on function public.trg_sync_tipologia_ruoli() from public, anon, authenticated;

drop trigger if exists trg_sync_tipologia_ruoli on public.utente_entita_ruolo;
create trigger trg_sync_tipologia_ruoli
    after insert or update of utente_id, ruolo_id or delete on public.utente_entita_ruolo
    for each row
    execute function public.trg_sync_tipologia_ruoli();

create or replace function public.trg_sync_tipologia_anagrafiche()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if tg_op in ('INSERT', 'UPDATE') and new.utente_id is not null then
        perform public.sync_tipologia_utente(new.utente_id);
    end if;

    if tg_op in ('UPDATE', 'DELETE')
       and old.utente_id is not null
       and (tg_op = 'DELETE' or old.utente_id is distinct from new.utente_id)
    then
        perform public.sync_tipologia_utente(old.utente_id);
    end if;

    return null;
end;
$$;

revoke all on function public.trg_sync_tipologia_anagrafiche() from public, anon, authenticated;

drop trigger if exists trg_sync_tipologia_anagrafiche on public.anagrafiche_unita;
create trigger trg_sync_tipologia_anagrafiche
    after insert or update of utente_id, data_fine or delete on public.anagrafiche_unita
    for each row
    execute function public.trg_sync_tipologia_anagrafiche();

-- ---------------------------------------------------------------------
-- 5. Backfill iniziale su tutti gli utenti esistenti
-- ---------------------------------------------------------------------
do $$
declare
    v_uid uuid;
begin
    for v_uid in select id from public.utenti loop
        perform public.sync_tipologia_utente(v_uid);
    end loop;
end $$;

commit;
