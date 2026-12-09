// Generatore puro RFC 5322 / RFC 2047 / MIME senza dipendenze esterne.
// Mantenere allineato con `supabase/functions/_shared/mimeRfc5322.ts`.

export interface AllegatoMimeBinario {
  filename: string;
  content: Uint8Array;
  contentType?: string;
}

export interface ParametriMessaggioMime {
  fromDisplayName?: string | null;
  fromAddress: string;
  to: string;
  replyTo?: string | null;
  subject: string;
  text: string;
  html?: string;
  attachments?: AllegatoMimeBinario[];
  date?: Date;
  messageId?: string;
  boundarySeed?: string;
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const GIORNI_UTC = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MESI_UTC = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const ASCII_STAMPABILE_REGEX = /^[\x20-\x7E]+$/;
const RFC5322_SPECIALS_REGEX = /[()<>@,;:\\".\[\]]/;
const utf8Encoder = new TextEncoder();

export function pulisciHeaderRfc5322(valore: string): string {
  return valore.replace(/[\r\n\0]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function encodeBase64Bytes(bytes: Uint8Array): string {
  const len = bytes.length;
  if (len === 0) return '';

  const chunks: string[] = [];
  let i = 0;

  while (i + 2 < len) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    chunks.push(
      BASE64_ALPHABET[(n >>> 18) & 63]! +
        BASE64_ALPHABET[(n >>> 12) & 63]! +
        BASE64_ALPHABET[(n >>> 6) & 63]! +
        BASE64_ALPHABET[n & 63]!,
    );
    i += 3;
  }

  const rimanenti = len - i;
  if (rimanenti === 1) {
    const n = bytes[i]! << 16;
    chunks.push(BASE64_ALPHABET[(n >>> 18) & 63]! + BASE64_ALPHABET[(n >>> 12) & 63]! + '==');
  } else if (rimanenti === 2) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8);
    chunks.push(
      BASE64_ALPHABET[(n >>> 18) & 63]! +
        BASE64_ALPHABET[(n >>> 12) & 63]! +
        BASE64_ALPHABET[(n >>> 6) & 63]! +
        '=',
    );
  }

  return chunks.join('');
}

export function encodeBase64Lines76(bytes: Uint8Array): string {
  const b64 = encodeBase64Bytes(bytes);
  if (!b64) return '';

  const righe: string[] = [];
  for (let i = 0; i < b64.length; i += 76) {
    righe.push(b64.slice(i, i + 76));
  }
  return righe.join('\r\n');
}

export function encodeBase64Utf8(testo: string): string {
  return encodeBase64Bytes(utf8Encoder.encode(testo));
}

export function encodeBase64Utf8Lines76(testo: string): string {
  return encodeBase64Lines76(utf8Encoder.encode(testo));
}

function concatBytes(parti: Uint8Array[], totale: number): Uint8Array {
  const out = new Uint8Array(totale);
  let offset = 0;
  for (const parte of parti) {
    out.set(parte, offset);
    offset += parte.length;
  }
  return out;
}

export function codificaHeaderRfc2047(valore: string): string {
  const pulito = pulisciHeaderRfc5322(valore);
  if (!pulito) return '';

  if (ASCII_STAMPABILE_REGEX.test(pulito) && pulito.length <= 65) {
    return pulito;
  }

  // Max 36 byte UTF-8 per chunk -> 48 char Base64 -> "=?UTF-8?B?...?=" lungo max 60 char (<= 75 RFC 2047).
  const MAX_CHUNK_BYTES = 36;
  const encodedWords: string[] = [];
  let partiCorrenti: Uint8Array[] = [];
  let lunghezzaCorrente = 0;

  for (const ch of pulito) {
    const charBytes = utf8Encoder.encode(ch);
    if (lunghezzaCorrente + charBytes.length > MAX_CHUNK_BYTES && partiCorrenti.length > 0) {
      const b64 = encodeBase64Bytes(concatBytes(partiCorrenti, lunghezzaCorrente));
      encodedWords.push(`=?UTF-8?B?${b64}?=`);
      partiCorrenti = [];
      lunghezzaCorrente = 0;
    }
    partiCorrenti.push(charBytes);
    lunghezzaCorrente += charBytes.length;
  }

  if (partiCorrenti.length > 0) {
    const b64 = encodeBase64Bytes(concatBytes(partiCorrenti, lunghezzaCorrente));
    encodedWords.push(`=?UTF-8?B?${b64}?=`);
  }

  return encodedWords.join('\r\n ');
}

export function formattaHeaderIndirizzo(from: {
  displayName?: string | null;
  address: string;
}): string {
  const addr = pulisciHeaderRfc5322(from.address);
  const name = pulisciHeaderRfc5322(from.displayName ?? '');
  if (!name) return addr;

  if (ASCII_STAMPABILE_REGEX.test(name)) {
    const safeName = name.replace(/["\\]/g, '').trim();
    if (!safeName) return addr;
    return RFC5322_SPECIALS_REGEX.test(safeName) ? `"${safeName}" <${addr}>` : `${safeName} <${addr}>`;
  }

  // Per RFC 2047 §5 gli encoded-word nel display name non vanno racchiusi tra virgolette.
  return `${codificaHeaderRfc2047(name)} <${addr}>`;
}

export function formattaDataRfc2822(date: Date): string {
  const d = Number.isNaN(date.getTime()) ? new Date() : date;
  const dayName = GIORNI_UTC[d.getUTCDay()]!;
  const dayNum = String(d.getUTCDate()).padStart(2, '0');
  const monthName = MESI_UTC[d.getUTCMonth()]!;
  const year = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${dayName}, ${dayNum} ${monthName} ${year} ${hh}:${mm}:${ss} +0000`;
}

export function dotStuffSmtp(rawRfc5322: string): string {
  return rawRfc5322
    .split('\r\n')
    .map((riga) => (riga.startsWith('.') ? `.${riga}` : riga))
    .join('\r\n');
}

function sanitizzaNomeHeaderAllegato(filename: string): string {
  const pulito = pulisciHeaderRfc5322(filename).replace(/["\\]/g, '');
  return pulito || 'allegato.pdf';
}

function costruisciParteTesto(textNormalizzato: string): string {
  return [
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    encodeBase64Utf8Lines76(textNormalizzato),
  ].join('\r\n');
}

function costruisciParteHtml(html: string): string {
  return [
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    encodeBase64Utf8Lines76(html),
  ].join('\r\n');
}

function costruisciMultipartAlternativeBody(
  altBoundary: string,
  textNormalizzato: string,
  html: string,
): string {
  return [
    `--${altBoundary}`,
    costruisciParteTesto(textNormalizzato),
    `--${altBoundary}`,
    costruisciParteHtml(html),
    `--${altBoundary}--`,
  ].join('\r\n');
}

export function costruisciMessaggioMimeRfc5322(params: ParametriMessaggioMime): string {
  const fromAddress = pulisciHeaderRfc5322(params.fromAddress);
  const to = pulisciHeaderRfc5322(params.to);
  const replyTo = params.replyTo ? pulisciHeaderRfc5322(params.replyTo) : '';
  const subjectEncoded = codificaHeaderRfc2047(params.subject);
  const dateHeader = formattaDataRfc2822(params.date ?? new Date());

  const seed = params.boundarySeed
    ? pulisciHeaderRfc5322(params.boundarySeed).replace(/[^A-Za-z0-9]/g, '') || 'iocondo'
    : crypto.randomUUID().replace(/-/g, '');

  const dominioRaw = fromAddress.includes('@') ? fromAddress.split('@')[1] ?? 'iocondo.app' : 'iocondo.app';
  const dominio = dominioRaw.replace(/[^A-Za-z0-9.-]/g, '') || 'iocondo.app';
  const messageId = params.messageId ? pulisciHeaderRfc5322(params.messageId) : `<${seed}@${dominio}>`;

  const headers: string[] = [
    `Date: ${dateHeader}`,
    `From: ${formattaHeaderIndirizzo({ displayName: params.fromDisplayName, address: fromAddress })}`,
    `To: ${to}`,
  ];
  if (replyTo) {
    headers.push(`Reply-To: ${replyTo}`);
  }
  headers.push(`Subject: ${subjectEncoded}`);
  headers.push(`Message-ID: ${messageId}`);
  headers.push('MIME-Version: 1.0');

  const textNormalizzato = params.text.replace(/\r?\n/g, '\r\n');
  const html = typeof params.html === 'string' && params.html.length > 0 ? params.html : undefined;
  const allegati = params.attachments ?? [];

  const altBoundary = `alt_${seed}`;
  const mixBoundary = `mix_${seed}`;

  if (allegati.length > 0) {
    headers.push(`Content-Type: multipart/mixed; boundary="${mixBoundary}"`);

    const corpoMix: string[] = [`--${mixBoundary}`];
    if (html) {
      corpoMix.push(`Content-Type: multipart/alternative; boundary="${altBoundary}"`);
      corpoMix.push('');
      corpoMix.push(costruisciMultipartAlternativeBody(altBoundary, textNormalizzato, html));
    } else {
      corpoMix.push(costruisciParteTesto(textNormalizzato));
    }

    for (const att of allegati) {
      const safeFilename = sanitizzaNomeHeaderAllegato(att.filename);
      const mimeType = pulisciHeaderRfc5322(att.contentType ?? 'application/pdf') || 'application/pdf';
      corpoMix.push(`--${mixBoundary}`);
      corpoMix.push(`Content-Type: ${mimeType}; name="${safeFilename}"`);
      corpoMix.push(`Content-Disposition: attachment; filename="${safeFilename}"`);
      corpoMix.push('Content-Transfer-Encoding: base64');
      corpoMix.push('');
      corpoMix.push(encodeBase64Lines76(att.content));
    }

    corpoMix.push(`--${mixBoundary}--`);
    return `${headers.join('\r\n')}\r\n\r\n${corpoMix.join('\r\n')}\r\n`;
  }

  if (html) {
    headers.push(`Content-Type: multipart/alternative; boundary="${altBoundary}"`);
    return `${headers.join('\r\n')}\r\n\r\n${costruisciMultipartAlternativeBody(altBoundary, textNormalizzato, html)}\r\n`;
  }

  headers.push('Content-Type: text/plain; charset="UTF-8"');
  headers.push('Content-Transfer-Encoding: base64');
  return `${headers.join('\r\n')}\r\n\r\n${encodeBase64Utf8Lines76(textNormalizzato)}\r\n`;
}
