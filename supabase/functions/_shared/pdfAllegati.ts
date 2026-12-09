// Generatore puro TypeScript (zero dipendenze esterne) di PDF (%PDF-1.4) A4 per allegati email
// delle Edge Functions Deno (Bollettino Emesso e Convocazione Assemblea).

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_LEFT = 36;
const MARGIN_RIGHT = 36;
const MARGIN_TOP = 36;
const MARGIN_BOTTOM = 44;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;

const WINANSI_MAP: Record<string, number> = {
  '€': 0x80,
  '‚': 0x82,
  '„': 0x84,
  '…': 0x85,
  '†': 0x86,
  '‡': 0x87,
  '‰': 0x89,
  '‹': 0x8b,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '•': 0x95,
  '–': 0x96,
  '—': 0x97,
  '™': 0x99,
  '›': 0x9b,
  '\u00A0': 0x20,
  '°': 0xb0,
  '±': 0xb1,
  '²': 0xb2,
  '³': 0xb3,
  '·': 0xb7,
  '¹': 0xb9,
  'º': 0xba,
  'À': 0xc0,
  'Á': 0xc1,
  'Â': 0xc2,
  'Ã': 0xc3,
  'Ä': 0xc4,
  'È': 0xc8,
  'É': 0xc9,
  'Ê': 0xca,
  'Ë': 0xcb,
  'Ì': 0xcc,
  'Í': 0xcd,
  'Î': 0xce,
  'Ï': 0xcf,
  'Ò': 0xd2,
  'Ó': 0xd3,
  'Ô': 0xd4,
  'Õ': 0xd5,
  'Ö': 0xd6,
  '×': 0xd7,
  'Ù': 0xd9,
  'Ú': 0xda,
  'Û': 0xdb,
  'Ü': 0xdc,
  'à': 0xe0,
  'á': 0xe1,
  'â': 0xe2,
  'ã': 0xe3,
  'ä': 0xe4,
  'è': 0xe8,
  'é': 0xe9,
  'ê': 0xea,
  'ë': 0xeb,
  'ì': 0xec,
  'í': 0xed,
  'î': 0xee,
  'ï': 0xef,
  'ò': 0xf2,
  'ó': 0xf3,
  'ô': 0xf4,
  'õ': 0xf5,
  'ö': 0xf6,
  '÷': 0xf7,
  'ù': 0xf9,
  'ú': 0xfa,
  'û': 0xfb,
  'ü': 0xfc,
};

function encodeWinAnsi(testo: string): Uint8Array {
  const bytes: number[] = [];
  const pulito = testo.replace(/\r?\n/g, ' ');
  for (let i = 0; i < pulito.length; i++) {
    const ch = pulito[i]!;
    const code = ch.charCodeAt(0);
    let byteVal: number;
    if (code >= 0x20 && code <= 0x7e) {
      byteVal = code;
    } else if (WINANSI_MAP[ch] !== undefined) {
      byteVal = WINANSI_MAP[ch]!;
    } else if (code >= 0xa1 && code <= 0xff) {
      byteVal = code;
    } else {
      const norm = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
      const c0 = norm.charCodeAt(0);
      byteVal = norm.length > 0 && c0 >= 0x20 && c0 <= 0x7e ? c0 : 0x3f;
    }
    if (byteVal === 0x28 || byteVal === 0x29 || byteVal === 0x5c) {
      bytes.push(0x5c);
    }
    bytes.push(byteVal);
  }
  return new Uint8Array(bytes);
}

