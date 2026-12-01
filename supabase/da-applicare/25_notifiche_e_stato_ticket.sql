-- =====================================================================
-- 25_notifiche_e_stato_ticket.sql
-- 1. Consente l'aggiornamento stato ticket a ADMIN e PORTIERE
--    (oltre al fornitore via magic link service_role e al SUPER_ADMIN).
-- 2. Gestione completa delle notifiche in-app (`public.notifiche`) tramite
--    trigger SECURITY DEFINER, con regole differenziate per ruolo e ambito:
--
--    CONDÒMINO e PORTIERE ("campanellina come condòmino", escluso chi agisce):
--      - Ticket (`ticket_testata`): creazione (`INSERT`) e chiusura (`RISOLTO`)
--        nel proprio ambito (Condominio / Palazzo / Scala; tutto il condominio
--        per il Portiere). Niente notifiche intermedie o note.
--      - Comunicazioni (`bacheca_post`): creazione e aggiornamento di tutte le
--        comunicazioni visibili (condominio o proprio palazzo).
--      - Assemblee (`assemblee_testata`): quando viene inviata la convocazione
--        (`CONVOCATA`, oltre all'eventuale email) o annullamento post-convoca.
--      - Raccolta differenziata (`raccolta_differenziata`): inserimento (anche
--        multiplo raggruppato in una notifica) e modifica turni.
--      - Registro pacchi (`registro_pacchi`): arrivo nuovo pacco in portineria
--        destinato alla propria unità (`stato = 'GIACENZA'`).
--
--    AMMINISTRATORE (solo su segnalazioni, escluso chi compie l'azione):
--      - Ticket (`ticket_testata`): tutti gli stati (apertura, `LAVORAZIONE`,
--        `RISOLTO` o riapertura), inclusi cambi effettuati da Portiere o
--        Fornitore via Magic Link.
--      - Note ticket (`ticket_messaggi`): aggiunta di qualsiasi nota/commento.
--      - Assemblee, Comunicazioni e Raccolta differenziata: NESSUNA notifica
--        all'amministratore (le crea e gestisce lui).
--
-- 3. Abilita `public.notifiche` su `supabase_realtime` per l'aggiornamento
--    immediato del contatore della campanellina.
--
-- Idempotente: rieseguibile senza errori.
-- Prerequisiti: migrazioni base (`01`..`06`) + `12_ticket_ambiti_comuni.sql`
--               + `13_superadmin_saas_sospensione.sql`.
-- =====================================================================

begin;

-- Eventuale pulizia di vecchi helper sostituiti dalla versione estesa
drop function if exists public.destinatari_ticket_notifiche(uuid, uuid, uuid, uuid);
drop function if exists public.destinatari_comunicazione_notifiche(uuid, uuid);

-- ---------------------------------------------------------------------
-- 1. Policy UPDATE su `public.ticket_testata` per ADMIN, PORTIERE e SUPER_ADMIN
--    (riallineata in modo idempotente: i condòmini NON possono cambiare stato)
-- ---------------------------------------------------------------------
drop policy if exists ticket_testata_update on public.ticket_testata;
create policy ticket_testata_update on public.ticket_testata
    for update to authenticated
    using (
        public.is_superadmin()
        or public.is_admin_of(condominio_id)
        or public.has_role_in(condominio_id, 'PORTIERE')
    )
    with check (
        public.is_superadmin()
        or public.is_admin_of(condominio_id)
        or public.has_role_in(condominio_id, 'PORTIERE')
    );

-- ---------------------------------------------------------------------
-- 2. Helper interni (SECURITY DEFINER, non invocabili dai client)
-- ---------------------------------------------------------------------

-- Verifica che un modulo feature-toggle sia attivo sul condominio/palazzo
-- con fallback trasparente a TRUE se le colonne estese (migrazione 11) non esistono ancora.
create or replace function public.modulo_condominio_attivo(
    p_condominio uuid,
    p_palazzo    uuid,
    p_modulo     text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1
          from public.condomini c
         where c.id = p_condominio
           and coalesce(c.attivo, true) = true
    )
    and (
        p_modulo is null
        or coalesce(
            (
                select coalesce((to_jsonb(cc) ->> ('abilita_' || p_modulo))::boolean, true)
                  from public.configurazioni_condominio cc
                 where cc.condominio_id = p_condominio
                   and (
                       (p_palazzo is not null and cc.palazzo_id = p_palazzo)
                       or cc.palazzo_id is null
                   )
                 order by (cc.palazzo_id is not null) desc
                 limit 1
            ),
            true
        ) = true
    );
$$;

revoke all on function public.modulo_condominio_attivo(uuid, uuid, text) from public, anon, authenticated;

-- Amministratori (titolare o con ruolo ADMIN) di un condominio attivo
create or replace function public.destinatari_admin_condominio(
    p_condominio uuid
)
returns table (utente_id uuid)
language sql
stable
security definer
set search_path = public
as $$
    with cond_attivo as (
        select c.id, c.admin_id
          from public.condomini c
         where c.id = p_condominio
           and coalesce(c.attivo, true) = true
    ),
    candidati as (
        select ca.admin_id as uid
          from cond_attivo ca
         where ca.admin_id is not null

        union

        select r.utente_id as uid
          from public.utente_entita_ruolo r
          join public.ruoli_piattaforma rp on rp.id = r.ruolo_id
          join cond_attivo ca on ca.id = r.condominio_id
         where rp.codice = 'ADMIN'
    )
    select distinct u.id as utente_id
      from candidati c
      join public.utenti u on u.id = c.uid;
$$;

revoke all on function public.destinatari_admin_condominio(uuid) from public, anon, authenticated;

-- Condòmini e Portieri destinatari di comunicazioni, assemblee e raccolta rifiuti
-- (esclude sempre eventuali amministratori dello stesso condominio)
create or replace function public.destinatari_residenti_generali_notifiche(
    p_condominio uuid,
    p_palazzo    uuid default null,
    p_modulo     text default null
)
returns table (utente_id uuid)
language sql
stable
security definer
set search_path = public
as $$
    with abilitato as (
        select public.modulo_condominio_attivo(p_condominio, p_palazzo, p_modulo) as ok
    ),
    candidati as (
        -- Portieri del condominio (ricevono tutte le comunicazioni, assemblee e raccolta rifiuti)
        select r.utente_id as uid
          from public.utente_entita_ruolo r
          join public.ruoli_piattaforma rp on rp.id = r.ruolo_id
         where (select ok from abilitato) = true
           and rp.codice = 'PORTIERE'
           and coalesce(r.condominio_id, public.cond_of_unita(r.unita_id)) = p_condominio

        union

        -- Condòmini attivi via `anagrafiche_unita`
        select a.utente_id as uid
          from public.anagrafiche_unita a
          join public.unita_immobiliari u on u.id = a.unita_id
          join public.palazzi p on p.id = u.palazzo_id
         where (select ok from abilitato) = true
           and p.condominio_id = p_condominio
           and (a.data_fine is null or a.data_fine >= current_date)
           and (p_palazzo is null or u.palazzo_id = p_palazzo)

        union

        -- Condòmini via `utente_entita_ruolo` legato a unità
        select r.utente_id as uid
          from public.utente_entita_ruolo r
          join public.unita_immobiliari u on u.id = r.unita_id
          join public.palazzi p on p.id = u.palazzo_id
         where (select ok from abilitato) = true
           and p.condominio_id = p_condominio
           and (p_palazzo is null or u.palazzo_id = p_palazzo)

        union

        -- Eventuali utenti con ruolo CONDOMINO diretto sul condominio (solo notifiche globali)
        select r.utente_id as uid
          from public.utente_entita_ruolo r
          join public.ruoli_piattaforma rp on rp.id = r.ruolo_id
         where (select ok from abilitato) = true
           and r.condominio_id = p_condominio
           and rp.codice = 'CONDOMINO'
           and p_palazzo is null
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

revoke all on function public.destinatari_residenti_generali_notifiche(uuid, uuid, text) from public, anon, authenticated;

-- Condòmini (nell'ambito del ticket) e Portieri (esclusi gli ADMIN, gestiti separatamente)
create or replace function public.destinatari_ticket_residenti_notifiche(
    p_condominio uuid,
    p_palazzo    uuid,
    p_scala      uuid,
    p_unita      uuid
)
returns table (utente_id uuid)
language sql
stable
security definer
set search_path = public
as $$
    with abilitato as (
        select public.modulo_condominio_attivo(p_condominio, p_palazzo, 'ticket') as ok
    ),
    candidati as (
        -- Portieri del condominio (campanellina allineata ai residenti su tutti gli ambiti comuni)
        select r.utente_id as uid
          from public.utente_entita_ruolo r
          join public.ruoli_piattaforma rp on rp.id = r.ruolo_id
         where (select ok from abilitato) = true
           and rp.codice = 'PORTIERE'
           and coalesce(r.condominio_id, public.cond_of_unita(r.unita_id)) = p_condominio

        union

        -- Condòmini nell'ambito del ticket via `anagrafiche_unita`
        select a.utente_id as uid
          from public.anagrafiche_unita a
          join public.unita_immobiliari u on u.id = a.unita_id
          join public.palazzi p on p.id = u.palazzo_id
         where (select ok from abilitato) = true
           and p.condominio_id = p_condominio
           and (a.data_fine is null or a.data_fine >= current_date)
           and (
               (p_scala is not null and u.scala_colonna_id = p_scala)
               or (p_scala is null and p_palazzo is not null and u.palazzo_id = p_palazzo)
               or (p_scala is null and p_palazzo is null and p_unita is not null and u.id = p_unita)
               or (p_scala is null and p_palazzo is null and p_unita is null)
           )

        union

        -- Condòmini nell'ambito del ticket via `utente_entita_ruolo` legato a unità
        select r.utente_id as uid
          from public.utente_entita_ruolo r
          join public.unita_immobiliari u on u.id = r.unita_id
          join public.palazzi p on p.id = u.palazzo_id
         where (select ok from abilitato) = true
           and p.condominio_id = p_condominio
           and (
               (p_scala is not null and u.scala_colonna_id = p_scala)
               or (p_scala is null and p_palazzo is not null and u.palazzo_id = p_palazzo)
               or (p_scala is null and p_palazzo is null and p_unita is not null and u.id = p_unita)
               or (p_scala is null and p_palazzo is null and p_unita is null)
           )

        union

        -- Eventuali utenti con ruolo CONDOMINO diretto sul condominio (solo ambito globale)
        select r.utente_id as uid
          from public.utente_entita_ruolo r
          join public.ruoli_piattaforma rp on rp.id = r.ruolo_id
         where (select ok from abilitato) = true
           and r.condominio_id = p_condominio
           and rp.codice = 'CONDOMINO'
           and p_scala is null
           and p_palazzo is null
           and p_unita is null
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

revoke all on function public.destinatari_ticket_residenti_notifiche(uuid, uuid, uuid, uuid) from public, anon, authenticated;

-- Condòmini associati alla singola unità destinataria di un pacco in portineria
create or replace function public.destinatari_pacco_notifiche(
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
               'pacchi'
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
      join public.utenti u on u.id = c.uid;
$$;

revoke all on function public.destinatari_pacco_notifiche(uuid, uuid) from public, anon, authenticated;

-- Traduzione nome giorno settimanale (1..7)
create or replace function public.nome_giorno_settimana_it(p_giorno smallint)
returns text
language sql
immutable
as $$
    select case p_giorno
        when 1 then 'Lunedì'
        when 2 then 'Martedì'
        when 3 then 'Mercoledì'
        when 4 then 'Giovedì'
        when 5 then 'Venerdì'
        when 6 then 'Sabato'
        when 7 then 'Domenica'
        else 'Turno settimanale'
    end;
$$;

-- ---------------------------------------------------------------------
-- 3. Trigger su `public.ticket_testata` (apertura + cambio stato)
-- ---------------------------------------------------------------------
create or replace function public.trg_notifica_ticket_testata()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_attore      uuid;
    v_titolo      text;
    v_corpo       text;
    v_stato_label text;
begin
    if tg_op = 'INSERT' then
        v_attore := coalesce(auth.uid(), new.segnalatore_id);
        v_titolo := 'Nuova segnalazione aperta';
        v_corpo  := left(coalesce(nullif(trim(new.titolo), ''), 'Segnalazione condominiale'), 200);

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
            new.condominio_id,
            v_titolo,
            v_corpo,
            'SEGNALAZIONE',
            'ticket_testata',
            new.id,
            false
        from (
            select utente_id from public.destinatari_admin_condominio(new.condominio_id)
            where public.modulo_condominio_attivo(new.condominio_id, new.palazzo_id, 'ticket')
            union
            select utente_id from public.destinatari_ticket_residenti_notifiche(
                new.condominio_id,
                new.palazzo_id,
                new.scala_colonna_id,
                new.unita_id
            )
        ) d
        where (v_attore is null or d.utente_id <> v_attore);

    elsif tg_op = 'UPDATE' and new.stato is distinct from old.stato then
        v_attore := auth.uid();
        v_stato_label := case new.stato
            when 'LAVORAZIONE' then 'In lavorazione'
            when 'RISOLTO'     then 'Risolto'
            else 'Aperto'
        end;
        v_titolo := case
            when new.stato = 'RISOLTO' then 'Segnalazione chiusa'
            else 'Aggiornamento segnalazione'
        end;
        v_corpo  := left(
            coalesce(nullif(trim(new.titolo), ''), 'Segnalazione') || ' — Stato: ' || v_stato_label,
            200
        );

        -- L'Amministratore riceve TUTTI gli stati; Condòmino e Portiere ricevono solo la chiusura (`RISOLTO`)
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
            new.condominio_id,
            v_titolo,
            v_corpo,
            'SEGNALAZIONE',
            'ticket_testata',
            new.id,
            false
        from (
            select utente_id
              from public.destinatari_admin_condominio(new.condominio_id)
             where public.modulo_condominio_attivo(new.condominio_id, new.palazzo_id, 'ticket')
            union
            select utente_id
              from public.destinatari_ticket_residenti_notifiche(
                  new.condominio_id,
                  new.palazzo_id,
                  new.scala_colonna_id,
                  new.unita_id
              )
             where new.stato = 'RISOLTO'
        ) d
        where (v_attore is null or d.utente_id <> v_attore);
    end if;

    return new;
exception
    when others then
        raise warning 'trg_notifica_ticket_testata fallita per ticket %: % (%)', new.id, sqlerrm, sqlstate;
        return new;
end;
$$;

revoke all on function public.trg_notifica_ticket_testata() from public, anon, authenticated;

drop trigger if exists trg_notifica_ticket_testata on public.ticket_testata;
create trigger trg_notifica_ticket_testata
    after insert or update of stato on public.ticket_testata
    for each row
    execute function public.trg_notifica_ticket_testata();

-- ---------------------------------------------------------------------
-- 4. Trigger su `public.ticket_messaggi` -> notifica all'Amministratore
--    (escluso se scrive l'amministratore stesso; nessuna notifica a condòmino/portiere)
-- ---------------------------------------------------------------------
create or replace function public.trg_notifica_ticket_messaggi()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_attore uuid := coalesce(auth.uid(), new.mittente_id);
    v_ticket record;
    v_corpo  text;
begin
    select t.id, t.condominio_id, t.palazzo_id, t.titolo
      into v_ticket
      from public.ticket_testata t
     where t.id = new.ticket_id;

    if v_ticket.id is null then
        return new;
    end if;

    if not public.modulo_condominio_attivo(v_ticket.condominio_id, v_ticket.palazzo_id, 'ticket') then
        return new;
    end if;

    v_corpo := left(
        coalesce(nullif(trim(v_ticket.titolo), ''), 'Segnalazione')
        || ': '
        || coalesce(nullif(trim(new.messaggio), ''), 'Nuova nota'),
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
        v_ticket.condominio_id,
        'Nuova nota sulla segnalazione',
        v_corpo,
        'SEGNALAZIONE',
        'ticket_testata',
        v_ticket.id,
        false
    from public.destinatari_admin_condominio(v_ticket.condominio_id) d
    where (v_attore is null or d.utente_id <> v_attore);

    return new;
exception
    when others then
        raise warning 'trg_notifica_ticket_messaggi fallita per ticket %: % (%)', new.ticket_id, sqlerrm, sqlstate;
        return new;
end;
$$;

revoke all on function public.trg_notifica_ticket_messaggi() from public, anon, authenticated;

drop trigger if exists trg_notifica_ticket_messaggi on public.ticket_messaggi;
create trigger trg_notifica_ticket_messaggi
    after insert on public.ticket_messaggi
    for each row
    execute function public.trg_notifica_ticket_messaggi();

-- ---------------------------------------------------------------------
-- 5. Trigger su `public.bacheca_post` -> notifica a Condòmini e Portiere
--    (sia creazione sia aggiornamento contenuto/ambito; mai all'Admin)
-- ---------------------------------------------------------------------
create or replace function public.trg_notifica_bacheca_post()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_attore    uuid := coalesce(auth.uid(), new.autore_id);
    v_titolo    text;
    v_corpo     text;
    v_pub_now   boolean := new.data_pubblicazione <= now() + interval '5 minutes';
    v_era_futuro boolean := false;
begin
    if not v_pub_now then
        return new;
    end if;

    v_corpo := left(coalesce(nullif(trim(new.titolo), ''), 'Avviso condominiale'), 200);

    if tg_op = 'INSERT' then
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
            new.condominio_id,
            'Nuova comunicazione in bacheca',
            v_corpo,
            'COMUNICAZIONE',
            'bacheca_post',
            new.id,
            false
        from public.destinatari_residenti_generali_notifiche(
            new.condominio_id,
            new.palazzo_id,
            'bacheca'
        ) d
        where (v_attore is null or d.utente_id <> v_attore)
          and not exists (
              select 1
                from public.notifiche n
               where n.utente_id = d.utente_id
                 and n.riferimento_tabella = 'bacheca_post'
                 and n.riferimento_id = new.id
          );

    elsif tg_op = 'UPDATE' then
        v_era_futuro := old.data_pubblicazione > now() + interval '5 minutes';

        if (
            new.titolo is distinct from old.titolo
            or new.corpo is distinct from old.corpo
            or new.palazzo_id is distinct from old.palazzo_id
            or v_era_futuro
        ) then
            v_titolo := case
                when v_era_futuro then 'Nuova comunicazione in bacheca'
                else 'Comunicazione aggiornata'
            end;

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
                new.condominio_id,
                v_titolo,
                v_corpo,
                'COMUNICAZIONE',
                'bacheca_post',
                new.id,
                false
            from public.destinatari_residenti_generali_notifiche(
                new.condominio_id,
                new.palazzo_id,
                'bacheca'
            ) d
            where (v_attore is null or d.utente_id <> v_attore);
        end if;
    end if;

    return new;
exception
    when others then
        raise warning 'trg_notifica_bacheca_post fallita per post %: % (%)', new.id, sqlerrm, sqlstate;
        return new;
end;
$$;

revoke all on function public.trg_notifica_bacheca_post() from public, anon, authenticated;

drop trigger if exists trg_notifica_bacheca_post on public.bacheca_post;
create trigger trg_notifica_bacheca_post
    after insert or update on public.bacheca_post
    for each row
    execute function public.trg_notifica_bacheca_post();

-- ---------------------------------------------------------------------
-- 6. Trigger su `public.assemblee_testata` -> notifica a Condòmini e Portiere
--    alla convocazione (`CONVOCATA`, o annullamento se già convocata; mai all'Admin)
-- ---------------------------------------------------------------------
create or replace function public.trg_notifica_assemblea()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_attore          uuid := auth.uid();
    v_titolo_custom   text;
    v_nome_assemblea  text;
    v_data_it         text;
    v_titolo_notifica text;
    v_corpo           text;
begin
    v_titolo_custom := nullif(trim(coalesce(to_jsonb(new) ->> 'titolo', '')), '');
    v_nome_assemblea := coalesce(
        v_titolo_custom,
        case new.tipo
            when 'STRAORDINARIA' then 'Assemblea Straordinaria'
            else 'Assemblea Ordinaria'
        end
    );
    v_data_it := to_char(new.data at time zone 'Europe/Rome', 'DD/MM/YYYY HH24:MI');

    if new.stato = 'CONVOCATA' and (tg_op = 'INSERT' or old.stato is distinct from 'CONVOCATA') then
        v_titolo_notifica := 'Assemblea convocata';
        v_corpo := left(v_nome_assemblea || ' — Convocazione del ' || v_data_it, 200);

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
            new.condominio_id,
            v_titolo_notifica,
            v_corpo,
            'ASSEMBLEA',
            'assemblee_testata',
            new.id,
            false
        from public.destinatari_residenti_generali_notifiche(
            new.condominio_id,
            null,
            'assemblee'
        ) d
        where (v_attore is null or d.utente_id <> v_attore)
          and not exists (
              select 1
                from public.notifiche n
               where n.utente_id = d.utente_id
                 and n.riferimento_tabella = 'assemblee_testata'
                 and n.riferimento_id = new.id
                 and n.titolo = v_titolo_notifica
          );

    elsif tg_op = 'UPDATE'
      and new.stato = 'ANNULLATA'
      and old.stato in ('CONVOCATA', 'IN_CORSO')
    then
        v_titolo_notifica := 'Assemblea annullata';
        v_corpo := left(v_nome_assemblea || ' del ' || v_data_it || ' è stata annullata.', 200);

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
            new.condominio_id,
            v_titolo_notifica,
            v_corpo,
            'ASSEMBLEA',
            'assemblee_testata',
            new.id,
            false
        from public.destinatari_residenti_generali_notifiche(
            new.condominio_id,
            null,
            'assemblee'
        ) d
        where (v_attore is null or d.utente_id <> v_attore);
    end if;

    return new;
exception
    when others then
        raise warning 'trg_notifica_assemblea fallita per assemblea %: % (%)', new.id, sqlerrm, sqlstate;
        return new;
end;
$$;

revoke all on function public.trg_notifica_assemblea() from public, anon, authenticated;

drop trigger if exists trg_notifica_assemblea on public.assemblee_testata;
create trigger trg_notifica_assemblea
    after insert or update of stato on public.assemblee_testata
    for each row
    execute function public.trg_notifica_assemblea();

-- ---------------------------------------------------------------------
-- 7. Trigger su `public.raccolta_differenziata` -> Condòmini e Portiere
--    (statement trigger su INSERT multiplo per non spammare; row trigger su UPDATE;
--     mai all'Amministratore)
-- ---------------------------------------------------------------------
create or replace function public.trg_notifica_raccolta_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_attore uuid := auth.uid();
    rec      record;
begin
    for rec in
        with distinti as (
            select distinct
                nr.condominio_id,
                trim(nr.tipo_rifiuto) as tipo_rifiuto,
                nr.giorno_settimana,
                min(nr.id::text) over (partition by nr.condominio_id, trim(nr.tipo_rifiuto))::uuid as ref_id
              from new_rows nr
        ),
        per_rifiuto as (
            select
                d.condominio_id,
                d.tipo_rifiuto,
                string_agg(public.nome_giorno_settimana_it(d.giorno_settimana), ', ' order by d.giorno_settimana) as giorni,
                min(d.ref_id::text)::uuid as ref_id
              from distinti d
             group by d.condominio_id, d.tipo_rifiuto
        ),
        raggruppati as (
            select
                pr.condominio_id,
                min(pr.ref_id::text)::uuid as ref_id,
                left(string_agg(pr.tipo_rifiuto || ' (' || pr.giorni || ')', ' · ' order by pr.tipo_rifiuto), 200) as riepilogo
              from per_rifiuto pr
             group by pr.condominio_id
        )
        select * from raggruppati
    loop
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
            rec.condominio_id,
            'Nuovo turno raccolta rifiuti',
            rec.riepilogo,
            'RACCOLTA_DIFFERENZIATA',
            'raccolta_differenziata',
            rec.ref_id,
            false
        from public.destinatari_residenti_generali_notifiche(
            rec.condominio_id,
            null,
            'raccolta_differenziata'
        ) d
        where (v_attore is null or d.utente_id <> v_attore);
    end loop;

    return null;
exception
    when others then
        raise warning 'trg_notifica_raccolta_insert fallita: % (%)', sqlerrm, sqlstate;
        return null;
end;
$$;

revoke all on function public.trg_notifica_raccolta_insert() from public, anon, authenticated;

drop trigger if exists trg_notifica_raccolta_insert on public.raccolta_differenziata;
create trigger trg_notifica_raccolta_insert
    after insert on public.raccolta_differenziata
    referencing new table as new_rows
    for each statement
    execute function public.trg_notifica_raccolta_insert();

create or replace function public.trg_notifica_raccolta_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_attore uuid := auth.uid();
    v_corpo  text;
begin
    if (
        new.tipo_rifiuto is distinct from old.tipo_rifiuto
        or new.giorno_settimana is distinct from old.giorno_settimana
        or new.note is distinct from old.note
    ) then
        v_corpo := left(
            trim(new.tipo_rifiuto)
            || ' — '
            || public.nome_giorno_settimana_it(new.giorno_settimana)
            || case
                when nullif(trim(coalesce(new.note, '')), '') is not null
                    then ' (' || trim(new.note) || ')'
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
            new.condominio_id,
            'Aggiornamento raccolta rifiuti',
            v_corpo,
            'RACCOLTA_DIFFERENZIATA',
            'raccolta_differenziata',
            new.id,
            false
        from public.destinatari_residenti_generali_notifiche(
            new.condominio_id,
            null,
            'raccolta_differenziata'
        ) d
        where (v_attore is null or d.utente_id <> v_attore);
    end if;

    return new;
exception
    when others then
        raise warning 'trg_notifica_raccolta_update fallita per turno %: % (%)', new.id, sqlerrm, sqlstate;
        return new;
end;
$$;

revoke all on function public.trg_notifica_raccolta_update() from public, anon, authenticated;

drop trigger if exists trg_notifica_raccolta_update on public.raccolta_differenziata;
create trigger trg_notifica_raccolta_update
    after update on public.raccolta_differenziata
    for each row
    execute function public.trg_notifica_raccolta_update();

-- ---------------------------------------------------------------------
-- 8. Trigger su `public.registro_pacchi` -> Condòmini dell'unità destinataria
-- ---------------------------------------------------------------------
create or replace function public.trg_notifica_registro_pacchi()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_attore uuid := coalesce(auth.uid(), new.registrato_da);
    v_corpo  text;
begin
    if new.stato <> 'GIACENZA' then
        return new;
    end if;

    v_corpo := case
        when nullif(trim(coalesce(new.mittente_esterno, '')), '') is not null
            then left('È arrivato un pacco (' || trim(new.mittente_esterno) || ') da ritirare in portineria.', 200)
        else 'È arrivato un nuovo pacco da ritirare in portineria.'
    end;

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
        new.condominio_id,
        'Pacco arrivato in portineria',
        v_corpo,
        'PORTINERIA_PACCO',
        'registro_pacchi',
        new.id,
        false
    from public.destinatari_pacco_notifiche(
        new.condominio_id,
        new.unita_destinazione_id
    ) d
    where (v_attore is null or d.utente_id <> v_attore);

    return new;
exception
    when others then
        raise warning 'trg_notifica_registro_pacchi fallita per pacco %: % (%)', new.id, sqlerrm, sqlstate;
        return new;
end;
$$;

revoke all on function public.trg_notifica_registro_pacchi() from public, anon, authenticated;

drop trigger if exists trg_notifica_registro_pacchi on public.registro_pacchi;
create trigger trg_notifica_registro_pacchi
    after insert on public.registro_pacchi
    for each row
    execute function public.trg_notifica_registro_pacchi();

-- ---------------------------------------------------------------------
-- 9. Realtime per `public.notifiche` (aggiornamento live della campanellina)
-- ---------------------------------------------------------------------
do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (
           select 1
             from pg_publication_tables
            where pubname = 'supabase_realtime'
              and schemaname = 'public'
              and tablename = 'notifiche'
       )
    then
        alter publication supabase_realtime add table public.notifiche;
    end if;
end $$;

commit;
