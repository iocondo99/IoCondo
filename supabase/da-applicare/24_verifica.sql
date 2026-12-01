-- Verifica migrazione 24 (`assemblee_testata.titolo`)
select
  column_name,
  data_type,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'assemblee_testata'
  and column_name = 'titolo';
