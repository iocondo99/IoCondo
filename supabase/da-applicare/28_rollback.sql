-- Rollback per 28_tipologia_utenti.sql

begin;

drop trigger if exists trg_sync_tipologia_anagrafiche on public.anagrafiche_unita;
drop trigger if exists trg_sync_tipologia_ruoli on public.utente_entita_ruolo;
drop trigger if exists trg_sync_tipologia_condomini on public.condomini;
drop trigger if exists trg_sync_tipologia_utenti on public.utenti;

drop function if exists public.trg_sync_tipologia_anagrafiche();
drop function if exists public.trg_sync_tipologia_ruoli();
drop function if exists public.trg_sync_tipologia_condomini();
drop function if exists public.trg_sync_tipologia_utenti();
drop function if exists public.sync_tipologia_utente(uuid);
drop function if exists public.calcola_tipologia_utente(uuid);

-- Ripristina trg_utenti_protect_sensitive_fields alla versione di 21_fix_sicurezza.sql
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

    return new;
end;
$$;

revoke all on function public.trg_utenti_protect_sensitive_fields() from public, anon, authenticated;

update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'tipologia'
 where coalesce(raw_app_meta_data, '{}'::jsonb) ? 'tipologia';

alter table public.utenti
    drop column if exists tipologia;

commit;
