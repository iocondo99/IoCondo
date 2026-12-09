// Utility pure per la gestione email nelle Edge Functions (mittente amministratore, template HTML/testo, backoff).
// Canale di invio: SMTP Gmail nativo over TLS (vedi inviaViaGmail in fondo al file).

import {
  costruisciMessaggioMimeRfc5322,
  dotStuffSmtp,
  encodeBase64Utf8,
} from './mimeRfc5322.ts';
import { isPdfBinarioValido, sanitizzaNomeFileAllegato } from './pdfAllegati.ts';

export type TipoEventoEmail =
  | 'BOLLETTINO_EMESSO'
  | 'CONVOCAZIONE_ASSEMBLEA'
  | 'COMUNICAZIONE_IMPORTANTE'
  | 'ESTRATTO_CONTO_CONDOMINO';

export interface MittenteAmministratore {
  /** Nome mostrato come mittente (es. "Mario Rossi (IoCondo)"). */
  nomeVisualizzato: string;
  /**
   * Valore salvato in `coda_email.from_email`: qui è il solo display name,
   * perché la casella reale è sempre GMAIL_USER e viene imposta da inviaViaGmail.
   */
  fromEmail: string;
  /** Email reale dell'amministratore, usata come Reply-To. */
  replyToEmail: string | null;
}

