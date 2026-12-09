import { PdfDocumentoA4Builder } from '../contabilita/pdfBinarioBuilder.ts';

export interface RigaBollettinoPdfEmail {
  descrizione: string;
  unitaLabel?: string | null;
  importoCentesimi: number;
}

export interface DatiPdfBollettinoEmail {
  condominioNome: string;
  condominioIndirizzo?: string | null;
  condominioCodiceFiscale?: string | null;
  numeroProgressivo: number;
  anno: number;
  dataEmissione?: string | null;
  dataScadenza: string;
  totaleCentesimi: number;
  importoPagatoCentesimi?: number;
  destinatarioNome?: string | null;
  unitaLabel?: string | null;
  causale?: string | null;
  ibanAccredito?: string | null;
  amministratoreNome?: string | null;
  righe: readonly RigaBollettinoPdfEmail[];
}

export interface DatiPdfConvocazioneEmail {
  condominioNome: string;
  condominioIndirizzo?: string | null;
  destinatarioNome?: string | null;
  titolo?: string | null;
  tipo: string;
  dataPrimaConvocazione?: string | null;
  dataSecondaConvocazione?: string | null;
  dataPrincipale: string;
  luogo?: string | null;
  amministratoreNome?: string | null;
  puntiOdg: readonly {
    ordine: number;
    titolo: string;
    descrizione?: string | null;
  }[];
}

function formattaEuroDaCentesimi(centesimi: number): string {
  const segno = centesimi < 0 ? '-' : '';
  const euro = (Math.abs(centesimi) / 100).toFixed(2).replace('.', ',');
  return `${segno}€ ${euro}`;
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

/**
 * Verifica che i byte forniti rappresentino un vero file PDF binario (`%PDF-...` con chiusura `%%EOF`)
 * e non un payload HTML o corrotto.
 */
export function isPdfBinarioValido(bytes: Uint8Array | null | undefined): boolean {
  if (!bytes || bytes.length < 32) return false;
  if (
    bytes[0] !== 0x25 || // %
    bytes[1] !== 0x50 || // P
    bytes[2] !== 0x44 || // D
    bytes[3] !== 0x46 || // F
    bytes[4] !== 0x2d // -
  ) {
    return false;
  }
  const tailStart = Math.max(0, bytes.length - 128);
  let tail = '';
  for (let i = tailStart; i < bytes.length; i++) {
    tail += String.fromCharCode(bytes[i]!);
  }
  return tail.includes('%%EOF');
}

/**
 * Normalizza il nome file di un allegato PDF affinché sia sicuro negli header MIME
 * (`Content-Disposition: attachment; filename=...` non quotato in denomailer).
 */
export function sanitizzaNomeFileAllegato(
  nomeFile: string | null | undefined,
  fallback = 'documento.pdf',
): string {
  const base = (nomeFile ?? '')
    .split(/[\\/]/)
    .pop()
    ?.trim() ?? '';
  const senzaEstensione = base.replace(/\.pdf$/i, '');
  const pulito = senzaEstensione
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '')
    .slice(0, 96);

  if (!pulito) {
    const fb = fallback.replace(/\.pdf$/i, '').replace(/[^A-Za-z0-9._-]+/g, '-') || 'documento';
    return `${fb}.pdf`;
  }
  return `${pulito}.pdf`;
}

export function nomeFilePdfBollettino(anno: number, numeroProgressivo: number): string {
  const numPad = String(Math.max(0, Math.floor(numeroProgressivo))).padStart(4, '0');
  return sanitizzaNomeFileAllegato(`bollettino-${anno}-${numPad}.pdf`, 'bollettino.pdf');
}

export function nomeFilePdfConvocazione(dataIso: string | null | undefined, tipo: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec((dataIso ?? '').trim());
  const dataPart = match ? match[1] : 'seduta';
  const tipoPart = tipo === 'STRAORDINARIA' ? 'straordinaria' : 'ordinaria';
  return sanitizzaNomeFileAllegato(
    `convocazione-assemblea-${tipoPart}-${dataPart}.pdf`,
    'convocazione-assemblea.pdf',
  );
}

/**
 * Estrae eventuale data/ora di seconda convocazione codificata nel campo `luogo`
 * (`2ª conv.: YYYY-MM-DD ore HH:MM`), separando titolo e luogo fisico puliti.
 */
