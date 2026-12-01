import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { TypedSupabaseClient } from '@iocondo/supabase-client';
import { createCodaEmailService } from './codaEmailService.ts';

function creaMockDbAnteprimaFallback() {
  return {
    auth: {
      async getUser() {
        return { data: { user: { id: 'admin-1' } }, error: null };
      },
    },
    functions: {
      async invoke() {
        return { data: null, error: { message: 'Assemblea non trovata' } };
      },
    },
    from(table: string) {
      let result: { data: unknown; error: null } = { data: [], error: null };
      if (table === 'utente_entita_ruolo') {
        result = {
          data: [
            { utente_id: 'admin-1' },
            { utente_id: 'cond-1' },
            { utente_id: 'cond-2' },
          ],
          error: null,
        };
      } else if (table === 'palazzi') {
        result = { data: [{ id: 'pal-1' }], error: null };
      } else if (table === 'unita_immobiliari') {
        result = { data: [{ id: 'u-1' }], error: null };
      } else if (table === 'anagrafiche_unita') {
        result = { data: [{ utente_id: 'cond-3' }], error: null };
      } else if (table === 'utenti') {
        result = {
          data: [
            { id: 'cond-1', email: 'Mario@Example.it ', nome_cognome: 'Mario Rossi' },
            { id: 'cond-2', email: 'mario@example.it', nome_cognome: 'Mario Rossi Dup' },
            { id: 'cond-3', email: 'anna@example.it', nome_cognome: 'Anna Bianchi' },
            { id: 'cond-4', email: 'non-valida', nome_cognome: 'Senza Email' },
          ],
          error: null,
        };
      }

      const chain = {
        select() {
          return chain;
        },
        eq() {
          return chain;
        },
        in() {
          return chain;
        },
        or() {
          return chain;
        },
        then(resolve: (val: { data: unknown; error: null }) => void) {
          resolve(result);
        },
      };
      return chain;
    },
  } as unknown as TypedSupabaseClient;
}

test('anteprimaDestinatari: fallback RLS quando Edge Function rifiuta assemblea in BOZZA', async () => {
  const service = createCodaEmailService(creaMockDbAnteprimaFallback());
  const res = await service.anteprimaDestinatari({
    condominioId: 'd0000000-0000-4000-8000-000000000001',
    tipoEvento: 'CONVOCAZIONE_ASSEMBLEA',
    riferimentoId: 'ass-bozza-1',
  });

  assert.equal(res.destinatari.length, 2);
  assert.deepEqual(res.destinatari, [
    { email: 'anna@example.it', nome: 'Anna Bianchi' },
    { email: 'mario@example.it', nome: 'Mario Rossi' },
  ]);
});
