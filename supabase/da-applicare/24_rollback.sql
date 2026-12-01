-- Rollback migrazione 24 (`assemblee_testata.titolo`)
begin;

alter table public.assemblee_testata
  drop column if exists titolo;

commit;
