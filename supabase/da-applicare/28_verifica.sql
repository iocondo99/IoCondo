-- Verifica sola lettura per 28_tipologia_utenti.sql

select
    exists (
        select 1
          from information_schema.columns
         where table_schema = 'public'
           and table_name = 'utenti'
           and column_name = 'tipologia'
    ) as colonna_utenti_tipologia_presente,
    (
        select count(*)
          from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.proname in (
               'calcola_tipologia_utente',
               'sync_tipologia_utente',
               'trg_sync_tipologia_utenti',
               'trg_sync_tipologia_condomini',
               'trg_sync_tipologia_ruoli',
               'trg_sync_tipologia_anagrafiche'
           )
    ) as funzioni_attese_6,
    (
        select count(*)
          from pg_trigger t
          join pg_class c on c.oid = t.tgrelid
          join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public'
           and t.tgname in (
               'trg_sync_tipologia_utenti',
               'trg_sync_tipologia_condomini',
               'trg_sync_tipologia_ruoli',
               'trg_sync_tipologia_anagrafiche'
           )
           and not t.tgisinternal
    ) as trigger_attesi_4,
    (
        select count(*)
          from public.utenti u
          join auth.users au on au.id = u.id
         where u.tipologia is distinct from (au.raw_app_meta_data ->> 'tipologia')
    ) as disallineamenti_attesi_0;

-- Riepilogo valori calcolati per tipologia
select coalesce(tipologia, '(nessun ruolo)') as tipologia, count(*) as utenti
  from public.utenti
 group by tipologia
 order by count(*) desc, tipologia asc;