export function pulisciDatiAssemblea(input: {
  titolo?: string | null;
  luogo?: string | null;
}): { titoloRisolto: string | null; luogoPulito: string | null; secondaConvIso: string | null } {
  const rawLuogo = (input.luogo ?? '').trim();
  const matchTitolo = /^Titolo:\s*(.+?)\s*\|\s*(.*)$/.exec(rawLuogo);
  const titoloRisolto = input.titolo?.trim() || matchTitolo?.[1]?.trim() || null;
  const luogoSenzaTitolo = matchTitolo ? matchTitolo[2]?.trim() || '' : rawLuogo;
  const matchSec = /\s*\|\s*2ª\s*conv\.:\s*(\d{4}-\d{2}-\d{2})\s+ore\s+(\d{2}:\d{2})/.exec(
    luogoSenzaTitolo,
  );
  const matchSecPlain = /2ª\s*conv\.:\s*(\d{4}-\d{2}-\d{2})\s+ore\s+(\d{2}:\d{2})/.exec(
    luogoSenzaTitolo,
  );
  const secMatch = matchSec ?? matchSecPlain;
  let secondaConvIso: string | null = null;
  if (secMatch?.[1] && secMatch?.[2]) {
    const parsed = new Date(`${secMatch[1]}T${secMatch[2]}`);
    if (!Number.isNaN(parsed.getTime())) {
      secondaConvIso = parsed.toISOString();
    }
  }
  const luogoPulito =
    luogoSenzaTitolo
      .replace(/\s*\|\s*2ª\s*conv\.:\s*\d{4}-\d{2}-\d{2}\s+ore\s+\d{2}:\d{2}/g, '')
      .replace(/2ª\s*conv\.:\s*\d{4}-\d{2}-\d{2}\s+ore\s+\d{2}:\d{2}/g, '')
      .trim() || null;

  return { titoloRisolto, luogoPulito, secondaConvIso };
}

/**
 * Genera il PDF A4 ufficiale del bollettino condominiale emesso da allegare all'email.
 */
export function generaPdfBollettinoEmesso(dati: DatiPdfBollettinoEmail): Uint8Array {
  const num = `n. ${dati.numeroProgressivo}/${dati.anno}`;
  const residuo = Math.max(0, dati.totaleCentesimi - (dati.importoPagatoCentesimi ?? 0));
  const importoTotale = formattaEuroDaCentesimi(dati.totaleCentesimi);
  const importoResiduo = formattaEuroDaCentesimi(residuo);
  const scadenza = formattaDataBreveIt(dati.dataScadenza);
  const emissione = formattaDataBreveIt(dati.dataEmissione);
  const sottotitoloParts = [
    dati.condominioIndirizzo?.trim() || null,
    dati.condominioCodiceFiscale?.trim() ? `C.F. ${dati.condominioCodiceFiscale.trim()}` : null,
  ].filter((x): x is string => Boolean(x));

  const doc = new PdfDocumentoA4Builder();
  doc.nuovoFoglio({
    condominio: dati.condominioNome,
    titoloFoglio: `Bollettino Condominiale ${num}`,
    sottotitolo:
      sottotitoloParts.length > 0
        ? sottotitoloParts.join('  ·  ')
        : 'Avviso di pagamento quote condominiali',
  });

  doc.aggiungiKpiRiga([
    { label: 'Importo bollettino', valore: importoTotale, tono: 'navy' },
    { label: 'Scadenza pagamento', valore: scadenza, tono: 'warn' },
    {
      label: 'Residuo da versare',
      valore: importoResiduo,
      tono: residuo === 0 ? 'ok' : 'navy',
    },
  ]);

  doc.aggiungiRiquadroInfo('Estremi intestatario e documento', [
    { label: 'Intestatario', valore: dati.destinatarioNome?.trim() || 'Condòmino' },
    { label: 'Unità immobiliare', valore: dati.unitaLabel?.trim() || 'Quota condominiale' },
    { label: 'Numero bollettino', valore: num },
    { label: 'Data emissione', valore: emissione },
    { label: 'Data scadenza', valore: scadenza },
  ]);

  doc.aggiungiSezione('Dettaglio addebiti inclusi nel bollettino');
  doc.aggiungiTabella({
    colonne: [
      { header: 'Descrizione voce / rata', width: 280 },
      { header: 'Unità', width: 130 },
      { header: 'Importo', width: 110, align: 'right' },
    ],
    righe: [
      ...dati.righe.map((r) => ({
        celle: [
          r.descrizione || 'Quota condominiale',
          r.unitaLabel?.trim() || dati.unitaLabel?.trim() || '-',
          formattaEuroDaCentesimi(r.importoCentesimi),
        ],
      })),
      {
        celle: ['TOTALE BOLLETTINO', '', importoTotale],
        bold: true,
        sfondo: 'totale' as const,
      },
    ],
    messaggioVuoto: 'Nessuna riga di dettaglio associata al bollettino.',
    fontSize: 8.5,
  });

  doc.aggiungiSezione('Coordinate e istruzioni per il versamento');
  doc.aggiungiRiquadroInfo(
    'Modalità di pagamento (bonifico bancario)',
    [
      { label: 'Beneficiario', valore: dati.condominioNome },
      {
        label: 'IBAN di accredito',
        valore: dati.ibanAccredito?.trim() || 'Vedere coordinate comunicate dall’amministrazione',
      },
      {
        label: 'Causale obbligatoria',
        valore: dati.causale?.trim() || `Bollettino ${num} - ${dati.condominioNome}`,
      },
      { label: 'Importo da bonificare', valore: importoResiduo },
    ],
    'ok',
  );

  if (dati.amministratoreNome?.trim()) {
    doc.aggiungiParagrafo(`Amministrazione: ${dati.amministratoreNome.trim()}`, {
      muted: true,
      fontSize: 8.5,
    });
  }

  return doc.build();
}

