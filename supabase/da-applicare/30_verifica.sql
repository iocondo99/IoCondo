-- =============================================================================
-- Verifica Migrazione 30: bucket privato `manuali-utente`, helper e policy RLS
-- =============================================================================

-- 1. Verifica bucket privato e MIME consentito
select
    b.id,
    b.public,
    b.file_size_limit,
    b.allowed_mime_types,
    case
        when b.id = 'manuali-utente'
         and b.public = false
         and 'application/pdf' = any(b.allowed_mime_types)
        then 'OK'
        else 'ERRORE: configurazione bucket non valida'
    end as esito
from storage.buckets b
where b.id = 'manuali-utente';

-- 2. Verifica funzione helper privata (security definer e non eseguibile da anon/public)
select
    n.nspname as schema_name,
    p.proname as function_name,
    p.prosecdef as is_security_definer,
    has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
    has_function_privilege('public', p.oid, 'EXECUTE') as public_can_execute,
    has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_can_execute,
    case
        when p.prosecdef = true
         and not has_function_privilege('anon', p.oid, 'EXECUTE')
         and not has_function_privilege('public', p.oid, 'EXECUTE')
         and has_function_privilege('authenticated', p.oid, 'EXECUTE')
        then 'OK'
        else 'ERRORE: privilegi funzione non sicuri'
    end as esito
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'private'
  and p.proname = 'can_read_manuale_utente';

-- 3. Verifica delle 4 policy su storage.objects
select
    policyname,
    cmd,
    roles,
    case
        when policyname in (
            'manuali_utente_select',
            'manuali_utente_insert',
            'manuali_utente_update',
            'manuali_utente_delete'
        )
        then 'OK'
        else 'ALTRA'
    end as esito
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname like 'manuali_utente_%'
order by policyname;
