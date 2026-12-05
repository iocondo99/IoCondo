-- =============================================================================
-- SEED DEMO QA: CONTABILITA / STRUTTURA / MILLESIMI (2 condomini "[QA-DEMO]")
-- =============================================================================
-- Ricrea da zero l'ambiente usato nel giro QA (docs/QA_CONTABILITA_PRE_DEMO.md):
--   [QA-DEMO] Residenza Parco  : 1 edificio, 1 scala, 4 unita', tabella generale 250,5/249,5/333,33/166,67
--   [QA-DEMO] Palazzo Centrale : 1 edificio, Scala A e B, 6 unita', tabelle A (generale), B (Scala A), C (piani alti)
--   Esercizi: Residenza Parco 2025 (chiuso) + 2026 (aperto); Palazzo Centrale 2026 (aperto)
--   Fornitori [QA-DEMO]
-- L'amministratore e' l'utente con email mat.romeo@stud.uniroma3.it.
-- I tre condomini (utenti gia' esistenti) sono risolti per email.
-- Spese, preventivi, rate, bollettini e incassi NON sono inseriti: si creano dal browser.
-- Idempotente: se un condominio "[QA-DEMO] ..." esiste gia' viene saltato.
-- Pulizia completa: supabase/seed-dev/qa_contabilita_demo_pulizia.sql
-- Da eseguire nel SQL Editor di Supabase (ruolo postgres).
-- =============================================================================

do $seed_qa_contabilita_demo$
declare
  v_admin uuid;
  v_u1 uuid; v_u2 uuid; v_u3 uuid;
  v_tip uuid;
  v_c1 uuid; v_c2 uuid;
  v_p uuid; v_sc uuid; v_sa uuid; v_sb uuid; v_t uuid;
  v_unita jsonb := '{}'::jsonb;   -- interno -> uuid
  v_id uuid;
  r record;
begin
  select id into v_admin from public.utenti where email = 'mat.romeo@stud.uniroma3.it';
  select id into v_u1 from public.utenti where email = 'iltuositoweb.roma@gmail.com';
  select id into v_u2 from public.utenti where email = 'romeomatteo99@icloud.com';
  select id into v_u3 from public.utenti where email = 'romeomatteo29@gmail.com';
  select id into v_tip from public.tipologie_unita where descrizione = 'Appartamento' limit 1;
  if v_admin is null or v_u1 is null or v_u2 is null or v_u3 is null or v_tip is null then
    raise exception 'Utenti o tipologia non trovati: controllare le email nello script.';
  end if;

  -- ---------------------------------------------------------------- Condominio 1
  if not exists (select 1 from public.condomini where nome = '[QA-DEMO] Residenza Parco') then
    insert into public.condomini (admin_id, nome, tipo, indirizzo, citta, cap, provincia, codice_fiscale, iban_principale)
    values (v_admin, '[QA-DEMO] Residenza Parco', 'CONDOMINIO', 'Via del Parco 10', 'Roma', '00152', 'RM', '97810010581', 'IT60X0542811101000000111111')
    returning id into v_c1;
    insert into public.configurazioni_condominio (condominio_id, palazzo_id, abilita_contabilita_nuova) values (v_c1, null, true);

    insert into public.palazzi (condominio_id, nome_identificativo, indirizzo) values (v_c1, 'Palazzo Parco', 'Via del Parco 10') returning id into v_p;
    insert into public.scale_colonne (palazzo_id, tipo, nome) values (v_p, 'SCALA', 'Scala Unica') returning id into v_sc;

    v_unita := '{}'::jsonb;
    for r in select * from (values
      ('1', 1, 85, v_u1), ('2', 1, 84, v_u2), ('3', 2, 110, v_u3), ('4', 0, 55, v_u1)
    ) as t(interno, piano, mq, utente) loop
      insert into public.unita_immobiliari (palazzo_id, scala_colonna_id, tipologia_id, interno, piano, mq)
      values (v_p, v_sc, v_tip, r.interno, r.piano, r.mq) returning id into v_id;
      v_unita := v_unita || jsonb_build_object(r.interno, v_id);
      insert into public.anagrafiche_unita (unita_id, utente_id, tipo_possesso, quota_possesso, data_inizio, condominio_id)
      values (v_id, r.utente, 'PROPRIETARIO', 100, date '2026-01-01', v_c1);
    end loop;

    insert into public.tabelle_millesimali (condominio_id, nome, totale) values (v_c1, 'Tabella A - Proprietà Generale', 1000) returning id into v_t;
    insert into public.quote_millesimali (tabella_id, unita_id, valore_millesimale, condominio_id)
    values (v_t, (v_unita->>'1')::uuid, 250.5, v_c1), (v_t, (v_unita->>'2')::uuid, 249.5, v_c1),
           (v_t, (v_unita->>'3')::uuid, 333.33, v_c1), (v_t, (v_unita->>'4')::uuid, 166.67, v_c1);

    insert into public.esercizi_contabili (condominio_id, anno, data_inizio, data_fine, stato, stato_modello, saldo_iniziale_conto_centesimi, saldo_iniziale_cassa_centesimi, stato_rendiconto, registro_contabilita_completo, autore_id)
    values (v_c1, 2025, date '2025-01-01', date '2025-12-31', 'CHIUSO', 'CHIUSO', 500000, 0, 'IN_PREPARAZIONE', false, v_admin),
           (v_c1, 2026, date '2026-01-01', date '2026-12-31', 'PREVENTIVO', 'APERTO', 1000000, 0, 'IN_PREPARAZIONE', false, v_admin);
  end if;

  -- ---------------------------------------------------------------- Condominio 2
  if not exists (select 1 from public.condomini where nome = '[QA-DEMO] Palazzo Centrale') then
    insert into public.condomini (admin_id, nome, tipo, indirizzo, citta, cap, provincia, codice_fiscale, iban_principale)
    values (v_admin, '[QA-DEMO] Palazzo Centrale', 'CONDOMINIO', 'Piazza Centrale 24', 'Roma', '00186', 'RM', '97810020589', 'IT60X0542811101000000222222')
    returning id into v_c2;
    insert into public.configurazioni_condominio (condominio_id, palazzo_id, abilita_contabilita_nuova) values (v_c2, null, true);

    insert into public.palazzi (condominio_id, nome_identificativo, indirizzo) values (v_c2, 'Edificio Centrale', 'Piazza Centrale 24') returning id into v_p;
    insert into public.scale_colonne (palazzo_id, tipo, nome) values (v_p, 'SCALA', 'Scala A') returning id into v_sa;
    insert into public.scale_colonne (palazzo_id, tipo, nome) values (v_p, 'SCALA', 'Scala B') returning id into v_sb;

    v_unita := '{}'::jsonb;
    for r in select * from (values
      ('A1', 1, 75, v_u1, 'A'), ('A2', 2, 85, v_u2, 'A'), ('A3', 3, 100, v_u3, 'A'),
      ('B1', 1, 70, v_u1, 'B'), ('B2', 2, 80, v_u2, 'B'), ('B3', 3, 90, v_u3, 'B')
    ) as t(interno, piano, mq, utente, scala) loop
      insert into public.unita_immobiliari (palazzo_id, scala_colonna_id, tipologia_id, interno, piano, mq)
      values (v_p, case r.scala when 'A' then v_sa else v_sb end, v_tip, r.interno, r.piano, r.mq) returning id into v_id;
      v_unita := v_unita || jsonb_build_object(r.interno, v_id);
      insert into public.anagrafiche_unita (unita_id, utente_id, tipo_possesso, quota_possesso, data_inizio, condominio_id)
      values (v_id, r.utente, 'PROPRIETARIO', 100, date '2026-01-01', v_c2);
    end loop;

    -- Tabella A generale (6 unita')
    insert into public.tabelle_millesimali (condominio_id, nome, totale) values (v_c2, 'Tabella A - Generale', 1000) returning id into v_t;
    insert into public.quote_millesimali (tabella_id, unita_id, valore_millesimale, condominio_id)
    values (v_t, (v_unita->>'A1')::uuid, 150.25, v_c2), (v_t, (v_unita->>'A2')::uuid, 169.75, v_c2),
           (v_t, (v_unita->>'A3')::uuid, 200.00, v_c2), (v_t, (v_unita->>'B1')::uuid, 140.50, v_c2),
           (v_t, (v_unita->>'B2')::uuid, 160.50, v_c2), (v_t, (v_unita->>'B3')::uuid, 179.00, v_c2);

    -- Tabella B parziale: solo Scala A
    insert into public.tabelle_millesimali (condominio_id, nome, totale, palazzo_id, scala_colonna_id)
    values (v_c2, 'Tabella B - Ascensore Scala A', 1000, v_p, v_sa) returning id into v_t;
    insert into public.quote_millesimali (tabella_id, unita_id, valore_millesimale, condominio_id)
    values (v_t, (v_unita->>'A1')::uuid, 250.00, v_c2), (v_t, (v_unita->>'A2')::uuid, 333.33, v_c2),
           (v_t, (v_unita->>'A3')::uuid, 416.67, v_c2);

    -- Tabella C personalizzata: A3 e B3
    insert into public.tabelle_millesimali (condominio_id, nome, totale) values (v_c2, 'Tabella C - Piani alti', 1000) returning id into v_t;
    insert into public.quote_millesimali (tabella_id, unita_id, valore_millesimale, condominio_id)
    values (v_t, (v_unita->>'A3')::uuid, 500, v_c2), (v_t, (v_unita->>'B3')::uuid, 500, v_c2);

    insert into public.esercizi_contabili (condominio_id, anno, data_inizio, data_fine, stato, stato_modello, saldo_iniziale_conto_centesimi, saldo_iniziale_cassa_centesimi, stato_rendiconto, registro_contabilita_completo, autore_id)
    values (v_c2, 2026, date '2026-01-01', date '2026-12-31', 'PREVENTIVO', 'APERTO', 1500000, 0, 'IN_PREPARAZIONE', false, v_admin);
  end if;

  -- ---------------------------------------------------------------- Fornitori
  if not exists (select 1 from public.fornitori where ragione_sociale = '[QA-DEMO] Pulizie Splendor S.r.l.') then
    insert into public.fornitori (admin_id, ragione_sociale, p_iva, categoria, email, iban)
    values (v_admin, '[QA-DEMO] Pulizie Splendor S.r.l.', '01234561001', 'Pulizie', 'pulizie.demo@example.com', 'IT60X0542811101000000333333');
  end if;
  if not exists (select 1 from public.fornitori where ragione_sociale = '[QA-DEMO] Ascensori Roma S.r.l.') then
    insert into public.fornitori (admin_id, ragione_sociale, p_iva, categoria, email, iban)
    values (v_admin, '[QA-DEMO] Ascensori Roma S.r.l.', '01234561002', 'Ascensori', 'ascensori.demo@example.com', 'IT60X0542811101000000444444');
  end if;

  raise notice 'Seed QA contabilita completato.';
end
$seed_qa_contabilita_demo$;
