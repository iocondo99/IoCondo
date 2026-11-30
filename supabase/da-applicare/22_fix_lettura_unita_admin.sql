-- =====================================================================
-- 22 - Inserimento unità immobiliari: "new row violates row-level security policy"
-- DA APPLICARE dal SQL Editor (dopo 21_fix_sicurezza.sql). Non ancora eseguito.
-- =====================================================================
-- Causa: l'app inserisce l'unità e la rilegge subito (insert ... returning). La rilettura deve
-- rispettare la regola di LETTURA, che dopo lo script 21 è:
--     is_superadmin() or has_unita_access(id)
-- has_unita_access(id) cerca l'unità per id nella tabella, ma durante lo stesso inserimento la
-- riga nuova non è ancora visibile alla funzione: il risultato è "falso" e Postgres rifiuta
-- l'operazione con il messaggio "new row violates row-level security policy".
-- Correzione: l'amministratore del condominio legge le unità tramite il palazzo della riga
-- (colonna palazzo_id, sempre disponibile), come già fanno inserimento e modifica.

begin;

drop policy if exists unita_immobiliari_select on public.unita_immobiliari;
create policy unita_immobiliari_select on public.unita_immobiliari
    for select to authenticated
    using (
        public.is_superadmin()
        or public.is_admin_of(public.cond_of_palazzo(palazzo_id))
        or public.has_unita_access(id)
    );

commit;

-- Verifica
select policyname, cmd, qual
  from pg_policies
 where schemaname = 'public' and tablename = 'unita_immobiliari'
 order by cmd;