function encodeAscii(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0x7f;
  }
  return out;
}

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  let len = 0;
  for (const c of chunks) len += c.length;
  const out = new Uint8Array(len);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function hexToRgbPdf(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function fmtNum(n: number): string {
  return n.toFixed(2);
}

function stimaLarghezzaTesto(testo: string, fontSize: number, bold: boolean): number {
  let acc = 0;
  for (let i = 0; i < testo.length; i++) {
    const c = testo[i]!;
    if (' ilItjf.,:;\'!|'.includes(c)) acc += 0.30;
    else if ('mwMW@%&'.includes(c)) acc += 0.80;
    else if (c >= 'A' && c <= 'Z') acc += 0.66;
    else if (c >= '0' && c <= '9') acc += 0.56;
    else acc += 0.53;
  }
  return acc * fontSize * (bold ? 1.05 : 1.0);
}

function spezzaParole(testo: string, maxWidth: number, fontSize: number, bold: boolean): string[] {
  const paragrafi = testo.split(/\r?\n/);
  const righeOut: string[] = [];

  for (const par of paragrafi) {
    const trimmed = par.trim();
    if (!trimmed) {
      righeOut.push('');
      continue;
    }
    const parole = trimmed.split(/\s+/);
    let corrente = '';
    for (const parola of parole) {
      const candidato = corrente ? `${corrente} ${parola}` : parola;
      if (stimaLarghezzaTesto(candidato, fontSize, bold) <= maxWidth) {
        corrente = candidato;
      } else {
        if (corrente) {
          righeOut.push(corrente);
          corrente = '';
        }
        if (stimaLarghezzaTesto(parola, fontSize, bold) <= maxWidth) {
          corrente = parola;
        } else {
          let pezzo = '';
          for (const ch of parola) {
            if (stimaLarghezzaTesto(pezzo + ch, fontSize, bold) <= maxWidth) {
              pezzo += ch;
            } else {
              if (pezzo) righeOut.push(pezzo);
              pezzo = ch;
            }
          }
          corrente = pezzo;
        }
      }
    }
    if (corrente) righeOut.push(corrente);
  }
  return righeOut;
}

interface IntestazioneFoglioPdf {
  condominio: string;
  sottotitolo: string;
  titoloFoglio: string;
}

class PdfA4Builder {
  private pagine: { chunks: Uint8Array[] }[] = [];
  private paginaCorrente: { chunks: Uint8Array[] } | null = null;
  private y = PAGE_HEIGHT - MARGIN_TOP;
  private ultimaIntestazione: IntestazioneFoglioPdf | null = null;

  private pushAscii(cmd: string): void {
    if (!this.paginaCorrente) this.iniziaPaginaVuota();
    this.paginaCorrente!.chunks.push(encodeAscii(cmd));
  }

  private pushTesto(
    x: number,
    yBaseline: number,
    testo: string,
    fontSize: number,
    bold: boolean,
    coloreHex: string,
  ): void {
    const [r, g, b] = hexToRgbPdf(coloreHex);
    const fontRef = bold ? '/F2' : '/F1';
    this.pushAscii(
      `BT ${fontRef} ${fmtNum(fontSize)} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg 1 0 0 1 ${fmtNum(x)} ${fmtNum(yBaseline)} Tm (`,
    );
    this.paginaCorrente!.chunks.push(encodeWinAnsi(testo));
    this.pushAscii(') Tj ET\n');
  }

  private drawRect(
    x: number,
    yBottom: number,
    w: number,
    h: number,
    fillHex: string | null,
    strokeHex: string | null,
    lineWidth = 0.6,
  ): void {
    if (fillHex && strokeHex) {
      const [fr, fg, fb] = hexToRgbPdf(fillHex);
      const [sr, sg, sb] = hexToRgbPdf(strokeHex);
      this.pushAscii(
        `q ${fmtNum(lineWidth)} w ${fr.toFixed(3)} ${fg.toFixed(3)} ${fb.toFixed(3)} rg ${sr.toFixed(3)} ${sg.toFixed(3)} ${sb.toFixed(3)} RG ${fmtNum(x)} ${fmtNum(yBottom)} ${fmtNum(w)} ${fmtNum(h)} re B Q\n`,
      );
    } else if (fillHex) {
      const [fr, fg, fb] = hexToRgbPdf(fillHex);
      this.pushAscii(
        `q ${fr.toFixed(3)} ${fg.toFixed(3)} ${fb.toFixed(3)} rg ${fmtNum(x)} ${fmtNum(yBottom)} ${fmtNum(w)} ${fmtNum(h)} re f Q\n`,
      );
    } else if (strokeHex) {
      const [sr, sg, sb] = hexToRgbPdf(strokeHex);
      this.pushAscii(
        `q ${fmtNum(lineWidth)} w ${sr.toFixed(3)} ${sg.toFixed(3)} ${sb.toFixed(3)} RG ${fmtNum(x)} ${fmtNum(yBottom)} ${fmtNum(w)} ${fmtNum(h)} re S Q\n`,
      );
    }
  }

  private iniziaPaginaVuota(): void {
    const p = { chunks: [] as Uint8Array[] };
    this.pagine.push(p);
    this.paginaCorrente = p;
    this.y = PAGE_HEIGHT - MARGIN_TOP;
  }

  private assicuraSpazio(altezzaNecessaria: number): boolean {
    if (!this.paginaCorrente) {
      this.iniziaPaginaVuota();
      return true;
    }
    if (this.y - altezzaNecessaria >= MARGIN_BOTTOM) return false;
    if (this.ultimaIntestazione) {
      this.nuovoFoglio({
        ...this.ultimaIntestazione,
        titoloFoglio: `${this.ultimaIntestazione.titoloFoglio} (segue)`,
      });
    } else {
      this.iniziaPaginaVuota();
    }
    return true;
  }

  nuovoFoglio(intestazione: IntestazioneFoglioPdf): this {
    this.ultimaIntestazione = intestazione;
    this.iniziaPaginaVuota();
    const bannerH = 52;
    const bannerY = this.y - bannerH;
    this.drawRect(MARGIN_LEFT, bannerY, CONTENT_WIDTH, bannerH, '#0D3B66', null);
    this.pushTesto(MARGIN_LEFT + 12, this.y - 16, intestazione.condominio.toUpperCase(), 8.5, true, '#CCFBF1');
    this.pushTesto(MARGIN_LEFT + 12, this.y - 32, intestazione.titoloFoglio, 13, true, '#FFFFFF');
    this.pushTesto(MARGIN_LEFT + 12, this.y - 45, intestazione.sottotitolo, 8.5, false, '#E0F2FE');
    this.y = bannerY - 14;
    return this;
  }

  aggiungiSezione(titolo: string): this {
    this.assicuraSpazio(26);
    const barH = 14;
    this.drawRect(MARGIN_LEFT, this.y - barH + 2, 3, barH, '#0A79AB', null);
    this.pushTesto(MARGIN_LEFT + 9, this.y - 9, titolo, 10.5, true, '#0D3B66');
    this.y -= 20;
    return this;
  }

  aggiungiSpazio(pt = 8): this {
    this.y -= pt;
    return this;
  }

  aggiungiKpiRiga(
    items: readonly { label: string; valore: string; tono?: 'navy' | 'ok' | 'err' | 'warn' }[],
  ): this {
    if (items.length === 0) return this;
    const gap = 8;
    const boxH = 38;
    this.assicuraSpazio(boxH + 8);
    const boxW = (CONTENT_WIDTH - gap * (items.length - 1)) / items.length;
    items.forEach((item, idx) => {
      const x = MARGIN_LEFT + idx * (boxW + gap);
      const yBot = this.y - boxH;
      const fill =
        item.tono === 'ok'
          ? '#F0FDF4'
          : item.tono === 'err'
            ? '#FEF2F2'
            : item.tono === 'warn'
              ? '#FFFBEB'
              : '#F8FAFC';
      const stroke =
        item.tono === 'ok'
          ? '#86EFAC'
          : item.tono === 'err'
            ? '#FCA5A5'
            : item.tono === 'warn'
              ? '#FCD34D'
              : '#CBD5E1';
      const valCol =
        item.tono === 'ok'
          ? '#15803D'
          : item.tono === 'err'
            ? '#B91C1C'
            : item.tono === 'warn'
              ? '#B45309'
              : '#0D3B66';
      this.drawRect(x, yBot, boxW, boxH, fill, stroke, 0.7);
      const lblLines = spezzaParole(item.label.toUpperCase(), boxW - 12, 7, true);
      this.pushTesto(x + 7, this.y - 12, lblLines[0] ?? '', 7, true, '#64748B');
      const valLines = spezzaParole(item.valore, boxW - 12, 11, true);
      this.pushTesto(x + 7, this.y - 28, valLines[0] ?? '', 11, true, valCol);
    });
    this.y -= boxH + 10;
    return this;
  }

  aggiungiParagrafo(
    testo: string,
    opzioni: { bold?: boolean; muted?: boolean; fontSize?: number } = {},
  ): this {
    const fontSize = opzioni.fontSize ?? 9;
    const bold = opzioni.bold ?? false;
    const color = opzioni.muted ? '#475569' : '#0F172A';
    const lineH = fontSize + 3.5;
    const lines = spezzaParole(testo, CONTENT_WIDTH, fontSize, bold);
    for (const line of lines) {
      this.assicuraSpazio(lineH + 2);
      if (line.length > 0) {
        this.pushTesto(MARGIN_LEFT, this.y - fontSize, line, fontSize, bold, color);
      }
      this.y -= lineH;
    }
    this.y -= 4;
    return this;
  }

  aggiungiRiquadroInfo(
    titolo: string,
    righe: readonly { label: string; valore: string }[],
    tono: 'info' | 'ok' | 'warn' = 'info',
  ): this {
    const rowH = 14;
    const boxH = 22 + Math.max(1, righe.length) * rowH + 6;
    this.assicuraSpazio(boxH + 6);
    const yBot = this.y - boxH;
    const fill = tono === 'ok' ? '#F0FDF4' : tono === 'warn' ? '#FFFBEB' : '#F8FAFC';
    const stroke = tono === 'ok' ? '#86EFAC' : tono === 'warn' ? '#FCD34D' : '#CBD5E1';
    this.drawRect(MARGIN_LEFT, yBot, CONTENT_WIDTH, boxH, fill, stroke, 0.7);
    this.pushTesto(MARGIN_LEFT + 10, this.y - 14, titolo, 9, true, '#0D3B66');
    let curY = this.y - 28;
    for (const r of righe) {
      this.pushTesto(MARGIN_LEFT + 10, curY, r.label, 8.5, true, '#475569');
      const valLines = spezzaParole(r.valore, CONTENT_WIDTH - 175, 8.5, false);
      this.pushTesto(MARGIN_LEFT + 165, curY, valLines[0] ?? '', 8.5, false, '#0F172A');
      curY -= rowH;
    }
    this.y = yBot - 10;
    return this;
  }

  aggiungiTabella(config: {
    colonne: readonly { header: string; width: number; align?: 'left' | 'right' }[];
    righe: readonly { celle: string[]; bold?: boolean; sfondo?: 'header' | 'totale' | 'zebra' | 'none' }[];
    messaggioVuoto?: string;
    fontSize?: number;
  }): this {
    const fontSize = config.fontSize ?? 8;
    const lineH = fontSize + 2.5;
    const padX = 5;
    const padY = 4;
    if (config.righe.length === 0) {
      this.aggiungiParagrafo(config.messaggioVuoto ?? 'Nessun dato disponibile.', {
        muted: true,
        fontSize: 8.5,
      });
      return this;
    }

    const totalColWidth = config.colonne.reduce((s, c) => s + c.width, 0);
    const scale = totalColWidth > 0 ? CONTENT_WIDTH / totalColWidth : 1;
    const widths = config.colonne.map((c) => c.width * scale);

    const disegnaHeader = () => {
      const headerWrapped = config.colonne.map((col, idx) =>
        spezzaParole(col.header, Math.max(20, widths[idx]! - padX * 2), fontSize, true),
      );
      const maxLines = Math.max(1, ...headerWrapped.map((l) => l.length));
      const rowH = maxLines * lineH + padY * 2;
      this.assicuraSpazio(rowH + 16);
      const yBot = this.y - rowH;
      let curX = MARGIN_LEFT;
      config.colonne.forEach((col, idx) => {
        const w = widths[idx]!;
        this.drawRect(curX, yBot, w, rowH, '#F1F5F9', '#CBD5E1', 0.5);
        headerWrapped[idx]!.forEach((ln, li) => {
          const textW = stimaLarghezzaTesto(ln, fontSize, true);
          const tx =
            col.align === 'right'
              ? Math.max(curX + padX, curX + w - padX - textW)
              : curX + padX;
          this.pushTesto(tx, this.y - padY - fontSize - li * lineH + 1, ln, fontSize, true, '#0D3B66');
        });
        curX += w;
      });
      this.y = yBot;
    };

    disegnaHeader();

    config.righe.forEach((riga, rIdx) => {
      const bold = Boolean(riga.bold || riga.sfondo === 'totale');
      const wrappedCelle = config.colonne.map((_col, cIdx) =>
        spezzaParole(riga.celle[cIdx] ?? '', Math.max(18, widths[cIdx]! - padX * 2), fontSize, bold),
      );
      const maxLines = Math.max(1, ...wrappedCelle.map((l) => l.length));
      const rowH = maxLines * lineH + padY * 2;
      if (this.y - rowH < MARGIN_BOTTOM) {
        this.assicuraSpazio(rowH + 24);
        disegnaHeader();
      }
      const yBot = this.y - rowH;
      const fill =
        riga.sfondo === 'totale'
          ? '#DCE7F3'
          : riga.sfondo === 'header'
            ? '#F1F5F9'
            : riga.sfondo === 'zebra' || (riga.sfondo !== 'none' && rIdx % 2 === 1)
              ? '#F8FAFC'
              : '#FFFFFF';
      let curX = MARGIN_LEFT;
      config.colonne.forEach((col, cIdx) => {
        const w = widths[cIdx]!;
        this.drawRect(curX, yBot, w, rowH, fill, '#E5E7EB', 0.45);
        wrappedCelle[cIdx]!.forEach((ln, li) => {
          if (!ln) return;
          const textW = stimaLarghezzaTesto(ln, fontSize, bold);
          const tx =
            col.align === 'right'
              ? Math.max(curX + padX, curX + w - padX - textW)
              : curX + padX;
          const color = riga.sfondo === 'totale' ? '#0D3B66' : '#0F172A';
          this.pushTesto(tx, this.y - padY - fontSize - li * lineH + 1, ln, fontSize, bold, color);
        });
        curX += w;
      });
      this.y = yBot;
    });

    this.y -= 10;
    return this;
  }

  build(): Uint8Array {
    if (this.pagine.length === 0) this.iniziaPaginaVuota();
    const totalPages = this.pagine.length;
    this.pagine.forEach((pagina, idx) => {
      const footerLine = encodeAscii(
        `q 0.5 w 0.898 0.906 0.922 RG ${fmtNum(MARGIN_LEFT)} 30 m ${fmtNum(PAGE_WIDTH - MARGIN_RIGHT)} 30 l S Q\n`,
      );
      const footerPrefix = encodeAscii(
        `BT /F1 7.50 Tf 0.392 0.455 0.545 rg 1 0 0 1 ${fmtNum(MARGIN_LEFT)} 19 Tm (`,
      );
      const footerBytes = encodeWinAnsi(`Foglio ${idx + 1} di ${totalPages}  -  Documento generato da IoCondo`);
      const footerSuffix = encodeAscii(') Tj ET\n');
      pagina.chunks.push(footerLine, footerPrefix, footerBytes, footerSuffix);
    });

    const objContents: Uint8Array[] = [];
    const pageObjNums: number[] = [];
    for (let i = 0; i < totalPages; i++) {
      const pageObjNum = 5 + i * 2;
      const contentObjNum = 6 + i * 2;
      pageObjNums.push(pageObjNum);
      const streamBytes = concatBytes(this.pagine[i]!.chunks);
      const pageDict = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmtNum(PAGE_WIDTH)} ${fmtNum(PAGE_HEIGHT)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>`;
      objContents[pageObjNum] = encodeAscii(`${pageObjNum} 0 obj\n${pageDict}\nendobj\n`);
      const streamHeader = encodeAscii(
        `${contentObjNum} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`,
      );
      const streamFooter = encodeAscii('\nendstream\nendobj\n');
      objContents[contentObjNum] = concatBytes([streamHeader, streamBytes, streamFooter]);
    }

    objContents[1] = encodeAscii('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    objContents[2] = encodeAscii(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${totalPages} >>\nendobj\n`,
    );
    objContents[3] = encodeAscii(
      '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    );
    objContents[4] = encodeAscii(
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    );

    const header = new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a,
      0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a,
    ]);
    const parti: Uint8Array[] = [header];
    const offsets: number[] = [0];
    let currentOffset = header.length;
    const totalObjs = 4 + totalPages * 2;
    for (let id = 1; id <= totalObjs; id++) {
      offsets[id] = currentOffset;
      const chunk = objContents[id]!;
      parti.push(chunk);
      currentOffset += chunk.length;
    }
    const startXref = currentOffset;
    const xrefLines: string[] = [`xref\n0 ${totalObjs + 1}\n`, '0000000000 65535 f \n'];
    for (let id = 1; id <= totalObjs; id++) {
      xrefLines.push(`${String(offsets[id]!).padStart(10, '0')} 00000 n \n`);
    }
    const trailer = `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;
    parti.push(encodeAscii(xrefLines.join('') + trailer));
    return concatBytes(parti);
  }
}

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

export function isPdfBinarioValido(bytes: Uint8Array | null | undefined): boolean {
  if (!bytes || bytes.length < 32) return false;
  if (
    bytes[0] !== 0x25 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x44 ||
    bytes[3] !== 0x46 ||
    bytes[4] !== 0x2d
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

export function sanitizzaNomeFileAllegato(
  nomeFile: string | null | undefined,
  fallback = 'documento.pdf',
): string {
  const base = (nomeFile ?? '').split(/[\\/]/).pop()?.trim() ?? '';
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

  const doc = new PdfA4Builder();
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

export function generaPdfConvocazioneAssemblea(dati: DatiPdfConvocazioneEmail): Uint8Array {
  const tipoLabel = dati.tipo === 'STRAORDINARIA' ? 'Straordinaria' : 'Ordinaria';
  const titoloVisibile = dati.titolo?.trim() || `Assemblea ${tipoLabel}`;
  const prima = formattaDataOraIt(dati.dataPrimaConvocazione || dati.dataPrincipale);
  const seconda = dati.dataSecondaConvocazione
    ? formattaDataOraIt(dati.dataSecondaConvocazione)
    : null;

  const doc = new PdfA4Builder();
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
