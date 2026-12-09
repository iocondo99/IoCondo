import assert from 'node:assert/strict';
import test from 'node:test';
import {
  codificaHeaderRfc2047,
  costruisciMessaggioMimeRfc5322,
  dotStuffSmtp,
  encodeBase64Bytes,
  formattaDataRfc2822,
  formattaHeaderIndirizzo,
} from './mimeRfc5322.ts';
import { generaPdfBollettinoEmesso, isPdfBinarioValido } from './pdfAllegatiEmail.ts';

function decodificaRfc2047Header(headerFolded: string): string {
  const words = headerFolded
    .split(/\r\n\s+/)
    .map((token) => {
      const m = /^=\?UTF-8\?B\?([A-Za-z0-9+/=]+)\?=$/i.exec(token.trim());
      if (!m) return token;
      return Buffer.from(m[1]!, 'base64').toString('utf8');
    });
  return words.join('');
}

test('regressione email iCloud/iPhone: Subject non-ASCII + HTML + PDF allegato produce MIME RFC 5322 valido', () => {
  const pdfBytes = generaPdfBollettinoEmesso({
    condominioNome: 'Condominio Monteverde',
    numeroProgressivo: 1,
    anno: 2026,
    dataScadenza: '2026-12-31',
    totaleCentesimi: 32160,
    destinatarioNome: 'Condòmino Int. 1',
    unitaLabel: 'Palazzina A · Int. 1',
    righe: [{ descrizione: 'Saldo consuntivo', importoCentesimi: 32160 }],
  });
  assert.equal(isPdfBinarioValido(pdfBytes), true);

  const subject = 'Estratto conto personale 2026 (Palazzina A · Int. 1) - Condominio Monteverde';
  const text = [
    'Gentile Condòmino,',
    '',
    'In allegato trova il documento PDF strettamente personale.',
  ].join('\n');
  const html = [
    '<!DOCTYPE html>',
    '<html lang="it">',
    '<body>',
    '<table><tr><td style="color:#475569;">Quota consuntivo</td><td>€ 321,60</td></tr></table>',
    '<p>Unità immobiliare: Palazzina A · Int. 1 — Condòmino</p>',
    '</body>',
    '</html>',
  ].join('\n');

  const raw = costruisciMessaggioMimeRfc5322({
    fromDisplayName: 'Matteo Romeo (IoCondo)',
    fromAddress: 'iocondo.noreply@gmail.com',
    to: 'romeomatteo99@icloud.com',
    replyTo: 'mat.romeo@stud.uniroma3.it',
    subject,
    text,
    html,
    attachments: [
      {
        filename: 'estratto-conto-condominio-monteverde-2026-int-1-condomino-int-1.pdf',
        content: pdfBytes,
        contentType: 'application/pdf',
      },
    ],
    date: new Date('2026-12-09T15:54:54Z'),
    boundarySeed: 'testseed100',
  });

  // 1. Solo CRLF, zero \n nudi in tutto il messaggio
  assert.equal(/(?<!\r)\n/.test(raw), false, 'Non devono esserci LF privi di CR');

  // 2. Separazione header / body e validazione stretta di ogni riga header
  const splitIdx = raw.indexOf('\r\n\r\n');
  assert.ok(splitIdx > 0, 'Deve esistere la riga vuota di separazione header/body');
  const headerBlock = raw.slice(0, splitIdx);
  const bodyBlock = raw.slice(splitIdx + 4);
  const headerLines = headerBlock.split('\r\n');

  for (const line of headerLines) {
    assert.ok(
      /^[A-Za-z0-9-]+: /.test(line) || line.startsWith(' '),
      `Riga header RFC 5322 non valida: "${line}"`,
    );
  }

  // 3. Verifica Subject folded e decodificabile identico all'originale
  const subjectStart = headerLines.findIndex((l) => l.startsWith('Subject: '));
  assert.ok(subjectStart >= 0, 'Header Subject mancante');
  const subjectLines = [headerLines[subjectStart]!];
  for (let i = subjectStart + 1; i < headerLines.length; i++) {
    if (!headerLines[i]!.startsWith(' ')) break;
    subjectLines.push(headerLines[i]!);
  }
  assert.ok(subjectLines.length >= 2, 'Subject lungo non-ASCII deve essere spezzato con folding valido');
  for (const sl of subjectLines) {
    assert.ok(sl.length <= 78, `Riga Subject oltre 78 char (${sl.length}): ${sl}`);
  }
  const subjectValore = [
    subjectLines[0]!.slice('Subject: '.length),
    ...subjectLines.slice(1),
  ].join('\r\n');
  assert.equal(decodificaRfc2047Header(subjectValore), subject);

  // 4. Header fondamentali esatti
  assert.ok(headerLines.includes('From: "Matteo Romeo (IoCondo)" <iocondo.noreply@gmail.com>'));
  assert.ok(headerLines.includes('To: romeomatteo99@icloud.com'));
  assert.ok(headerLines.includes('Reply-To: mat.romeo@stud.uniroma3.it'));
  assert.ok(headerLines.includes('Date: Wed, 09 Dec 2026 15:54:54 +0000'));
  assert.ok(headerLines.includes('MIME-Version: 1.0'));
  assert.ok(headerLines.includes('Content-Type: multipart/mixed; boundary="mix_testseed100"'));

  // 5. Verifica decodifica byte-for-byte dell'HTML e del PDF allegato
  assert.ok(bodyBlock.includes('--mix_testseed100\r\n'));
  assert.ok(bodyBlock.includes('--alt_testseed100\r\n'));
  assert.ok(bodyBlock.includes('--alt_testseed100--\r\n'));
  assert.ok(bodyBlock.includes('--mix_testseed100--\r\n'));

  const htmlMarker = 'Content-Type: text/html; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n';
  const htmlStart = bodyBlock.indexOf(htmlMarker);
  assert.ok(htmlStart >= 0);
  const htmlPayloadStart = htmlStart + htmlMarker.length;
  const htmlPayloadEnd = bodyBlock.indexOf('\r\n--alt_testseed100--', htmlPayloadStart);
  const htmlB64Lines = bodyBlock.slice(htmlPayloadStart, htmlPayloadEnd).split('\r\n');
  for (const l of htmlB64Lines) {
    assert.ok(l.length <= 76, `Riga base64 HTML oltre 76 char: ${l.length}`);
  }
  const htmlDecoded = Buffer.from(htmlB64Lines.join(''), 'base64').toString('utf8');
  assert.equal(htmlDecoded, html);

  const pdfHeaderMarker =
    'Content-Type: application/pdf; name="estratto-conto-condominio-monteverde-2026-int-1-condomino-int-1.pdf"\r\n' +
    'Content-Disposition: attachment; filename="estratto-conto-condominio-monteverde-2026-int-1-condomino-int-1.pdf"\r\n' +
    'Content-Transfer-Encoding: base64\r\n\r\n';
  const pdfStart = bodyBlock.indexOf(pdfHeaderMarker);
  assert.ok(pdfStart >= 0);
  const pdfPayloadStart = pdfStart + pdfHeaderMarker.length;
  const pdfPayloadEnd = bodyBlock.indexOf('\r\n--mix_testseed100--', pdfPayloadStart);
  const pdfB64Lines = bodyBlock.slice(pdfPayloadStart, pdfPayloadEnd).split('\r\n');
  for (const l of pdfB64Lines) {
    assert.ok(l.length <= 76, `Riga base64 PDF oltre 76 char: ${l.length}`);
  }
  const pdfDecoded = new Uint8Array(Buffer.from(pdfB64Lines.join(''), 'base64'));
  assert.deepEqual(pdfDecoded, pdfBytes);
});

