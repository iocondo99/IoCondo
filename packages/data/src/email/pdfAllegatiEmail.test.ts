import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generaPdfBollettinoEmesso,
  generaPdfConvocazioneAssemblea,
  isPdfBinarioValido,
  nomeFilePdfBollettino,
  nomeFilePdfConvocazione,
  pulisciDatiAssemblea,
  sanitizzaNomeFileAllegato,
} from './pdfAllegatiEmail.ts';

function estraiTestoGrezzoPdf(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('latin1');
}

test('isPdfBinarioValido: accetta solo PDF binari reali e rifiuta HTML o dati corrotti', () => {
  const htmlBytes = new TextEncoder().encode('<!DOCTYPE html><html><body>Ciao</body></html>');
  assert.equal(isPdfBinarioValido(htmlBytes), false);
  assert.equal(isPdfBinarioValido(new Uint8Array(0)), false);
  assert.equal(isPdfBinarioValido(null), false);

  const troncato = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
  assert.equal(isPdfBinarioValido(troncato), false);

  const pdfOk = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n%%EOF\n');
  assert.equal(isPdfBinarioValido(pdfOk), true);
});

test('sanitizzaNomeFileAllegato: rimuove path traversal, accenti e caratteri non sicuri MIME', () => {
  assert.equal(
    sanitizzaNomeFileAllegato('../../Estratto Conto Int. 1 (2026) — Condòmino.pdf'),
    'Estratto-Conto-Int.-1-2026-Condomino.pdf',
  );
  assert.equal(sanitizzaNomeFileAllegato('file;name\r\n.PDF'), 'file-name.pdf');
  assert.equal(sanitizzaNomeFileAllegato('   ', 'fallback.pdf'), 'fallback.pdf');
  assert.equal(nomeFilePdfBollettino(2026, 7), 'bollettino-2026-0007.pdf');
  assert.equal(
    nomeFilePdfConvocazione('2026-12-20T18:00:00Z', 'STRAORDINARIA'),
    'convocazione-assemblea-straordinaria-2026-12-20.pdf',
  );
});

test('pulisciDatiAssemblea: separa titolo, luogo fisico e seconda convocazione', () => {
  const res = pulisciDatiAssemblea({
    titolo: null,
    luogo: 'Titolo: Approvazione Bilancio | Sala Parrocchiale | 2ª conv.: 2026-12-21 ore 19:00',
  });
  assert.equal(res.titoloRisolto, 'Approvazione Bilancio');
  assert.equal(res.luogoPulito, 'Sala Parrocchiale');
  assert.ok(res.secondaConvIso);
});

test('generaPdfBollettinoEmesso: produce un PDF %PDF-1.4 binario valido con righe, IBAN e causale', () => {
  const pdf = generaPdfBollettinoEmesso({
    condominioNome: 'Condominio Monteverde',
    condominioIndirizzo: 'Via Po 10, Roma',
    condominioCodiceFiscale: '97000000581',
    numeroProgressivo: 14,
    anno: 2026,
    dataEmissione: '2026-12-01',
    dataScadenza: '2026-12-31',
    totaleCentesimi: 18550,
    importoPagatoCentesimi: 0,
    destinatarioNome: 'Mario Rossi',
    unitaLabel: 'Palazzina A · Int. 1',
    causale: 'Rata 4 Ordinaria 2026',
    ibanAccredito: 'IT60X0542811101000000123456',
    amministratoreNome: 'Studio Bianchi',
    righe: [
      { descrizione: 'Quota ordinaria 4ª rata', unitaLabel: 'Int. 1', importoCentesimi: 15000 },
      { descrizione: 'Quota riscaldamento', unitaLabel: 'Int. 1', importoCentesimi: 3550 },
    ],
  });

  assert.equal(isPdfBinarioValido(pdf), true);
  const raw = estraiTestoGrezzoPdf(pdf);
  assert.ok(raw.includes('Bollettino Condominiale n. 14/2026'));
  assert.ok(raw.includes('IT60X0542811101000000123456'));
  assert.ok(raw.includes('Rata 4 Ordinaria 2026'));
  assert.ok(raw.includes('185,50'));
});

test('generaPdfConvocazioneAssemblea: produce PDF binario valido multi-pagina su ODG lungo', () => {
  const puntiOdg = Array.from({ length: 24 }, (_, idx) => ({
    ordine: idx + 1,
    titolo: `Punto ${idx + 1}: Delibera lavori straordinari di manutenzione`,
    descrizione: 'Discussione e votazione preventivo lavori parti comuni, ripartizione millesimale e piano rateale.',
  }));

  const pdf = generaPdfConvocazioneAssemblea({
    condominioNome: 'Condominio Monteverde',
    condominioIndirizzo: 'Via Po 10, Roma',
    destinatarioNome: 'Mario Rossi',
    titolo: 'Assemblea Ordinaria 2026',
    tipo: 'ORDINARIA',
    dataPrimaConvocazione: '2026-12-20T07:00:00Z',
    dataSecondaConvocazione: '2026-12-21T18:00:00Z',
    dataPrincipale: '2026-12-21T18:00:00Z',
    luogo: 'Sala condominiale piano terra',
    amministratoreNome: 'Studio Bianchi',
    puntiOdg,
  });

  assert.equal(isPdfBinarioValido(pdf), true);
  const raw = estraiTestoGrezzoPdf(pdf);
  assert.ok(raw.includes('Avviso di Convocazione'));
  assert.ok(raw.includes('Modulo di delega'));
  assert.ok(raw.includes('Foglio 1 di 2') || raw.includes('Foglio 1 di 3'));
});
