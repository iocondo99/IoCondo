import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { TypedSupabaseClient } from '@iocondo/supabase-client';
import { createInvitiAdminService } from './invitiAdminService.ts';

type Row = Record<string, unknown>;

function creaMockDb(seed?: {
  inviti?: Row[];
  utenti?: Row[];
  palazzi?: Row[];
  unita?: Row[];
  ruoliPiattaforma?: Row[];
  ruoliUtente?: Row[];
  anagrafiche?: Row[];
}) {
  const state = {
    inviti: [...(seed?.inviti ?? [])],
    utenti: [...(seed?.utenti ?? [])],
    palazzi: [...(seed?.palazzi ?? [])],
    unita: [...(seed?.unita ?? [])],
    ruoliPiattaforma: [...(seed?.ruoliPiattaforma ?? [
      { id: 'r-cond', codice: 'CONDOMINO' },
      { id: 'r-port', codice: 'PORTIERE' },
      { id: 'r-admin', codice: 'ADMIN' },
    ])],
    ruoliUtente: [...(seed?.ruoliUtente ?? [])],
    anagrafiche: [...(seed?.anagrafiche ?? [])],
    rpcCalls: [] as Array<{ fn: string; params: Row }>,
  };

  let seq = 1;

  const client = {
    from(table: string) {
      const filters: Array<(r: Row) => boolean> = [];

      const rowsFor = (name: string): Row[] => {
        if (name === 'inviti_pendenti') return state.inviti;
        if (name === 'utenti') return state.utenti;
        if (name === 'palazzi') return state.palazzi;
        if (name === 'unita_immobiliari') return state.unita;
        if (name === 'ruoli_piattaforma') return state.ruoliPiattaforma;
        if (name === 'utente_entita_ruolo') return state.ruoliUtente;
        if (name === 'anagrafiche_unita') return state.anagrafiche;
        return [];
      };

      const apply = (rows: Row[]) => rows.filter((r) => filters.every((fn) => fn(r)));

      const enrichJoin = (name: string, rows: Row[]) => {
        if (name === 'utente_entita_ruolo') {
          return rows.map((r) => {
            const rp = state.ruoliPiattaforma.find((p) => p.id === r.ruolo_id);
            return { ...r, ruoli_piattaforma: rp ? { codice: rp.codice } : null };
          });
        }
        return rows;
      };

      const query: any = {
        select() {
          return query;
        },
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return query;
        },
        ilike(col: string, val: string) {
          filters.push((r) => String(r[col] ?? '').toLowerCase() === val.toLowerCase());
          return query;
        },
        is(col: string, val: unknown) {
          filters.push((r) => (val === null ? r[col] === null || r[col] === undefined : r[col] === val));
          return query;
        },
        in(col: string, vals: unknown[]) {
          const set = new Set(vals);
          filters.push((r) => set.has(r[col]));
          return query;
        },
        or() {
          filters.push((r) => !r.data_fine || String(r.data_fine) >= new Date().toISOString().slice(0, 10));
          return query;
        },
        order() {
          return query;
        },
        limit(n: number) {
          return {
            then(resolve: (res: { data: Row[]; error: null }) => void) {
              resolve({ data: enrichJoin(table, apply(rowsFor(table))).slice(0, n), error: null });
            },
          };
        },
        async maybeSingle() {
          const data = enrichJoin(table, apply(rowsFor(table)))[0] ?? null;
          return { data, error: null };
        },
        then(resolve: (res: { data: Row[]; error: null }) => void) {
          resolve({ data: enrichJoin(table, apply(rowsFor(table))), error: null });
        },
        insert(payload: Row | Row[]) {
          const list = Array.isArray(payload) ? payload : [payload];
          for (const item of list) {
            rowsFor(table).push({ id: `${table}-${seq++}`, ...item });
          }
          return Promise.resolve({ data: list, error: null });
        },
        update(patch: Row) {
          return {
            eq(col: string, val: unknown) {
              for (const row of rowsFor(table)) {
                if (row[col] === val) Object.assign(row, patch);
              }
              return Promise.resolve({ error: null });
            },
          };
        },
        delete() {
          return {
            eq(col: string, val: unknown) {
              const target = rowsFor(table);
              for (let i = target.length - 1; i >= 0; i--) {
                if (target[i]?.[col] === val) target.splice(i, 1);
              }
              return Promise.resolve({ error: null });
            },
            in(col: string, vals: unknown[]) {
              const set = new Set(vals);
              const target = rowsFor(table);
              for (let i = target.length - 1; i >= 0; i--) {
                if (set.has(target[i]?.[col])) target.splice(i, 1);
              }
              return Promise.resolve({ error: null });
            },
          };
        },
      };

      return query;
    },
    async rpc(fn: string, params: Row) {
      state.rpcCalls.push({ fn, params });
      if (fn === 'crea_invito') {
        const ruolo = state.ruoliPiattaforma.find((r) => r.codice === params.p_ruolo);
        state.inviti.push({
          token: `tok-new-${seq++}`,
          email: params.p_email,
          ruolo_proposto: ruolo?.id ?? 'r-cond',
          flag_portiere: Boolean(params.p_flag_portiere),
          condominio_id: params.p_condominio,
          unita_id: params.p_unita ?? null,
          scadenza: '2026-12-31T12:00:00.000Z',
          accettato_at: null,
          ruoli_piattaforma: ruolo ?? null,
          unita_immobiliari: null,
        });
      }
      return { error: null };
    },
  };

  return { db: client as unknown as TypedSupabaseClient, state };
}

