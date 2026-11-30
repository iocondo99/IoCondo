-- =============================================================================
-- Migrazione 23: cambio email dell'utente, aggiornata ovunque
-- =============================================================================
-- Quando l'utente conferma il cambio email, auth.users.email cambia e il trigger
-- handle_user_updated aggiorna gia' public.utenti.email. Qui lo si estende per
-- aggiornare anche le copie dell'indirizzo legate a quell'utente:
--   - soggetti_contabili.email (solo righe con utente_id = utente e il vecchio indirizzo)
--   - coda_email.destinatario_email (solo email ancora PENDING per quell'utente)
-- Non si toccano: inviti_pendenti (sono indirizzi di altre persone, non account),
-- email gia' inviate (storico) e fornitori.
-- Non cambia i permessi RLS. Rollback: 23_rollback.sql.
-- =============================================================================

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

    if new.email is distinct from old.email and new.email is not null then
        update public.soggetti_contabili
           set email = new.email
         where utente_id = new.id
           and lower(coalesce(email, '')) = lower(coalesce(old.email, ''));

        update public.coda_email
           set destinatario_email = new.email
         where destinatario_utente_id = new.id
           and stato = 'PENDING'
           and lower(destinatario_email) = lower(coalesce(old.email, ''));
    end if;
    return new;
exception
    when others then
        raise warning 'handle_user_updated fallita per % : % (%)', new.id, sqlerrm, sqlstate;
        return new;
end;
$$;
revoke all on function public.handle_user_updated() from public, anon, authenticated;