export interface EmailRenderizzata {
  oggetto: string;
  htmlBody: string;
  textBody: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmailValida(email: string | null | undefined): email is string {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  return trimmed.length <= 320 && EMAIL_REGEX.test(trimmed);
}



function pulisciNomeHeader(nomeCognome?: string | null): string {
  if (typeof nomeCognome !== 'string') return 'Amministratore Condominio';
  const pulito = nomeCognome
    .replace(/[\r\n<>"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return pulito || 'Amministratore Condominio';
}


export function costruisciMittenteAmministratore(input: {
  nomeCognome?: string | null;
  email?: string | null;
}): MittenteAmministratore {
  // Il mittente reale è sempre la casella Gmail dell'app (GMAIL_USER): Gmail non
  // consente di spoofare un altro indirizzo. Conserviamo solo il nome mostrato
  // dell'amministratore e usiamo la sua email come Reply-To.
  const nome = pulisciNomeHeader(input.nomeCognome);
  const nomeVisualizzato = nome === 'Amministratore Condominio' ? nome : `${nome} (IoCondo)`;
  const replyToEmail = isEmailValida(input.email) ? input.email.trim().toLowerCase() : null;

  return {
    nomeVisualizzato,
    // Solo display name: inviaViaGmail aggiunge la casella reale <GMAIL_USER>.
    fromEmail: nomeVisualizzato,
    replyToEmail,
  };
}

export function costruisciIdempotencyKey(
  tipoEvento: TipoEventoEmail,
  riferimentoId: string,
  destinatarioEmail: string,
): string {
  return `${tipoEvento}:${riferimentoId}:${destinatarioEmail.trim().toLowerCase()}`;
}

export function calcolaProssimoTentativoIso(tentativiFalliti: number, adesso: Date = new Date()): string {
  const n = Math.max(1, Math.floor(tentativiFalliti));
  const minuti = Math.min(2 * Math.pow(3, n - 1), 120);
  return new Date(adesso.getTime() + minuti * 60_000).toISOString();
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formattaEuroDaCentesimi(centesimi: number): string {
  const euro = (centesimi / 100).toFixed(2).replace('.', ',');
  return `€ ${euro}`;
}

function formattaDataBreveIt(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Da definire';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formattaDataOraIt(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return 'Da definire';
  const d = new Date(isoDateTime);
  if (Number.isNaN(d.getTime())) return isoDateTime;
  const gg = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${gg}/${mm}/${yyyy} alle ${hh}:${min}`;
}

function costruisciNotaFooter(mittente: MittenteAmministratore): { html: string; text: string } {
  const nome = mittente.nomeVisualizzato;
  if (mittente.replyToEmail) {
    const testo = `Inviato per conto di ${nome}. Per rispondere utilizza il tasto Rispondi (destinatario: ${mittente.replyToEmail}).`;
    return {
      html: `<p style="margin:0;color:#475569;font-size:13px;line-height:1.5;">${escapeHtml(testo)}</p>`,
      text: testo,
    };
  }
  const testo = `Inviato per conto di ${nome} tramite IoCondo.`;
  return {
    html: `<p style="margin:0;color:#475569;font-size:13px;line-height:1.5;">${escapeHtml(testo)}</p>`,
    text: testo,
  };
}

function avvolgiLayoutHtml(params: {
  condominioNome: string;
  titoloBanner: string;
  contenutoHtml: string;
  mittente: MittenteAmministratore;
}): string {
  const footer = costruisciNotaFooter(params.mittente);
  return `<!DOCTYPE html>
<html lang="it">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E5E7EB;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:#0D3B66;padding:20px 24px;">
              <p style="margin:0 0 4px 0;font-size:12px;letter-spacing:0.5px;text-transform:uppercase;color:#CCFBF1;font-weight:600;">${escapeHtml(params.condominioNome)}</p>
              <h1 style="margin:0;font-size:20px;line-height:1.3;color:#FFFFFF;font-weight:600;">${escapeHtml(params.titoloBanner)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;font-size:15px;line-height:1.6;color:#0F172A;">
              ${params.contenutoHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 24px;background-color:#F8FAFC;border-top:1px solid #E5E7EB;">
              ${footer.html}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function generaTemplateBollettinoEmesso(
  dati: {
    condominioNome: string;
    destinatarioNome?: string | null;
    numeroProgressivo: number;
    anno: number;
    totaleCentesimi: number;
    dataScadenza: string;
    causale?: string | null;
    ibanAccredito?: string | null;
    unitaLabel?: string | null;
    righeDescrizione?: string[];
  },
  mittente: MittenteAmministratore,
): EmailRenderizzata {
  const num = `n. ${dati.numeroProgressivo}/${dati.anno}`;
  const importo = formattaEuroDaCentesimi(dati.totaleCentesimi);
  const scadenza = formattaDataBreveIt(dati.dataScadenza);
  const saluto = dati.destinatarioNome?.trim()
    ? `Gentile ${dati.destinatarioNome.trim()},`
    : 'Gentile Condòmino,';
  const oggetto = `Bollettino ${num} emesso (${importo}) - ${dati.condominioNome}`;

  const righeHtml = (dati.righeDescrizione ?? []).length
    ? `<ul style="margin:8px 0 16px 20px;padding:0;color:#475569;">${dati.righeDescrizione!
        .map((r) => `<li style="margin-bottom:4px;">${escapeHtml(r)}</li>`)
        .join('')}</ul>`
    : '';

  const contenutoHtml = `
    <p style="margin:0 0 12px 0;">${escapeHtml(saluto)}</p>
    <p style="margin:0 0 16px 0;">è stato emesso un nuovo bollettino condominiale per <strong>${escapeHtml(dati.condominioNome)}</strong>.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background-color:#F8FAFC;border:1px solid #E5E7EB;border-radius:8px;margin-bottom:16px;">
      <tr><td style="color:#475569;width:42%;">Bollettino</td><td style="font-weight:600;">${escapeHtml(num)}</td></tr>
      <tr><td style="color:#475569;">Importo totale</td><td style="font-weight:700;color:#0D3B66;">${escapeHtml(importo)}</td></tr>
      <tr><td style="color:#475569;">Scadenza</td><td style="font-weight:600;">${escapeHtml(scadenza)}</td></tr>
      ${dati.unitaLabel ? `<tr><td style="color:#475569;">Unità immobiliare</td><td>${escapeHtml(dati.unitaLabel)}</td></tr>` : ''}
      ${dati.causale ? `<tr><td style="color:#475569;">Causale</td><td>${escapeHtml(dati.causale)}</td></tr>` : ''}
      ${dati.ibanAccredito ? `<tr><td style="color:#475569;">IBAN accredito</td><td style="font-family:monospace;">${escapeHtml(dati.ibanAccredito)}</td></tr>` : ''}
    </table>
    ${righeHtml}
    <p style="margin:0;color:#475569;font-size:14px;">In allegato trova il bollettino in formato PDF. Puoi consultare il dettaglio completo anche nella sezione Pagamenti dell'app IoCondo.</p>
  `;

  const footer = costruisciNotaFooter(mittente);
  const textLines = [
    saluto,
    '',
    `È stato emesso il bollettino ${num} per ${dati.condominioNome}.`,
    `- Importo: ${importo}`,
    `- Scadenza: ${scadenza}`,
    dati.unitaLabel ? `- Unità immobiliare: ${dati.unitaLabel}` : null,
    dati.causale ? `- Causale: ${dati.causale}` : null,
    dati.ibanAccredito ? `- IBAN accredito: ${dati.ibanAccredito}` : null,
    ...(dati.righeDescrizione ?? []).map((r) => `  * ${r}`),
    '',
    "In allegato trova il bollettino in formato PDF. Puoi consultare il dettaglio completo anche nella sezione Pagamenti dell'app IoCondo.",
    '',
    footer.text,
  ].filter((l): l is string => l !== null);

  return {
    oggetto,
    htmlBody: avvolgiLayoutHtml({
      condominioNome: dati.condominioNome,
      titoloBanner: `Bollettino ${num} emesso`,
      contenutoHtml,
      mittente,
    }),
    textBody: textLines.join('\n'),
  };
}

export function generaTemplateConvocazioneAssemblea(
  dati: {
    condominioNome: string;
    destinatarioNome?: string | null;
    titolo?: string | null;
    tipo: string;
    dataPrimaConvocazione?: string | null;
    dataSecondaConvocazione?: string | null;
    dataPrincipale: string;
    luogo?: string | null;
    linkMeet?: string | null;
    puntiOdg: Array<{ ordine: number; titolo: string; descrizione?: string | null }>;
  },
  mittente: MittenteAmministratore,
): EmailRenderizzata {
  const tipoLabel = dati.tipo === 'STRAORDINARIA' ? 'Straordinaria' : 'Ordinaria';
  const titoloVisibile = dati.titolo?.trim() || `Assemblea ${tipoLabel}`;
  const saluto = dati.destinatarioNome?.trim()
    ? `Gentile ${dati.destinatarioNome.trim()},`
    : 'Gentile Condòmino,';
  const oggetto = `Convocazione ${titoloVisibile} - ${dati.condominioNome}`;

  const prima = dati.dataPrimaConvocazione
    ? formattaDataOraIt(dati.dataPrimaConvocazione)
    : formattaDataOraIt(dati.dataPrincipale);
  const seconda = dati.dataSecondaConvocazione
    ? formattaDataOraIt(dati.dataSecondaConvocazione)
    : null;

  const odgHtml = dati.puntiOdg.length
    ? `<ol style="margin:8px 0 16px 20px;padding:0;">${dati.puntiOdg
        .map(
          (p) =>
            `<li style="margin-bottom:6px;"><strong>${escapeHtml(p.titolo)}</strong>${
              p.descrizione ? `<br><span style="color:#475569;font-size:14px;">${escapeHtml(p.descrizione)}</span>` : ''
            }</li>`,
        )
        .join('')}</ol>`
    : '<p style="margin:0 0 16px 0;color:#475569;">Ordine del giorno disponibile in piattaforma.</p>';

  const contenutoHtml = `
    <p style="margin:0 0 12px 0;">${escapeHtml(saluto)}</p>
    <p style="margin:0 0 16px 0;">è convocata l'assemblea <strong>${escapeHtml(titoloVisibile)}</strong> del condominio <strong>${escapeHtml(dati.condominioNome)}</strong>.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background-color:#F8FAFC;border:1px solid #E5E7EB;border-radius:8px;margin-bottom:16px;">
      <tr><td style="color:#475569;width:42%;">1ª Convocazione</td><td style="font-weight:600;">${escapeHtml(prima)}</td></tr>
      ${seconda ? `<tr><td style="color:#475569;">2ª Convocazione</td><td style="font-weight:600;">${escapeHtml(seconda)}</td></tr>` : ''}
      ${dati.luogo ? `<tr><td style="color:#475569;">Luogo</td><td>${escapeHtml(dati.luogo)}</td></tr>` : ''}
    </table>
    <h2 style="margin:0 0 8px 0;font-size:16px;color:#0D3B66;">Ordine del giorno</h2>
    ${odgHtml}
    <p style="margin:0;color:#475569;font-size:14px;">In allegato trova l'avviso ufficiale di convocazione in formato PDF (comprensivo di modulo delega stampabile).</p>
  `;

  const footer = costruisciNotaFooter(mittente);
  const textLines = [
    saluto,
    '',
    `È convocata l'assemblea ${titoloVisibile} del condominio ${dati.condominioNome}.`,
    `- 1ª Convocazione: ${prima}`,
    seconda ? `- 2ª Convocazione: ${seconda}` : null,
    dati.luogo ? `- Luogo: ${dati.luogo}` : null,
    '',
    'Ordine del giorno:',
    ...(dati.puntiOdg.length
      ? dati.puntiOdg.map((p, idx) => `${p.ordine ?? idx + 1}. ${p.titolo}${p.descrizione ? ` - ${p.descrizione}` : ''}`)
      : ['Disponibile in piattaforma.']),
    '',
    "In allegato trova l'avviso ufficiale di convocazione in formato PDF (comprensivo di modulo delega stampabile).",
    '',
    footer.text,
  ].filter((l): l is string => l !== null);

  return {
    oggetto,
    htmlBody: avvolgiLayoutHtml({
      condominioNome: dati.condominioNome,
      titoloBanner: `Convocazione ${titoloVisibile}`,
      contenutoHtml,
      mittente,
    }),
    textBody: textLines.join('\n'),
  };
}

export function generaTemplateComunicazioneImportante(
  dati: {
    condominioNome: string;
    destinatarioNome?: string | null;
    titolo: string;
    corpo?: string | null;
    ambitoLabel: string;
    dataPubblicazione?: string | null;
  },
  mittente: MittenteAmministratore,
): EmailRenderizzata {
  const saluto = dati.destinatarioNome?.trim()
    ? `Gentile ${dati.destinatarioNome.trim()},`
    : 'Gentile Condòmino,';
  const titoloPulito = dati.titolo.trim() || 'Avviso condominiale';
  const oggetto = stripHeaderControl(
    `Nuova comunicazione importante: ${titoloPulito} - ${dati.condominioNome}`,
  );
  const corpoPulito =
    dati.corpo?.trim() || "Consulta i dettagli della comunicazione nell'app IoCondo.";
  const corpoHtml = escapeHtml(corpoPulito).replace(/\r?\n/g, '<br>');
  const dataPubb = dati.dataPubblicazione ? formattaDataOraIt(dati.dataPubblicazione) : null;

  const contenutoHtml = `
    <p style="margin:0 0 12px 0;">${escapeHtml(saluto)}</p>
    <p style="margin:0 0 16px 0;">l'amministratore ha pubblicato una <strong>nuova comunicazione importante</strong> nella bacheca del condominio <strong>${escapeHtml(dati.condominioNome)}</strong>.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background-color:#F8FAFC;border:1px solid #E5E7EB;border-radius:8px;margin-bottom:16px;">
      <tr><td style="color:#475569;width:36%;">Tipologia</td><td style="font-weight:600;color:#0D3B66;">Comunicazione importante</td></tr>
      <tr><td style="color:#475569;">Condominio</td><td>${escapeHtml(dati.condominioNome)}</td></tr>
      <tr><td style="color:#475569;">Destinatari</td><td>${escapeHtml(dati.ambitoLabel)}</td></tr>
      <tr><td style="color:#475569;">Oggetto avviso</td><td style="font-weight:600;">${escapeHtml(titoloPulito)}</td></tr>
      ${dataPubb ? `<tr><td style="color:#475569;">Pubblicata il</td><td>${escapeHtml(dataPubb)}</td></tr>` : ''}
    </table>
    <p style="margin:0 0 8px 0;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:0.4px;color:#475569;">Messaggio</p>
    <div style="padding:16px;background-color:#F8FAFC;border:1px solid #E5E7EB;border-left:4px solid #0EA5E9;border-radius:8px;margin-bottom:16px;"><p style="margin:0;color:#0F172A;line-height:1.6;">${corpoHtml}</p></div>
    <p style="margin:0;color:#475569;font-size:14px;">Puoi rileggere questa comunicazione e tutti gli avvisi nella sezione <strong>Comunicazioni</strong> dell'app IoCondo.</p>
  `;

  const footer = costruisciNotaFooter(mittente);
  const textLines = [
    saluto,
    '',
    `L'amministratore ha pubblicato una nuova comunicazione importante per il condominio ${dati.condominioNome}.`,
    `- Tipologia: Comunicazione importante`,
    `- Destinatari: ${dati.ambitoLabel}`,
    `- Oggetto avviso: ${titoloPulito}`,
    dataPubb ? `- Pubblicata il: ${dataPubb}` : null,
    '',
    'Messaggio:',
    corpoPulito,
    '',
    "Puoi rileggere questa comunicazione e tutti gli avvisi nella sezione Comunicazioni dell'app IoCondo.",
    '',
    footer.text,
  ].filter((l): l is string => l !== null);

  return {
    oggetto,
    htmlBody: avvolgiLayoutHtml({
      condominioNome: dati.condominioNome,
      titoloBanner: 'Nuova comunicazione importante',
      contenutoHtml,
      mittente,
    }),
    textBody: textLines.join('\n'),
  };
}

export function generaTemplateEstrattoContoCondomino(
  dati: {
    condominioNome: string;
    destinatarioNome?: string | null;
    unitaLabel: string;
    annoEsercizio: number;
    nomeFile: string;
    quotaConsuntivoCent?: number | null;
    rateVersateCent?: number | null;
    saldoConguaglioCent?: number | null;
  },
  mittente: MittenteAmministratore,
): EmailRenderizzata {
  const saluto = dati.destinatarioNome?.trim()
    ? `Gentile ${dati.destinatarioNome.trim()},`
    : 'Gentile Condòmino,';
  const oggetto = `Estratto conto personale ${dati.annoEsercizio} (${dati.unitaLabel}) - ${dati.condominioNome}`;

  const hasImporti =
    typeof dati.quotaConsuntivoCent === 'number' &&
    typeof dati.rateVersateCent === 'number' &&
    typeof dati.saldoConguaglioCent === 'number';

  const saldoLabel =
    hasImporti && dati.saldoConguaglioCent! > 0
      ? `Debito ${formattaEuroDaCentesimi(dati.saldoConguaglioCent!)}`
      : hasImporti && dati.saldoConguaglioCent! < 0
        ? `Credito ${formattaEuroDaCentesimi(Math.abs(dati.saldoConguaglioCent!))}`
        : hasImporti
          ? 'In pareggio (€ 0,00)'
          : null;

  const contenutoHtml = `
    <p style="margin:0 0 12px 0;">${escapeHtml(saluto)}</p>
    <p style="margin:0 0 16px 0;">l'amministratore ha pubblicato il Suo <strong>estratto conto individuale</strong> per l'esercizio <strong>${dati.annoEsercizio}</strong> del condominio <strong>${escapeHtml(dati.condominioNome)}</strong>.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background-color:#F8FAFC;border:1px solid #E5E7EB;border-radius:8px;margin-bottom:16px;">
      <tr><td style="color:#475569;width:42%;">Unità immobiliare</td><td style="font-weight:600;">${escapeHtml(dati.unitaLabel)}</td></tr>
      <tr><td style="color:#475569;">Documento riservato</td><td>${escapeHtml(dati.nomeFile)}</td></tr>
      ${hasImporti ? `<tr><td style="color:#475569;">Quota consuntivo</td><td>${escapeHtml(formattaEuroDaCentesimi(dati.quotaConsuntivoCent!))}</td></tr>` : ''}
      ${hasImporti ? `<tr><td style="color:#475569;">Rate versate</td><td>${escapeHtml(formattaEuroDaCentesimi(dati.rateVersateCent!))}</td></tr>` : ''}
      ${saldoLabel ? `<tr><td style="color:#475569;">Saldo conguaglio</td><td style="font-weight:700;color:#0D3B66;">${escapeHtml(saldoLabel)}</td></tr>` : ''}
    </table>
    <p style="margin:0;color:#475569;font-size:14px;">In allegato trova il documento PDF strettamente personale, consultabile in ogni momento anche nella sezione <strong>Documenti</strong> dell'app IoCondo.</p>
  `;

  const footer = costruisciNotaFooter(mittente);
  const textLines = [
    saluto,
    '',
    `L'amministratore ha pubblicato il Suo estratto conto individuale per l'esercizio ${dati.annoEsercizio} (${dati.condominioNome}).`,
    `- Unità immobiliare: ${dati.unitaLabel}`,
    `- Documento riservato: ${dati.nomeFile}`,
    hasImporti ? `- Quota consuntivo: ${formattaEuroDaCentesimi(dati.quotaConsuntivoCent!)}` : null,
    hasImporti ? `- Rate versate: ${formattaEuroDaCentesimi(dati.rateVersateCent!)}` : null,
    saldoLabel ? `- Saldo conguaglio: ${saldoLabel}` : null,
    '',
    "In allegato trova il documento PDF strettamente personale, consultabile in ogni momento anche nella sezione Documenti dell'app IoCondo.",
    '',
    footer.text,
  ].filter((l): l is string => l !== null);

  return {
    oggetto,
    htmlBody: avvolgiLayoutHtml({
      condominioNome: dati.condominioNome,
      titoloBanner: `Estratto conto personale ${dati.annoEsercizio}`,
      contenutoHtml,
      mittente,
    }),
    textBody: textLines.join('\n'),
  };
}


// ---------------------------------------------------------------------------
// Invio via SMTP Gmail nativo TLS (porta 465) — canale unico per TUTTE le email dell'app.
// Le credenziali vivono solo come secret della funzione, mai nel client né in git:
//   GMAIL_USER          -> account Gmail dedicato (es. iocondo.noreply@gmail.com)
//   GMAIL_APP_PASSWORD  -> App Password (16 caratteri) generata da Google con 2FA attiva
//   EMAIL_FROM          -> (opzionale) mittente di default, es. "IoCondo <iocondo.noreply@gmail.com>"
// ---------------------------------------------------------------------------

export interface GmailAllegatoPdf {
  filename: string;
  content: Uint8Array;
  contentType?: 'application/pdf';
}

export interface GmailMessaggio {
  to: string;
  subject: string;
  html?: string;
  text?: string;
  /** Mittente mostrato. Se assente usa EMAIL_FROM o GMAIL_USER. */
  from?: string;
  /** Reply-To opzionale (es. email reale dell'amministratore). */
  replyTo?: string | null;
  /** Eventuali allegati PDF binari reali (`Uint8Array`). */
  attachments?: GmailAllegatoPdf[];
}

interface GmailCredenziali {
  user: string;
  password: string;
  from: string;
}

const SMTP_GMAIL_HOST = 'smtp.gmail.com';
const SMTP_GMAIL_PORT = 465;
const SMTP_TIMEOUT_MS = 25_000;
const SMTP_DATA_TIMEOUT_MS = 60_000;
const smtpTextEncoder = new TextEncoder();
const smtpTextDecoder = new TextDecoder();

/** Legge le credenziali Gmail dai secret. Senza di esse l'invio non è possibile. */
export function leggiCredenzialiGmail(): GmailCredenziali {
  const user = (Deno.env.get('GMAIL_USER') ?? '').trim();
  const password = (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').trim();
  if (!user || !password) {
    console.error('GMAIL_USER o GMAIL_APP_PASSWORD mancanti');
    throw new Error('Servizio email non configurato.');
  }
  const from = (Deno.env.get('EMAIL_FROM') ?? '').trim() || user;
  return { user, password, from };
}

/**
 * Rimuove caratteri di controllo dagli header RFC 5322 per prevenire header injection.
 */
export function stripHeaderControl(value: string): string {
  return value.replace(/[\r\n\0]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function risolviFromParti(
  from: string | undefined,
  fallbackReale: string,
): { displayName: string | null; address: string } {
  const fallbackPulito = stripHeaderControl(fallbackReale);
  const matchFallback = fallbackPulito.match(/<([^>]+)>/);
  const fallbackAddr = stripHeaderControl(matchFallback ? matchFallback[1]! : fallbackPulito);
  const fallbackDisplay = matchFallback
    ? stripHeaderControl(fallbackPulito.slice(0, fallbackPulito.indexOf('<')).replace(/["<>]/g, ''))
    : '';

  const v = stripHeaderControl(from ?? '');
  if (!v) {
    return { displayName: fallbackDisplay || null, address: fallbackAddr };
  }

  if (v.includes('<') && v.includes('>')) {
    const inner = v.match(/<([^>]+)>/);
    const addr = stripHeaderControl(inner?.[1] ?? '');
    if (isEmailValida(addr)) {
      const displayPart = stripHeaderControl(v.slice(0, v.indexOf('<')).replace(/["<>]/g, ''));
      return { displayName: displayPart || null, address: addr };
    }
    return { displayName: fallbackDisplay || null, address: fallbackAddr };
  }

  if (isEmailValida(v)) {
    return { displayName: fallbackDisplay || null, address: v };
  }

  const nomePulito = stripHeaderControl(v.replace(/[<>"]/g, ''));
  return {
    displayName: nomePulito || fallbackDisplay || null,
    address: fallbackAddr,
  };
}

async function conTimeout<T>(promise: Promise<T>, ms: number, fase: string): Promise<T> {
  let timerId: number | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timerId = setTimeout(() => {
          reject(new Error(`Timeout SMTP durante ${fase}`));
        }, ms);
      }),
    ]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

async function writeAllTls(
  conn: Deno.TlsConn,
  bytes: Uint8Array,
  timeoutMs: number,
  fase: string,
): Promise<void> {
  let offset = 0;
  while (offset < bytes.length) {
    const written = await conTimeout(conn.write(bytes.subarray(offset)), timeoutMs, fase);
    if (written <= 0) {
      throw new Error(`Scrittura SMTP interrotta durante ${fase}`);
    }
    offset += written;
  }
}

function creaLettoreSmtp(conn: Deno.TlsConn) {
  let buffer = '';
  const chunk = new Uint8Array(4096);

  async function leggiRiga(fase: string): Promise<string> {
    while (true) {
      const lfIndex = buffer.indexOf('\n');
      if (lfIndex !== -1) {
        const line = buffer.slice(0, lfIndex).replace(/\r$/, '');
        buffer = buffer.slice(lfIndex + 1);
        return line;
      }

      const n = await conTimeout(conn.read(chunk), SMTP_TIMEOUT_MS, fase);
      if (n === null) {
        if (buffer.length > 0) {
          const ultima = buffer.replace(/\r$/, '');
          buffer = '';
          return ultima;
        }
        throw new Error(`Connessione SMTP chiusa inattesamente durante ${fase}`);
      }
      buffer += smtpTextDecoder.decode(chunk.subarray(0, n), { stream: true });
    }
  }

  return async function leggiRisposta(fase: string): Promise<number> {
    let codiceAtteso: number | null = null;
    while (true) {
      const riga = await leggiRiga(fase);
      const m = /^(\d{3})([- ]?)(.*)$/.exec(riga);
      if (!m) {
        throw new Error(`Risposta SMTP non valida durante ${fase}`);
      }
      const codice = Number(m[1]);
      if (codiceAtteso === null) {
        codiceAtteso = codice;
      }
      const separatore = m[2];
      if (separatore !== '-') {
        return codice;
      }
    }
  };
}

async function inviaSmtpGmailTls(params: {
  credenziali: GmailCredenziali;
  envelopeFrom: string;
  envelopeTo: string;
  rawMime: string;
}): Promise<void> {
  const conn = await conTimeout(
    Deno.connectTls({ hostname: SMTP_GMAIL_HOST, port: SMTP_GMAIL_PORT }),
    SMTP_TIMEOUT_MS,
    'CONNECT',
  );

  const leggiRisposta = creaLettoreSmtp(conn);

  async function comando(
    cmd: string,
    codiciAttesi: number[],
    fase: string,
    timeoutMs: number = SMTP_TIMEOUT_MS,
  ): Promise<void> {
    await writeAllTls(conn, smtpTextEncoder.encode(cmd), timeoutMs, fase);
    const code = await leggiRisposta(fase);
    if (!codiciAttesi.includes(code)) {
      throw new Error(`Errore SMTP durante ${fase} (codice ${code})`);
    }
  }

  try {
    const greetingCode = await leggiRisposta('GREETING');
    if (greetingCode !== 220) {
      throw new Error(`Errore SMTP durante GREETING (codice ${greetingCode})`);
    }

    await comando('EHLO iocondo.app\r\n', [250], 'EHLO');
    await comando('AUTH LOGIN\r\n', [334], 'AUTH_LOGIN');
    await comando(`${encodeBase64Utf8(params.credenziali.user)}\r\n`, [334], 'AUTH_USER');
    await comando(`${encodeBase64Utf8(params.credenziali.password)}\r\n`, [235], 'AUTH_PASS');
    await comando(`MAIL FROM:<${params.envelopeFrom}>\r\n`, [250], 'MAIL_FROM');
    await comando(`RCPT TO:<${params.envelopeTo}>\r\n`, [250, 251], 'RCPT_TO');
    await comando('DATA\r\n', [354], 'DATA');

    const payloadSmtp = `${dotStuffSmtp(params.rawMime)}\r\n.\r\n`;
    await comando(payloadSmtp, [250], 'DATA_PAYLOAD', SMTP_DATA_TIMEOUT_MS);

    try {
      await comando('QUIT\r\n', [221], 'QUIT');
    } catch {
      /* chiusura best-effort dopo 250 OK */
    }
  } finally {
    try {
      conn.close();
    } catch {
      /* chiusura best-effort */
    }
  }
}

/**
 * Invia una singola email via SMTP Gmail (TLS, porta 465). Apre e chiude la
 * connessione per invocazione. Rilancia in caso di errore così il chiamante
 * può gestire retry/stato. Nessun dato personale nei log.
 */
export async function inviaViaGmail(
  messaggio: GmailMessaggio,
  credenziali: GmailCredenziali = leggiCredenzialiGmail(),
): Promise<void> {
  const toPulito = stripHeaderControl(messaggio.to).toLowerCase();
  if (!isEmailValida(toPulito)) {
    throw new Error('Destinatario email non valido');
  }
  const subjectPulito = stripHeaderControl(messaggio.subject);
  if (!subjectPulito) {
    throw new Error('Oggetto email non valido');
  }
  const replyToPulito = messaggio.replyTo
    ? stripHeaderControl(messaggio.replyTo).toLowerCase()
    : undefined;
  if (replyToPulito && !isEmailValida(replyToPulito)) {
    throw new Error('Reply-To non valido');
  }

  const allegatiPronti = (messaggio.attachments ?? []).map((allegato) => {
    if (!isPdfBinarioValido(allegato.content)) {
      throw new Error('Allegato PDF non valido');
    }
    return {
      filename: sanitizzaNomeFileAllegato(allegato.filename),
      content: allegato.content,
      contentType: 'application/pdf' as const,
    };
  });

  const fromParti = risolviFromParti(messaggio.from, credenziali.from);
  const envelopeFromRaw = stripHeaderControl(credenziali.user);
  const envelopeFrom = isEmailValida(envelopeFromRaw) ? envelopeFromRaw : fromParti.address;

  const rawMime = costruisciMessaggioMimeRfc5322({
    fromDisplayName: fromParti.displayName,
    fromAddress: fromParti.address,
    to: toPulito,
    replyTo: replyToPulito,
    subject: subjectPulito,
    text: messaggio.text ?? "Questa email richiede un client che supporti l'HTML.",
    html: messaggio.html,
    attachments: allegatiPronti,
  });

  await inviaSmtpGmailTls({
    credenziali,
    envelopeFrom,
    envelopeTo: toPulito,
    rawMime,
  });
}
