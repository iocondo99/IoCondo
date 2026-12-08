import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeWinAnsi, PdfDocumentoA4Builder } from './pdfBinarioBuilder.ts';

function decodificaAsciiLossy(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += String.fromCharCode(b);
  return out;
}

test('encodeWinAnsi codifica Euro, permille, accentate italiane ed escape parentesi', () => {
  const encoded = encodeWinAnsi('Totale € 1.250,00 (300,00 ‰) — caffè àèìòù \\ test');
  // '€' = 0x80, '‰' = 0x89, '(' e ')' precedute da '\' (0x5c)
  assert.ok(encoded.includes(0x80), 'deve contenere byte WinAnsi Euro 0x80');
  assert.ok(encoded.includes(0x89), 'deve contenere byte WinAnsi permille 0x89');
  assert.ok(encoded.includes(0xe0), 'deve contenere byte à (0xE0)');
  assert.ok(encoded.includes(0xf9), 'deve contenere byte ù (0xF9)');
  const ascii = decodificaAsciiLossy(encoded);
  assert.ok(ascii.includes('\\(300,00'));
  assert.ok(ascii.includes('\\\\ test'));
});

test('PdfDocumentoA4Builder genera un PDF multi-pagina valido con xref e %%EOF', () => {
  const pdf = new PdfDocumentoA4Builder();
  pdf
    .nuovoFoglio({
      condominio: 'Condominio Parco Verde',
      sottotitolo: 'Esercizio 2026',
      titoloFoglio: 'Foglio 1 — Copertina',
    })
    .aggiungiSezione('Sintesi')
    .aggiungiKpiRiga([
      { label: 'Entrate', valore: '€ 12.000,00', tono: 'ok' },
      { label: 'Uscite', valore: '€ 9.500,00', tono: 'navy' },
    ])
    .aggiungiParagrafo('Nota sintetica di prova con caratteri accentati: è, à, ò, ù.');

  pdf.nuovoFoglio({
    condominio: 'Condominio Parco Verde',
    sottotitolo: 'Esercizio 2026',
    titoloFoglio: 'Foglio 2 — Registro lungo',
    etichettaRiservato: 'RISERVATO SOLO AL DESTINATARIO',
  });

  const righeLunghe = Array.from({ length: 65 }, (_, idx) => ({
    celle: [`${idx + 1}`, `2026-01-${String((idx % 28) + 1).padStart(2, '0')}`, `Movimento numero ${idx + 1}`, `€ ${(idx + 1) * 10},00`],
  }));

  pdf.aggiungiTabella({
    colonne: [
      { header: '#', width: 35, align: 'right' },
      { header: 'Data', width: 80 },
      { header: 'Descrizione', width: 290 },
      { header: 'Importo', width: 100, align: 'right' },
    ],
    righe: righeLunghe,
  });

  const bytes = pdf.build();
  const text = decodificaAsciiLossy(bytes);

  assert.ok(text.startsWith('%PDF-1.4'), 'intestazione PDF 1.4 obbligatoria');
  assert.ok(text.includes('xref\n'), 'tabella xref presente');
  assert.ok(text.includes('startxref\n'), 'startxref presente');
  assert.ok(text.trimEnd().endsWith('%%EOF'), 'EOF finale presente');

  // Con 65 righe deve aver paginato oltre i 2 fogli iniziali
  const pageMatches = text.match(/\/Type \/Page\b/g) ?? [];
  assert.ok(pageMatches.length >= 3, `attese almeno 3 pagine, trovate ${pageMatches.length}`);
  assert.ok(text.includes(`Foglio 1 di ${pageMatches.length}`));
  assert.ok(text.includes(`Foglio ${pageMatches.length} di ${pageMatches.length}`));
});