/**
 * Genera il PDF A4 ufficiale dell'avviso di convocazione assemblea (con ODG e modulo delega).
 */
export function generaPdfConvocazioneAssemblea(dati: DatiPdfConvocazioneEmail): Uint8Array {
  const tipoLabel = dati.tipo === 'STRAORDINARIA' ? 'Straordinaria' : 'Ordinaria';
  const titoloVisibile = dati.titolo?.trim() || `Assemblea ${tipoLabel}`;
  const prima = formattaDataOraIt(dati.dataPrimaConvocazione || dati.dataPrincipale);
  const seconda = dati.dataSecondaConvocazione
    ? formattaDataOraIt(dati.dataSecondaConvocazione)
    : null;

  const doc = new PdfDocumentoA4Builder();
  doc.nuovoFoglio({
    condominio: dati.condominioNome,
    titoloFoglio: `Avviso di Convocazione — ${titoloVisibile}`,
    sottotitolo:
      dati.condominioIndirizzo?.trim() || `Assemblea condominiale ${tipoLabel.toLowerCase()}`,
  });

  const destinatario = dati.destinatarioNome?.trim() || 'Gentile Condòmino';
  doc.aggiungiParagrafo(
    `Spett.le ${destinatario}, con la presente la S.V. è invitata a partecipare all’assemblea ${tipoLabel.toLowerCase()} del condominio ${dati.condominioNome}, convocata esclusivamente in presenza fisica secondo il calendario seguente:`,
    { fontSize: 9.5 },
  );

  const righeConv: Array<{ label: string; valore: string }> = [
    { label: 'Oggetto seduta', valore: titoloVisibile },
    { label: 'Tipologia', valore: `Assemblea ${tipoLabel}` },
    { label: '1ª Convocazione', valore: prima },
  ];
  if (seconda) {
    righeConv.push({ label: '2ª Convocazione', valore: seconda });
  }
  righeConv.push({
    label: 'Luogo della riunione',
    valore: dati.luogo?.trim() || 'Presso la sede indicata dall’amministratore',
  });

  doc.aggiungiRiquadroInfo('Dati di convocazione e sede', righeConv);

  doc.aggiungiSezione('Ordine del giorno');
  if (dati.puntiOdg.length === 0) {
    doc.aggiungiParagrafo('Ordine del giorno consultabile nella sezione Assemblee di IoCondo.', {
      muted: true,
    });
  } else {
    dati.puntiOdg.forEach((punto, idx) => {
      const numero = punto.ordine ?? idx + 1;
      doc.aggiungiParagrafo(`${numero}. ${punto.titolo}`, { bold: true, fontSize: 9.5 });
      if (punto.descrizione?.trim()) {
        doc.aggiungiParagrafo(`   ${punto.descrizione.trim()}`, { muted: true, fontSize: 8.5 });
      }
    });
  }

  doc.aggiungiSpazio(6);
  doc.aggiungiSezione('Modulo di delega (art. 67 disp. att. c.c.)');
  doc.aggiungiRiquadroInfo(
    'Da compilare e consegnare in caso di impedimento a partecipare',
    [
      { label: 'Il/La sottoscritto/a', valore: '________________________________________________' },
      { label: 'Unità immobiliare / Int.', valore: '________________________________________________' },
      { label: 'Delega il/la Sig./Sig.ra', valore: '________________________________________________' },
      { label: 'Seduta del / Firma', valore: 'Data: ____/____/______   Firma: ____________________' },
    ],
  );

  if (dati.amministratoreNome?.trim()) {
    doc.aggiungiParagrafo(`L’Amministratore: ${dati.amministratoreNome.trim()}`, {
      muted: true,
      fontSize: 8.5,
    });
  }

  return doc.build();
}
