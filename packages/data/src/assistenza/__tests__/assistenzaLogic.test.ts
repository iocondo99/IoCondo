import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUCKET_MANUALI_UTENTE,
  CATALOGO_MANUALI_UTENTE,
  NUMERI_NAZIONALI_EMERGENZA,
  aggiornaListaOverrides,
  applicaOverrideNumeriEmergenza,
  componiNumeriEmergenza,
  costruisciContattiAmministrazione,
  manualiUtentePerRuolo,
  parseNumeriAssistenzaOverrides,
  trovaManualeUtente,
  validaModificaNumeroEmergenza,
  type FornitoreEmergenzaRaw,
  type PolizzaFabbricato,
} from '../assistenzaLogic.ts';

test('componiNumeriEmergenza: fornitori custom per ascensore e guasti, polizza fabbricato e 112', () => {
  const fornitori: FornitoreEmergenzaRaw[] = [
    {
      id: 'f-asc',
      ragione_sociale: 'Ascensori Express',
      telefono: '+39 02 887766',
      categoria: 'Ascensore',
    },
    {
      id: 'f-idr',
      ragione_sociale: 'Pronto Idraulico 24',
      telefono: '+39 02 112233',
      categoria: 'Idraulico',
    },
  ];

  const polizza: PolizzaFabbricato = {
    id: 'pol-1',
    compagnia: 'Generali Assicurazioni',
    numeroPolizza: 'GEN-2026-001',
    premioAnnuo: 3200,
    dataScadenza: '2026-12-31',
    docId: null,
  };

  const numeri = componiNumeriEmergenza(fornitori, polizza);

  // Deve contenere ascensore custom
  const asc = numeri.find((n) => n.categoria === 'ascensore');
  assert.ok(asc);
  assert.equal(asc.numero, '+39 02 887766');
  assert.ok(asc.titolo.includes('Ascensori Express'));

  // Deve contenere guasti custom
  const guasti = numeri.find((n) => n.categoria === 'guasti');
  assert.ok(guasti);
  assert.equal(guasti.numero, '+39 02 112233');

  // Deve contenere centrale sinistri polizza
  const ass = numeri.find((n) => n.categoria === 'assicurazione');
  assert.ok(ass);
  assert.ok(ass.titolo.includes('Generali Assicurazioni'));

  // Deve contenere numeri 112 e 115
  assert.ok(numeri.some((n) => n.numero === '112'));
  assert.ok(numeri.some((n) => n.numero === '115'));
});

test('componiNumeriEmergenza: fallback di default quando non ci sono fornitori né polizza', () => {
  const numeri = componiNumeriEmergenza([], null);

  const asc = numeri.find((n) => n.categoria === 'ascensore');
  assert.ok(asc);
  assert.equal(asc.numero, '800 123 456');

  const guasti = numeri.find((n) => n.categoria === 'guasti');
  assert.ok(guasti);
  assert.equal(guasti.numero, '+39 06 998877');

  // Nessuna polizza -> nessuna voce assicurazione
  assert.equal(numeri.some((n) => n.categoria === 'assicurazione'), false);

  // Numeri nazionali sempre presenti
  assert.equal(numeri.filter((n) => n.categoria === 'emergenza').length, NUMERI_NAZIONALI_EMERGENZA.length);
});

test('costruisciContattiAmministrazione: compone contatti con dati completi o fallback', () => {
  const completo = costruisciContattiAmministrazione({
    condominioNome: 'Condominio Roma Appia',
    indirizzoCondominio: 'Via Appia Nuova 120',
    cittaCondominio: 'Roma',
    adminNome: 'Giulia Ferretti',
    adminEmail: 'giulia.ferretti@studioferretti.it',
    adminTelefono: '+39 06 5550202',
  });

  assert.equal(completo.amministratore, 'Giulia Ferretti');
  assert.equal(completo.nomeStudio, 'Studio Giulia Ferretti');
  assert.equal(completo.email, 'giulia.ferretti@studioferretti.it');
  assert.equal(completo.telefono, '+39 06 5550202');
  assert.equal(completo.indirizzoStudio, 'Via Appia Nuova 120, Roma');

  const fallback = costruisciContattiAmministrazione({
    condominioNome: 'Condominio Senza Indirizzo',
  });

  assert.equal(fallback.amministratore, 'Amministratore di Condominio');
  assert.equal(fallback.nomeStudio, 'Studio Amministratore di Condominio');
  assert.equal(fallback.email, 'amministrazione@iocondo.it');
  assert.equal(fallback.indirizzoStudio, 'Presso la sede del Condominio');
});

test('parseNumeriAssistenzaOverrides & applicaOverrideNumeriEmergenza: applica titolo, numero e visibilità', () => {
  const base = componiNumeriEmergenza([], null);
  const parsed = parseNumeriAssistenzaOverrides([
    { id: 'default-ascensore', titolo: 'Ascensori Rossi H24', numero: '800 999 000', visibile: false },
    { id: '', titolo: 'Invalido', numero: '123' },
    null,
  ]);
  assert.equal(parsed.length, 1);

  const aggiornati = applicaOverrideNumeriEmergenza(base, parsed);
  const asc = aggiornati.find((n) => n.id === 'default-ascensore');
  assert.ok(asc);
  assert.equal(asc.titolo, 'Ascensori Rossi H24');
  assert.equal(asc.numero, '800 999 000');
  assert.equal(asc.visibile, false);
});

