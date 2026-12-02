import assert from 'node:assert/strict';
import { test } from 'node:test';
import { destinazioneNotifica, ripartisciPerPannello } from './notificheLogic.ts';

const ID = 'd0000000-0000-4000-8000-000000000091';

test('comunicazione: sia il condòmino che l\'admin vanno al dettaglio dell\'oggetto', () => {
  const n = { tipo: 'COMUNICAZIONE', riferimento_tabella: 'bacheca_post', riferimento_id: ID };
  assert.equal(destinazioneNotifica(n, 'RESIDENTE'), `/comunicazioni/${ID}`);
  assert.equal(destinazioneNotifica(n, 'ADMIN'), `/admin/comunicazioni?dettaglioId=${ID}`);
});

test('assemblea senza riferimento porta all\'elenco assemblee e con assemblee_testata al dettaglio', () => {
  const n = { tipo: 'ASSEMBLEA', riferimento_tabella: null, riferimento_id: null };
  assert.equal(destinazioneNotifica(n, 'RESIDENTE'), '/assemblee');
  assert.equal(destinazioneNotifica(n, 'ADMIN'), '/admin/assemblee');

  const nDettaglio = { tipo: 'ASSEMBLEA', riferimento_tabella: 'assemblee_testata', riferimento_id: ID };
  assert.equal(destinazioneNotifica(nDettaglio, 'RESIDENTE'), `/assemblee/${ID}`);
  assert.equal(destinazioneNotifica(nDettaglio, 'ADMIN'), `/admin/assemblee/${ID}`);
});

test('nota o messaggio su ticket_messaggi porta al dettaglio segnalazione/manutenzione', () => {
  const n = { tipo: 'SEGNALAZIONE', riferimento_tabella: 'ticket_messaggi', riferimento_id: ID };
  assert.equal(destinazioneNotifica(n, 'RESIDENTE'), `/segnalazioni/${ID}`);
  assert.equal(destinazioneNotifica(n, 'ADMIN'), `/admin/manutenzione?dettaglioId=${ID}`);
});

test('raccolta differenziata, documenti e pacchi portineria puntano alle rispettive sezioni', () => {
  const nRaccolta = {
    tipo: 'RACCOLTA_DIFFERENZIATA',
    riferimento_tabella: 'raccolta_differenziata',
    riferimento_id: ID,
  };
  assert.equal(destinazioneNotifica(nRaccolta, 'RESIDENTE'), '/raccolta-differenziata');
  assert.equal(destinazioneNotifica(nRaccolta, 'ADMIN'), '/admin/raccolta-differenziata');

  const nDocumento = {
    tipo: 'DOCUMENTO',
    riferimento_tabella: 'documenti_metadata',
    riferimento_id: ID,
  };
  assert.equal(destinazioneNotifica(nDocumento, 'RESIDENTE'), `/documenti/${ID}`);
  assert.equal(destinazioneNotifica(nDocumento, 'ADMIN'), `/admin/documenti?dettaglioId=${ID}`);

  const nPacco = {
    tipo: 'PORTINERIA_PACCO',
    riferimento_tabella: 'registro_pacchi',
    riferimento_id: ID,
  };
  assert.equal(destinazioneNotifica(nPacco, 'RESIDENTE'), '/pacchi');
  assert.equal(destinazioneNotifica(nPacco, 'ADMIN'), null);
});

test('bollettino emesso: residente va a /pagamenti, admin al dettaglio in contabilità', () => {
  const n = { tipo: 'BOLLETTINO_EMESSO', riferimento_tabella: 'bollettini', riferimento_id: ID };
  assert.equal(destinazioneNotifica(n, 'RESIDENTE'), '/pagamenti');
  assert.equal(destinazioneNotifica(n, 'ADMIN'), `/admin/contabilita?tab=bollettini&dettaglioId=${ID}`);
});

test('segnalazione su ticket_testata: residente/portiere va a /segnalazioni/[id], admin a /admin/manutenzione?dettaglioId', () => {
  const n = { tipo: 'SEGNALAZIONE', riferimento_tabella: 'ticket_testata', riferimento_id: ID };
  assert.equal(destinazioneNotifica(n, 'RESIDENTE'), `/segnalazioni/${ID}`);
  assert.equal(destinazioneNotifica(n, 'ADMIN'), `/admin/manutenzione?dettaglioId=${ID}`);
});

test('riferimento non valido o tipo sconosciuto: nessuna destinazione precisa', () => {
  assert.equal(
    destinazioneNotifica({ tipo: 'COMUNICAZIONE', riferimento_tabella: 'bacheca_post', riferimento_id: 'x' }, 'RESIDENTE'),
    '/comunicazioni',
  );
  assert.equal(destinazioneNotifica({ tipo: 'PROVA', riferimento_tabella: null, riferimento_id: null }, 'RESIDENTE'), null);
  assert.equal(destinazioneNotifica({ tipo: 'ASSEMBLEA', riferimento_tabella: null, riferimento_id: null }, 'SUPER_ADMIN'), null);
});

test('il pannello mostra solo le non lette, al massimo 10, e conta le altre', () => {
  const righe = Array.from({ length: 14 }, (_, i) => ({ id: i, letta: false }));
  righe.push({ id: 99, letta: true });
  const { visibili, nascoste } = ripartisciPerPannello(righe);
  assert.equal(visibili.length, 10);
  assert.equal(nascoste, 4);
  assert.ok(visibili.every((r) => !r.letta));
});
