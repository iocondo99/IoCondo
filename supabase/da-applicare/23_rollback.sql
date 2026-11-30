-- Rollback migrazione 23: torna alla versione di 21_fix_sicurezza.sql (solo utenti.email e telefono).
create or replace function public.handle_user_updated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    perform set_config('iocondo.sync_email', '1', true);
    update public.utenti
       set email = new.email,
           telefono = coalesce(nullif(new.phone, ''), telefono)
     where id = new.id
       and (email is distinct from new.email
            or (nullif(new.phone, '') is not null and telefono is distinct from new.phone));
    return new;
exception
    when others then
        raise warning 'handle_user_updated fallita per % : % (%)', new.id, sqlerrm, sqlstate;
        return new;
end;
$$;
revoke all on function public.handle_user_updated() from public, anon, authenticated;
