-- Verifica sola lettura per 27_notifiche_documenti.sql

select
    (select count(*)
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in ('destinatari_documento_unita_notifiche', 'trg_notifica_documenti_metadata')) as funzioni_attese_2,
    exists (
        select 1
          from pg_trigger t
          join pg_class c on c.oid = t.tgrelid
          join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public'
           and c.relname = 'documenti_metadata'
           and t.tgname = 'trg_notifica_documenti_metadata'
           and not t.tgisinternal
    ) as trigger_documenti_attivo;