test('validaModificaNumeroEmergenza & aggiornaListaOverrides: valida input e aggiorna lista', () => {
  assert.equal(validaModificaNumeroEmergenza({ titolo: 'A', numero: '123' }).valido, false);
  assert.equal(validaModificaNumeroEmergenza({ titolo: 'Titolo valido', numero: '1' }).valido, false);
  assert.equal(validaModificaNumeroEmergenza({ titolo: 'Fabbro Rossi', numero: '+39 06 112233' }).valido, true);

  const lista1 = aggiornaListaOverrides([], 'default-guasti', 'Fabbro Rossi', '+39 06 112233', false);
  assert.equal(lista1.length, 1);
  assert.equal(lista1[0]?.visibile, false);
  const lista2 = aggiornaListaOverrides(lista1, 'default-guasti', 'Fabbro Bianchi', '+39 06 445566', true);
  assert.equal(lista2.length, 1);
  assert.ok(lista2[0]);
  assert.equal(lista2[0].titolo, 'Fabbro Bianchi');
  assert.equal(lista2[0].numero, '+39 06 445566');
  assert.equal(lista2[0].visibile, true);
});

test('manualiUtentePerRuolo: visibilità e catalogo storage per amministratore, superadmin, condòmino e portiere', () => {
  assert.equal(BUCKET_MANUALI_UTENTE, 'manuali-utente');
  assert.equal(CATALOGO_MANUALI_UTENTE.length, 2);

  for (const m of CATALOGO_MANUALI_UTENTE) {
    assert.equal(m.percorsoStorage.startsWith('/'), false);
    assert.equal(m.percorsoStorage, m.nomeFile);
  }

  assert.equal(trovaManualeUtente('amministratore')?.nomeFile, 'ioCondo_Manuale_Amministratore.pdf');
  assert.equal(
    trovaManualeUtente('condomino-portiere')?.nomeFile,
    'ioCondo_Manuale_Condomino_Portiere.pdf',
  );
  assert.equal(trovaManualeUtente('inesistente' as never), null);

  // Amministratore in vista ADMIN -> entrambi i manuali
  const adminLista = manualiUtentePerRuolo({
    vista: 'ADMIN',
    ruoli: new Set(['ADMIN']),
  });
  assert.deepEqual(
    adminLista.map((m) => m.id),
    ['amministratore', 'condomino-portiere'],
  );

  // Super Admin in vista ADMIN o SUPER_ADMIN -> entrambi i manuali
  const superAdminLista = manualiUtentePerRuolo({
    vista: 'SUPER_ADMIN',
    ruoli: new Set(),
    isSuperAdmin: true,
  });
  assert.deepEqual(
    superAdminLista.map((m) => m.id),
    ['amministratore', 'condomino-portiere'],
  );
  const superAdminInAdminLista = manualiUtentePerRuolo({
    vista: 'ADMIN',
    ruoli: new Set(),
    isSuperAdmin: true,
  });
  assert.deepEqual(
    superAdminInAdminLista.map((m) => m.id),
    ['amministratore', 'condomino-portiere'],
  );

  // Condòmino in vista RESIDENTE -> solo manuale condòmino/portiere
  const condominoLista = manualiUtentePerRuolo({
    vista: 'RESIDENTE',
    ruoli: new Set(['CONDOMINO']),
  });
  assert.deepEqual(
    condominoLista.map((m) => m.id),
    ['condomino-portiere'],
  );

  // Portiere in vista RESIDENTE -> solo manuale condòmino/portiere
  const portiereLista = manualiUtentePerRuolo({
    vista: 'RESIDENTE',
    ruoli: new Set(['PORTIERE']),
  });
  assert.deepEqual(
    portiereLista.map((m) => m.id),
    ['condomino-portiere'],
  );

  // Ibrido Condòmino + Portiere in vista RESIDENTE -> solo manuale condòmino/portiere
  const ibridoResidente = manualiUtentePerRuolo({
    vista: 'RESIDENTE',
    ruoli: new Set(['CONDOMINO', 'PORTIERE']),
  });
  assert.deepEqual(
    ibridoResidente.map((m) => m.id),
    ['condomino-portiere'],
  );

  // Ibrido Admin + Condòmino: cambia in base alla vista scelta
  const ibridoInResidente = manualiUtentePerRuolo({
    vista: 'RESIDENTE',
    ruoli: new Set(['ADMIN', 'CONDOMINO']),
  });
  assert.deepEqual(
    ibridoInResidente.map((m) => m.id),
    ['condomino-portiere'],
  );
  const ibridoInAdmin = manualiUtentePerRuolo({
    vista: 'ADMIN',
    ruoli: new Set(['ADMIN', 'CONDOMINO']),
  });
  assert.deepEqual(
    ibridoInAdmin.map((m) => m.id),
    ['amministratore', 'condomino-portiere'],
  );

  // Nessun ruolo o vista nulla -> lista vuota
  assert.deepEqual(manualiUtentePerRuolo({ vista: null, ruoli: new Set(['ADMIN']) }), []);
  assert.deepEqual(manualiUtentePerRuolo({ vista: 'RESIDENTE', ruoli: new Set() }), []);
});

