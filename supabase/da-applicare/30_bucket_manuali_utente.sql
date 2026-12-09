-- =============================================================================
-- Migrazione 30: Bucket Storage privato `manuali-utente` e policy RLS per ruolo
-- =============================================================================
-- Idempotente: rieseguibile senza errori.
-- Non eseguire direttamente da agente: applicare a mano dal SQL Editor di Supabase.
--
-- File attesi nel bucket `manuali-utente` (radice del bucket):
--   1. ioCondo_Manuale_Amministratore.pdf        (leggibile solo da ADMIN / SUPER_ADMIN)
--   2. ioCondo_Manuale_Condomino_Portiere.pdf    (leggibile da ADMIN, SUPER_ADMIN, CONDOMINO, PORTIERE)
-- =============================================================================

begin;

-- 1. Bucket privato dedicato ai manuali PDF (max 25 MB, solo application/pdf)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'manuali-utente',
    'manuali-utente',
    false,
    26214400, -- 25 MB
    array['application/pdf']
)
on conflict (id) do update
set
    name               = excluded.name,
    public             = excluded.public,
    file_size_limit    = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- 2. Schema privato e helper RLS per verificare l'accesso al singolo manuale
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.can_read_manuale_utente(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    with me as (
        select auth.uid() as uid
    ),
    flags as (
        select
            me.uid,
            public.is_superadmin() as is_sa,
            (
                exists (
                    select 1
                      from public.condomini c
                     where c.admin_id = me.uid
                       and coalesce(c.attivo, true) = true
                )
                or exists (
                    select 1
                      from public.utente_entita_ruolo r
                      join public.ruoli_piattaforma rp on rp.id = r.ruolo_id
                      left join public.condomini c on c.id = r.condominio_id
                     where r.utente_id = me.uid
                       and rp.codice = 'ADMIN'
                       and (r.condominio_id is null or coalesce(c.attivo, true) = true)
                )
            ) as is_admin,
            (
                exists (
                    select 1
                      from public.utente_entita_ruolo r
                      join public.ruoli_piattaforma rp on rp.id = r.ruolo_id
                      left join public.condomini c
                        on c.id = coalesce(r.condominio_id, public.cond_of_unita(r.unita_id))
                     where r.utente_id = me.uid
                       and rp.codice in ('CONDOMINO', 'PORTIERE')
                       and coalesce(c.attivo, true) = true
                )
                or exists (
                    select 1
                      from public.anagrafiche_unita au
                      join public.unita_immobiliari u on u.id = au.unita_id
                      join public.palazzi p on p.id = u.palazzo_id
                      join public.condomini c on c.id = p.condominio_id
                     where au.utente_id = me.uid
                       and (au.data_fine is null or au.data_fine >= current_date)
                       and coalesce(c.attivo, true) = true
                )
            ) as is_residente
        from me
    )
    select flags.uid is not null and (
        flags.is_sa
        or (p_object_name = 'ioCondo_Manuale_Amministratore.pdf' and flags.is_admin)
        or (p_object_name = 'ioCondo_Manuale_Condomino_Portiere.pdf' and (flags.is_admin or flags.is_residente))
    )
    from flags;
$$;

revoke all on function private.can_read_manuale_utente(text) from public, anon;
grant execute on function private.can_read_manuale_utente(text) to authenticated;

-- 3. Policy RLS su `storage.objects` per il bucket `manuali-utente`
drop policy if exists manuali_utente_select on storage.objects;
drop policy if exists manuali_utente_insert on storage.objects;
drop policy if exists manuali_utente_update on storage.objects;
drop policy if exists manuali_utente_delete on storage.objects;

create policy manuali_utente_select on storage.objects
    for select to authenticated
    using (
        bucket_id = 'manuali-utente'
        and private.can_read_manuale_utente(name)
    );

create policy manuali_utente_insert on storage.objects
    for insert to authenticated
    with check (
        bucket_id = 'manuali-utente'
        and public.is_superadmin()
    );

create policy manuali_utente_update on storage.objects
    for update to authenticated
    using (
        bucket_id = 'manuali-utente'
        and public.is_superadmin()
    )
    with check (
        bucket_id = 'manuali-utente'
        and public.is_superadmin()
    );

create policy manuali_utente_delete on storage.objects
    for delete to authenticated
    using (
        bucket_id = 'manuali-utente'
        and public.is_superadmin()
    );

commit;
