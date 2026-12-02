-- =====================================================================
-- 27_notifiche_documenti.sql
-- Notifica automatica in-app (`public.notifiche`) ogni volta che viene
-- aggiunto un documento su `public.documenti_metadata`.
--
-- Regole di visibilita' e destinatari (allineate a `can_read_documento`):
--   - Documento condominiale (`unita_id is null`):
--     notifica tutti i Condòmini e il Portiere del condominio
--     (esclusi gli ADMIN e l'autore del caricamento).
--   - Documento personale / riservato (`unita_id is not null`):
--     notifica esclusivamente i residenti/titolari associati a quella
--     specifica unità immobiliare (via `anagrafiche_unita` attiva o
--     `utente_entita_ruolo`), preservando la privacy tra condòmini.
--
-- Idempotente: rieseguibile senza errori.
-- Prerequisito: `25_notifiche_e_stato_ticket.sql` gia' applicata.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Destinatari per documenti riservati a singola unita'
-- ---------------------------------------------------------------------
create or replace function public.destinatari_documento_unita_notifiche(
    p_condominio uuid,
    p_unita      uuid
)
returns table (utente_id uuid)
language sql
stable
security definer
set search_path = public
as $$
    with unita_ctx as (
        select u.id as unita_id, u.palazzo_id
          from public.unita_immobiliari u
          join public.palazzi p on p.id = u.palazzo_id
         where u.id = p_unita
           and p.condominio_id = p_condominio
    ),
    abilitato as (
        select exists (select 1 from unita_ctx)
           and public.modulo_condominio_attivo(
               p_condominio,
               (select palazzo_id from unita_ctx limit 1),
               'documenti'
           ) as ok
    ),
    candidati as (
        select a.utente_id as uid
          from public.anagrafiche_unita a
         where (select ok from abilitato) = true
           and a.unita_id = p_unita
           and (a.data_fine is null or a.data_fine >= current_date)

        union

        select r.utente_id as uid
          from public.utente_entita_ruolo r
         where (select ok from abilitato) = true
           and r.unita_id = p_unita
    )
    select distinct u.id as utente_id
      from candidati c
      join public.utenti u on u.id = c.uid
     where not exists (
         select 1
           from public.destinatari_admin_condominio(p_condominio) adm
          where adm.utente_id = u.id
     );
$$;

revoke all on function public.destinatari_documento_unita_notifiche(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Trigger AFTER INSERT su `public.documenti_metadata`
-- ---------------------------------------------------------------------
create or replace function public.trg_notifica_documenti_metadata()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_attore        uuid := coalesce(auth.uid(), new.caricato_da);
    v_condominio_id uuid;
    v_nome_cartella text;
    v_titolo        text;
    v_nome_file     text;
    v_corpo         text;
begin
    select c.condominio_id, c.nome_cartella
      into v_condominio_id, v_nome_cartella
      from public.cartelle_documenti c
     where c.id = new.cartella_id;

    if v_condominio_id is null then
        return new;
    end if;

    v_titolo := case
        when new.unita_id is null then 'Nuovo documento caricato'
        else 'Nuovo documento personale'
    end;

    v_nome_file := coalesce(nullif(trim(new.nome_file), ''), 'Documento condominiale');
    v_corpo := left(
        v_nome_file
        || case
            when nullif(trim(coalesce(v_nome_cartella, '')), '') is not null
                then ' (' || trim(v_nome_cartella) || ')'
            else ''
        end,
        200
    );

    insert into public.notifiche (
        utente_id,
        condominio_id,
        titolo,
        corpo,
        tipo,
        riferimento_tabella,
        riferimento_id,
        letta
    )
    select
        d.utente_id,
        v_condominio_id,
        v_titolo,
        v_corpo,
        'DOCUMENTO',
        'documenti_metadata',
        new.id,
        false
    from (
        select utente_id
          from public.destinatari_residenti_generali_notifiche(
              v_condominio_id,
              null,
              'documenti'
          )
         where new.unita_id is null

        union

        select utente_id
          from public.destinatari_documento_unita_notifiche(
              v_condominio_id,
              new.unita_id
          )
         where new.unita_id is not null
    ) d
    where (v_attore is null or d.utente_id <> v_attore)
      and not exists (
          select 1
            from public.notifiche n
           where n.utente_id = d.utente_id
             and n.riferimento_tabella = 'documenti_metadata'
             and n.riferimento_id = new.id
      );

    return new;
exception
    when others then
        raise warning 'trg_notifica_documenti_metadata fallita per documento %: % (%)', new.id, sqlerrm, sqlstate;
        return new;
end;
$$;

revoke all on function public.trg_notifica_documenti_metadata() from public, anon, authenticated;

drop trigger if exists trg_notifica_documenti_metadata on public.documenti_metadata;
create trigger trg_notifica_documenti_metadata
    after insert on public.documenti_metadata
    for each row
    execute function public.trg_notifica_documenti_metadata();

commit;
