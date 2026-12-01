import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { TypedSupabaseClient } from '@iocondo/supabase-client';
import { createAssembleeAdminService } from '../admin/assembleeAdminService.ts';
import {
  inserisciNotificheInAppSeAssenti,
  risolviDestinatariResidentiCondominio,
} from './destinatariNotifiche.ts';

type Row = Record<string, unknown>;

function creaMockDb(seed?: {
  condomini?: Row[];
  ruoliCondominio?: Row[];
  palazzi?: Row[];
  unita?: Row[];
  anagrafiche?: Row[];
  assemblee?: Row[];
  notifiche?: Row[];
}) {
  const state = {
    condomini: seed?.condomini ?? [],
    ruoliCondominio: seed?.ruoliCondominio ?? [],
    palazzi: seed?.palazzi ?? [],
    unita: seed?.unita ?? [],
    anagrafiche: seed?.anagrafiche ?? [],
    assemblee: seed?.assemblee ?? [],
    notifiche: [...(seed?.notifiche ?? [])],
  };

  const client = {
    from(table: string) {
      const filters: Array<(r: Row) => boolean> = [];
      let selectCols = '*';

      const apply = (rows: Row[]) => rows.filter((r) => filters.every((fn) => fn(r)));

      const query: any = {
        select(cols: string) {
          selectCols = cols;
          return query;
        },
        eq(col: string, val: unknown) {
          filters.push((r) => {
            if (col === 'ruoli_piattaforma.codice') {
              const rp = r.ruoli_piattaforma as { codice?: string } | undefined;
              return rp?.codice === val;
            }
            return r[col] === val;
          });
          return query;
        },
        in(col: string, vals: unknown[]) {
          const set = new Set(vals);
          filters.push((r) => set.has(r[col]));
          return query;
        },
        or(_expr: string) {
          filters.push((r) => !r.data_fine || String(r.data_fine) >= '2026-01-01');
          return query;
        },
        async maybeSingle() {
          const data = apply(rowsFor(table))[0] ?? null;
          return { data, error: null };
        },
        then(resolve: (res: { data: Row[]; error: null }) => void) {
          resolve({ data: apply(rowsFor(table)), error: null });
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
        async insert(payload: Row | Row[]) {
          const list = Array.isArray(payload) ? payload : [payload];
          for (const item of list) {
            state.notifiche.push({ id: `n-${state.notifiche.length + 1}`, ...item });
          }
          return { data: list, error: null };
        },
      };

      function rowsFor(name: string): Row[] {
        if (name === 'condomini') return state.condomini;
        if (name === 'utente_entita_ruolo') return state.ruoliCondominio;
        if (name === 'palazzi') return state.palazzi;
        if (name === 'unita_immobiliari') return state.unita;
        if (name === 'anagrafiche_unita') return state.anagrafiche;
        if (name === 'assemblee_testata') return state.assemblee;
        if (name === 'notifiche') return state.notifiche;
        return [];
      }

      void selectCols;
      return query;
    },
  };

  return { db: client as unknown as TypedSupabaseClient, state };
}

describe('destinatariNotifiche + assembleeAdminService notifiche', () => {
  it('risolviDestinatariResidentiCondominio include condòmini e portiere ma esclude sempre gli ADMIN e l’attore', async () => {
    const { db } = creaMockDb({
      condomini: [{ id: 'c1', admin_id: 'u-admin-titolare' }],
      ruoliCondominio: [
        { utente_id: 'u-admin-ruolo', condominio_id: 'c1', unita_id: null, ruoli_piattaforma: { codice: 'ADMIN' } },
        { utente_id: 'u-portiere', condominio_id: 'c1', unita_id: null, ruoli_piattaforma: { codice: 'PORTIERE' } },
        { utente_id: 'u-cond-diretto', condominio_id: 'c1', unita_id: null, ruoli_piattaforma: { codice: 'CONDOMINO' } },
      ],
      palazzi: [
        { id: 'p1', condominio_id: 'c1' },
        { id: 'p2', condominio_id: 'c1' },
      ],
      unita: [
        { id: 'unita-1', palazzo_id: 'p1' },
        { id: 'unita-2', palazzo_id: 'p2' },
      ],
      anagrafiche: [
        { utente_id: 'u-cond-1', unita_id: 'unita-1', data_fine: null },
        // Anche se l'amministratore possiede un'unità, non deve ricevere notifiche per residenti
        { utente_id: 'u-admin-titolare', unita_id: 'unita-1', data_fine: null },
        { utente_id: 'u-cond-2', unita_id: 'unita-2', data_fine: null },
      ],
    });

    const tutti = await risolviDestinatariResidentiCondominio(db, { condominioId: 'c1' });
    assert.deepEqual(
      tutti.sort(),
      ['u-cond-1', 'u-cond-2', 'u-cond-diretto', 'u-portiere'],
    );

    // Ambito singolo palazzo: include portiere + condòmini del palazzo, esclude u-cond-2 (altro palazzo) e escludiUtenteId
    const soloPalazzo1 = await risolviDestinatariResidentiCondominio(db, {
      condominioId: 'c1',
      palazzoId: 'p1',
      escludiUtenteId: 'u-cond-1',
    });
    assert.deepEqual(soloPalazzo1.sort(), ['u-portiere']);
  });

  it('inserisciNotificheInAppSeAssenti deduplica sullo stesso evento ma consente titoli diversi sullo stesso riferimento', async () => {
    const { db, state } = creaMockDb({
      notifiche: [
        {
          id: 'n-1',
          utente_id: 'u-1',
          condominio_id: 'c1',
          titolo: 'Assemblea convocata',
          riferimento_tabella: 'assemblee_testata',
          riferimento_id: 'ass-1',
        },
      ],
    });

    const inseriteConvoca = await inserisciNotificheInAppSeAssenti(db, {
      condominioId: 'c1',
      userIds: ['u-1', 'u-2'],
      titolo: 'Assemblea convocata',
      corpo: 'Convocazione',
      tipo: 'ASSEMBLEA',
      riferimentoTabella: 'assemblee_testata',
      riferimentoId: 'ass-1',
      chiaveTitoloDedup: 'Assemblea convocata',
    });
    assert.equal(inseriteConvoca, 1);

    const inseriteVerbale = await inserisciNotificheInAppSeAssenti(db, {
      condominioId: 'c1',
      userIds: ['u-1', 'u-2'],
      titolo: 'Verbale assemblea disponibile',
      corpo: 'Verbale disponibile',
      tipo: 'ASSEMBLEA',
      riferimentoTabella: 'assemblee_testata',
      riferimentoId: 'ass-1',
      chiaveTitoloDedup: 'Verbale assemblea disponibile',
    });
    assert.equal(inseriteVerbale, 2);
    assert.equal(state.notifiche.length, 4);
  });

  it('assembleeAdminService notifica condòmini e portiere su convocazione e verbale con riferimento assemblee_testata', async () => {
    const { db, state } = creaMockDb({
      condomini: [{ id: 'c1', admin_id: 'u-admin' }],
      palazzi: [{ id: 'p1', condominio_id: 'c1' }],
      unita: [{ id: 'unita-1', palazzo_id: 'p1' }],
      anagrafiche: [{ utente_id: 'u-cond', unita_id: 'unita-1', data_fine: null }],
      ruoliCondominio: [
        { utente_id: 'u-portiere', condominio_id: 'c1', unita_id: null, ruoli_piattaforma: { codice: 'PORTIERE' } },
      ],
      assemblee: [
        {
          id: 'ass-100',
          condominio_id: 'c1',
          tipo: 'ORDINARIA',
          titolo: 'Assemblea Bilancio 2026',
          data: '2026-12-10T18:00:00.000Z',
          luogo: 'Sala Condominiale',
          stato: 'BOZZA',
        },
      ],
    });

    const svc = createAssembleeAdminService(db);
    const esitoConvoca = await svc.aggiornaStatoAssemblea('ass-100', 'CONVOCATA');
    assert.equal(esitoConvoca.ok, true);
    assert.equal(state.notifiche.length, 2);
    assert.deepEqual(
      state.notifiche.map((n) => n.utente_id).sort(),
      ['u-cond', 'u-portiere'],
    );
    assert.equal(state.notifiche[0]?.riferimento_tabella, 'assemblee_testata');
    assert.equal(state.notifiche[0]?.riferimento_id, 'ass-100');
    assert.match(String(state.notifiche[0]?.corpo), /Assemblea Bilancio 2026/);

    const esitoVerbale = await svc.notificaChiusuraAssemblea('c1', 'ass-100', 'Assemblea Bilancio 2026');
    assert.equal(esitoVerbale.ok, true);
    assert.equal(esitoVerbale.inviate, 2);
    assert.equal(state.notifiche.length, 4);
  });
});