describe('invitiAdminService.list e aggiornaRuolo', () => {
  it('converte un utente attivo da solo Condòmino a Condòmino e portiere, poi a solo Portiere', async () => {
    const { db, state } = creaMockDb({
      palazzi: [{ id: 'p1', condominio_id: 'c1' }],
      unita: [{ id: 'un-1', palazzo_id: 'p1', interno: '4', piano: 1 }],
      utenti: [{ id: 'u1', email: 'mario@test.it', nome_cognome: 'Mario Rossi' }],
      ruoliUtente: [{ id: 'uer-1', utente_id: 'u1', ruolo_id: 'r-cond', condominio_id: 'c1', unita_id: 'un-1' }],
      anagrafiche: [{ id: 'an-1', utente_id: 'u1', unita_id: 'un-1', data_inizio: '2026-01-01', data_fine: null }],
      inviti: [
        {
          token: 'tok-1',
          email: 'mario@test.it',
          ruolo_proposto: 'r-cond',
          flag_portiere: false,
          condominio_id: 'c1',
          unita_id: 'un-1',
          scadenza: '2026-12-01T10:00:00.000Z',
          accettato_at: '2026-11-25T10:00:00.000Z',
          ruoli_piattaforma: { id: 'r-cond', codice: 'CONDOMINO' },
          unita_immobiliari: { id: 'un-1', interno: '4', piano: 1, palazzi: { id: 'p1', nome_identificativo: 'Palazzo A' } },
        },
      ],
    });

    const svc = createInvitiAdminService(db);

    const prima = await svc.list('c1');
    assert.equal(prima.length, 1);
    assert.equal(prima[0]?.ruoloEtichetta, 'Condòmino');
    assert.equal(prima[0]?.utenteId, 'u1');

    // 1. Aggiunge anche Portiere -> Condòmino e portiere
    const resEntrambi = await svc.aggiornaRuolo({
      token: 'tok-1',
      condominioId: 'c1',
      email: 'mario@test.it',
      stato: 'ACCETTATO',
      utenteId: 'u1',
      unitaId: 'un-1',
      ruoloCondomino: true,
      ruoloPortiere: true,
    });
    assert.equal(resEntrambi.ruoloEtichetta, 'Condòmino e portiere');
    assert.equal(state.ruoliUtente.length, 2);

    const dopoEntrambi = await svc.list('c1');
    assert.equal(dopoEntrambi[0]?.ruoloEtichetta, 'Condòmino e portiere');

    // 2. Passa a solo Portiere -> rimuove CONDOMINO e chiude anagrafica unità
    const resPortiere = await svc.aggiornaRuolo({
      token: 'tok-1',
      condominioId: 'c1',
      email: 'mario@test.it',
      stato: 'ACCETTATO',
      utenteId: 'u1',
      unitaId: 'un-1',
      ruoloCondomino: false,
      ruoloPortiere: true,
    });
    assert.equal(resPortiere.ruoloCodice, 'PORTIERE');
    assert.equal(resPortiere.ruoloEtichetta, 'Portiere');
    assert.equal(state.ruoliUtente.length, 1);
    assert.equal(state.ruoliUtente[0]?.ruolo_id, 'r-port');
    assert.ok(state.anagrafiche[0]?.data_fine, 'Anagrafica attiva chiusa quando si rimuove ruolo Condòmino');

    const dopoPortiere = await svc.list('c1');
    assert.equal(dopoPortiere[0]?.ruoloCodice, 'PORTIERE');
    assert.equal(dopoPortiere[0]?.ruoloEtichetta, 'Portiere');
    assert.equal(dopoPortiere[0]?.unitaEtichetta, 'Personale condominiale');
  });

  it('aggiorna ruolo di un invito pendente tramite delete + crea_invito e rifiuta selezione vuota', async () => {
    const { db, state } = creaMockDb({
      inviti: [
        {
          token: 'tok-pend',
          email: 'nuovo@test.it',
          ruolo_proposto: 'r-cond',
          flag_portiere: false,
          condominio_id: 'c1',
          unita_id: 'un-1',
          scadenza: '2026-12-20T10:00:00.000Z',
          accettato_at: null,
          ruoli_piattaforma: { id: 'r-cond', codice: 'CONDOMINO' },
          unita_immobiliari: null,
        },
      ],
    });

    const svc = createInvitiAdminService(db);

    await assert.rejects(
      () =>
        svc.aggiornaRuolo({
          token: 'tok-pend',
          condominioId: 'c1',
          email: 'nuovo@test.it',
          stato: 'IN_ATTESA',
          ruoloCondomino: false,
          ruoloPortiere: false,
        }),
      /Seleziona almeno un ruolo/,
    );

    const res = await svc.aggiornaRuolo({
      token: 'tok-pend',
      condominioId: 'c1',
      email: 'nuovo@test.it',
      stato: 'IN_ATTESA',
      unitaId: 'un-1',
      ruoloCondomino: false,
      ruoloPortiere: true,
    });
    assert.equal(res.ruoloCodice, 'PORTIERE');
    assert.equal(state.rpcCalls.length, 1);
    assert.equal(state.rpcCalls[0]?.fn, 'crea_invito');
    assert.equal(state.rpcCalls[0]?.params.p_ruolo, 'PORTIERE');
    assert.equal(state.rpcCalls[0]?.params.p_unita, null);
    assert.equal(state.inviti.length, 1);
  });
});