test('From con accenti non-ASCII usa RFC 2047 senza virgolette', () => {
  const header = formattaHeaderIndirizzo({
    displayName: 'Niccolò Rossi (IoCondo)',
    address: 'iocondo.noreply@gmail.com',
  });
  assert.equal(header.startsWith('=?UTF-8?B?'), true);
  assert.equal(header.includes('"'), false);
  assert.equal(header.endsWith(' <iocondo.noreply@gmail.com>'), true);

  const encodedPart = header.slice(0, header.lastIndexOf(' <'));
  assert.equal(decodificaRfc2047Header(encodedPart), 'Niccolò Rossi (IoCondo)');
});

test('Oggetto corto puro ASCII non viene codificato RFC 2047', () => {
  const subject = 'Avviso pagamento quota condominiale';
  assert.equal(codificaHeaderRfc2047(subject), subject);
});

test('Email senza allegati usa multipart/alternative al top-level senza multipart/mixed', () => {
  const raw = costruisciMessaggioMimeRfc5322({
    fromDisplayName: 'IoCondo',
    fromAddress: 'iocondo.noreply@gmail.com',
    to: 'condomino@example.it',
    subject: 'Nuova comunicazione importante',
    text: 'Testo semplice',
    html: '<p>Testo HTML</p>',
    boundarySeed: 'noatt1',
  });

  assert.equal(raw.includes('Content-Type: multipart/alternative; boundary="alt_noatt1"'), true);
  assert.equal(raw.includes('multipart/mixed'), false);
  assert.equal(raw.includes('--alt_noatt1--\r\n'), true);
});

test('PDF grande oltre 200 KB viene codificato in base64 senza stack overflow e decodifica identico', () => {
  const grande = new Uint8Array(250 * 1024);
  const prefix = new TextEncoder().encode('%PDF-1.4\n');
  grande.set(prefix, 0);
  for (let i = prefix.length; i < grande.length; i++) {
    grande[i] = (i * 31) & 0xff;
  }

  const b64 = encodeBase64Bytes(grande);
  const decoded = new Uint8Array(Buffer.from(b64, 'base64'));
  assert.deepEqual(decoded, grande);
});

test('dotStuffSmtp raddoppia il punto iniziale solo ad inizio riga RFC 5322', () => {
  const input = 'Prima riga\r\n.Riga con punto\r\n..Due punti\r\nPunto.in.mezzo';
  const expected = 'Prima riga\r\n..Riga con punto\r\n...Due punti\r\nPunto.in.mezzo';
  assert.equal(dotStuffSmtp(input), expected);
});

test('Protezione header injection neutralizza CR/LF in Subject, To e Reply-To', () => {
  const raw = costruisciMessaggioMimeRfc5322({
    fromAddress: 'iocondo.noreply@gmail.com',
    to: 'user@example.com\r\nBcc: evil@attacker.tld',
    replyTo: 'admin@example.com\nCc: steal@attacker.tld',
    subject: 'Oggetto test\r\nBcc: spy@attacker.tld',
    text: 'Corpo',
    boundarySeed: 'inj1',
  });

  const headerBlock = raw.slice(0, raw.indexOf('\r\n\r\n'));
  const headerLines = headerBlock.split('\r\n');
  assert.equal(headerLines.some((l) => /^Bcc:/i.test(l)), false);
  assert.equal(headerLines.some((l) => /^Cc:/i.test(l)), false);
  assert.equal(formattaDataRfc2822(new Date('2026-01-05T04:05:06Z')), 'Mon, 05 Jan 2026 04:05:06 +0000');
});
