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

test('badge RISERVATO AL SOLO CONDOMINO non si sovrappone a titolo ne a data nel sottotitolo', () => {
  const pdf = new PdfDocumentoA4Builder();
  pdf.nuovoFoglio({
    condominio: 'Condominio Monteverde',
    titoloFoglio: 'Estratto Conto Individuale del Condomino',
    sottotitolo:
      'Condomino Int. 1 | Palazzina A · Scala A · Int. 1 | Esercizio 2026 (01/01/2026 - 31/12/2026)',
    etichettaRiservato: 'RISERVATO AL SOLO CONDOMINO',
  });

  const text = decodificaAsciiLossy(pdf.build());
  const badgeMatch = /0\.725 0\.110 0\.110 rg ([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) re f/.exec(text);
  assert.ok(badgeMatch, 'rettangolo rosso RISERVATO mancante');
  const badgeY = Number(badgeMatch[2]);

  const titleMatch = /1 0 0 1 [\d.]+ ([\d.]+) Tm \(Estratto Conto Individuale del Condomino\) Tj/.exec(text);
  assert.ok(titleMatch, 'titolo foglio mancante');
  const titoloY = Number(titleMatch[1]);

  const subMatch =
    /1 0 0 1 [\d.]+ ([\d.]+) Tm \((?:\\.|[^)])*01\/01\/2026 - 31\/12\/2026(?:\\.|[^)])*\) Tj/.exec(
      text,
    );
  assert.ok(subMatch, 'sottotitolo con data esercizio mancante');
  const subY = Number(subMatch[1]);

  assert.ok(
    badgeY > titoloY + 9,
    `badge (y=${badgeY}) deve stare sopra al titolo (y=${titoloY})`,
  );
  assert.ok(
    badgeY > subY + 12,
    `badge (y=${badgeY}) non deve coprire il sottotitolo con la data (y=${subY})`,
  );
});

test('sottotitolo lungo oltre 110 caratteri va a capo dentro i limiti verticali del banner blu navy', () => {
  const pdf = new PdfDocumentoA4Builder();
  const subLungo =
    'Condomino Int. 12 | Palazzina Principale Torre Nord · Scala B · Piano 4 · Interno 12 | Esercizio 2026 (01/01/2026 - 31/12/2026)';
  assert.ok(subLungo.length > 110);

  pdf.nuovoFoglio({
    condominio: 'Condominio Residenziale Monteverde Alto',
    titoloFoglio: 'Estratto Conto Individuale del Condomino',
    sottotitolo: subLungo,
    etichettaRiservato: 'RISERVATO AL SOLO CONDOMINO',
  });

  const text = decodificaAsciiLossy(pdf.build());
  const bannerMatch = /0\.051 0\.231 0\.400 rg ([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) re f/.exec(text);
  assert.ok(bannerMatch, 'rettangolo banner blu navy mancante');
  const bannerY = Number(bannerMatch[2]);
  const bannerH = Number(bannerMatch[4]);
  const bannerTop = bannerY + bannerH;

  const righeSubMatch = [
    ...text.matchAll(/0\.878 0\.949 0\.996 rg 1 0 0 1 [\d.]+ ([\d.]+) Tm \(((?:\\.|[^)])+)\) Tj/g),
  ];
  assert.equal(righeSubMatch.length, 2, 'il sottotitolo lungo deve essere spezzato su 2 righe');

  const subY1 = Number(righeSubMatch[0]![1]);
  const subY2 = Number(righeSubMatch[1]![1]);
  assert.ok(subY2 < subY1, `la seconda riga (${subY2}) deve stare sotto la prima (${subY1})`);
  assert.ok(
    bannerY < subY2 && subY1 < bannerTop,
    `entrambe le righe del sottotitolo (${subY2}, ${subY1}) devono restare dentro [${bannerY}, ${bannerTop}]`,
  );
});
