/**
 * Logica pura per la generazione dei documenti PDF multi-pagina della contabilità condominiale:
 * 1. Fascicolo di Rendiconto Condominiale Generale (6 fogli A4 ex art. 1130-bis c.c.);
 * 2. Estratto Conto Individuale del Singolo Condòmino (3 fogli A4 strettamente personali).
 *
 * Principi:
 * - Nessuna dipendenza da React, Expo o Supabase.
 * - Tutti gli importi in centesimi interi (`Centesimi`).
 * - Difesa in profondità per il PDF individuale: `filtraEstrattoContoPerUnita` scarta qualsiasi
 *   voce appartenente a un'altra unità prima della generazione HTML o binaria.
 */

import { centsToEuro, normalizzaCentesimi, type Centesimi } from './contabilitaLogic.ts';
import {
  precompilaNotaSintetica,
  validaCompletezzaRendiconto,
  type RiepilogoFinanziario,
} from './rendicontoLogic.ts';
import { PdfDocumentoA4Builder } from './pdfBinarioBuilder.ts';

// ============================================================================
// TIPI DI DOMINIO PER I PDF CONTABILI
// ============================================================================

export interface CondominioPdfInfo {
  id: string;
  nome: string;
  codiceFiscale?: string | null;
  indirizzo?: string | null;
  citta?: string | null;
  cap?: string | null;
  provincia?: string | null;
  iban?: string | null;
  amministratoreNome?: string | null;
  amministratoreEmail?: string | null;
}

export interface EsercizioPdfInfo {
  id: string;
  anno: number;
  dataInizio: string;
  dataFine: string;
  stato: string;
  statoModello?: string | null;
  statoRendiconto?: string | null;
  notaSintetica?: string | null;
  registroCompleto: boolean;
  deliberaApprovazione?: string | null;
  dataApprovazione?: string | null;
}

export interface FondoPdfVoce {
  id: string;
  nome: string;
  tipo: string;
  stato: string;
  saldoAttualeCent: Centesimi;
  obiettivoCent: Centesimi;
  deliberaCostituzione?: string | null;
}

export interface MovimentoSpesaPdfVoce {
  id: string;
  numeroProgressivo: number | null;
  data: string;
  descrizione: string;
  fornitoreNome?: string | null;
  tabellaNome?: string | null;
  tagSpesa: 'ORDINARIA' | 'STRAORDINARIA';
  importoCent: Centesimi;
  numeroFattura?: string | null;
}

export interface CategoriaSpesaPdfGruppo {
  codice: string;
  categoriaNome: string;
  tabellaNome?: string | null;
  importoPreventivoCent: Centesimi;
  importoConsuntivoCent: Centesimi;
  movimenti: MovimentoSpesaPdfVoce[];
}

export interface RigaTabelloneRipartoPdf {
  unitaId: string;
  unitaLabel: string;
  titolareNome: string;
  millesimiGenerali: number;
  quotaOrdinariaCent: Centesimi;
  quotaStraordinariaCent: Centesimi;
  totaleConsuntivoCent: Centesimi;
  rateVersateCent: Centesimi;
  saldoConguaglioCent: Centesimi;
  statoRegolazione?: string | null;
}

export interface VoceRegistroCronologicoPdf {
  numeroProgressivo: number | null;
  data: string;
  descrizione: string;
  categoria: string;
  mezzo: 'CONTO' | 'CASSA';
  segno: '+' | '-';
  importoCent: Centesimi;
  saldoProgressivoCent: Centesimi;
  allegatoPresente: boolean;
}

export interface RataPianoPdfVoce {
  numeroRata: number | null;
  descrizione: string;
  dataScadenza: string;
  pubblicata: boolean;
  totaleEmessoCent: Centesimi;
  totaleIncassatoCent: Centesimi;
  residuoCent: Centesimi;
}

export interface SintesiMorositaPdf {
  numeroPosizioniScadute: number;
  totaleScadutoCent: Centesimi;
  posizioniOltre180gg: number;
}

export interface RendicontoGeneralePdfInput {
  condominio: CondominioPdfInfo;
  esercizio: EsercizioPdfInfo;
  riepilogoFinanziario: RiepilogoFinanziario;
  fondi: FondoPdfVoce[];
  spesePerCategoria: CategoriaSpesaPdfGruppo[];
  tabelloneRiparto: RigaTabelloneRipartoPdf[];
  registroCronologico: VoceRegistroCronologicoPdf[];
  pianoRate: RataPianoPdfVoce[];
  sintesiMorosita: SintesiMorositaPdf;
  dataGenerazione?: Date;
}

export interface QuotaMillesimaleUnitaPdf {
  tabellaNome: string;
  tipoTabella?: string | null;
  millesimi: number;
}

export interface RipartoSpesaIndividualePdf {
  movimentoId: string;
  unitaId: string;
  utenteId?: string | null;
  data: string;
  categoria: string;
  descrizione: string;
  tagSpesa: 'ORDINARIA' | 'STRAORDINARIA';
  tabellaNome: string;
  totaleSpesaCondominioCent: Centesimi;
  valoreMillesimale: number;
  sommaMillesimiPartecipanti: number;
  quotaPersonaleCent: Centesimi;
}

export interface BollettinoRataIndividualePdf {
  id: string;
  unitaId: string;
  tipo: 'BOLLETTINO' | 'RATA';
  descrizione: string;
  dataScadenza: string;
  dataPagamento?: string | null;
  importoDovutoCent: Centesimi;
  importoVersatoCent: Centesimi;
  residuoCent: Centesimi;
  stato: string;
}

export interface EstrattoContoCondominoPdfInput {
  condominio: CondominioPdfInfo;
  esercizio: EsercizioPdfInfo;
  unita: {
    id: string;
    palazzoNome?: string | null;
    scalaNome?: string | null;
    interno: string;
    piano?: number | null;
    etichetta: string;
  };
  titolare: {
    utenteId?: string | null;
    soggettoId?: string | null;
    nome: string;
    email?: string | null;
    periodoDa?: string | null;
    periodoA?: string | null;
  };
  quoteMillesimali: QuotaMillesimaleUnitaPdf[];
  conguaglio: {
    quotaConsuntivoCent: Centesimi;
    rateVersateCent: Centesimi;
    saldoConguaglioCent: Centesimi;
    modalitaRegolazione?: string | null;
  };
  ripartiSpese: RipartoSpesaIndividualePdf[];
  bollettiniERate: BollettinoRataIndividualePdf[];
  notaAmministratore?: string | null;
  dataGenerazione?: Date;
}

// ============================================================================
// UTILITÀ DI FORMATTAZIONE E SANITIZZAZIONE
// ============================================================================

export function escapeHtmlContabilitaPdf(testo: string): string {
  return testo
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function euro(cent: number): string {
  return centsToEuro(normalizzaCentesimi(cent), true, true);
}

function dataIt(iso: string | null | undefined): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function dataOraGenerazione(d?: Date): string {
  const dt = d ?? new Date();
  const gg = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${gg}/${mm}/${yyyy} ${hh}:${min}`;
}

function slugSicuro(testo: string, maxLen = 40): string {
  return testo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
}

function indirizzoCondominio(c: CondominioPdfInfo): string {
  const loc = [c.cap, c.citta, c.provincia ? `(${c.provincia})` : null].filter(Boolean).join(' ');
  return [c.indirizzo, loc].filter(Boolean).join(' — ') || 'Indirizzo non specificato';
}

function etichettaStatoRendiconto(stato?: string | null): string {
  switch ((stato ?? '').toUpperCase()) {
    case 'APPROVATO':
      return 'Approvato in assemblea';
    case 'COMPLETO':
      return 'Completo (pronto per assemblea)';
    case 'RETTIFICATO':
      return 'Rettificato';
    default:
      return 'In preparazione';
  }
}

function etichettaRegolazione(mod?: string | null): string {
  switch ((mod ?? '').toUpperCase()) {
    case 'COMPENSATO_RATA':
      return 'Compensato su rata';
    case 'RIMBORSATO':
      return 'Rimborsato';
    case 'RIPORTATO_NUOVO_ESERCIZIO':
      return 'Riportato nuovo esercizio';
    default:
      return 'Da regolare';
  }
}

// ============================================================================
// NOMI FILE SICURI
// ============================================================================

export function nomeFileRendicontoGenerale(input: {
  condominioNome: string;
  anno: number;
}): string {
  const condSlug = slugSicuro(input.condominioNome, 36) || 'condominio';
  return `rendiconto-generale-${condSlug}-${input.anno}.pdf`;
}

export function nomeFileEstrattoContoCondomino(input: {
  condominioNome: string;
  anno: number;
  interno: string;
  nominativo?: string | null;
}): string {
  const condSlug = slugSicuro(input.condominioNome, 24) || 'condominio';
  const intSlug = slugSicuro(input.interno, 12) || 'unita';
  const nomSlug = input.nominativo ? slugSicuro(input.nominativo, 20) : '';
  return `estratto-conto-${condSlug}-${input.anno}-int-${intSlug}${nomSlug ? `-${nomSlug}` : ''}.pdf`;
}

// ============================================================================
// ISOLAMENTO RIGOROSO DATI DEL SINGOLO CONDÒMINO
// ============================================================================

/**
 * Difesa in profondità: garantisce che il fascicolo individuale contenga
 * esclusivamente le righe appartenenti a `input.unita.id`, scartando qualsiasi
 * dato estraneo eventualmente passato per errore.
 */
export function filtraEstrattoContoPerUnita(
  input: EstrattoContoCondominoPdfInput,
): EstrattoContoCondominoPdfInput {
  const unitaId = input.unita.id;
  const ripartiFiltrati = input.ripartiSpese.filter((r) => r.unitaId === unitaId);
  const bollettiniFiltrati = input.bollettiniERate.filter((b) => b.unitaId === unitaId);
  return {
    ...input,
    ripartiSpese: ripartiFiltrati,
    bollettiniERate: bollettiniFiltrati,
  };
}

// ============================================================================
// STILI CSS CONDIVISI PER STAMPA HTML A4
// ============================================================================

const CSS_DOCUMENTO_A4 = `
  @page { size: A4; margin: 14mm 15mm; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    color: #0F172A;
    font-size: 10.5px;
    line-height: 1.45;
    margin: 0;
    padding: 0;
    background: #FFFFFF;
  }
  .foglio { page-break-after: always; }
  .foglio:last-child { page-break-after: auto; }
  .doc-banner {
    background: #0D3B66;
    color: #FFFFFF;
    border-radius: 6px;
    padding: 12px 16px;
    margin-bottom: 14px;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
  }
  .doc-banner .kicker {
    font-size: 9.5px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #CCFBF1;
    font-weight: 700;
    margin-bottom: 3px;
  }
  .doc-banner h1 {
    margin: 0 0 3px 0;
    font-size: 16px;
    line-height: 1.25;
    color: #FFFFFF;
  }
  .doc-banner .sub {
    margin: 0;
    font-size: 10px;
    color: #E0F2FE;
  }
  .tag-riservato {
    background: #B91C1C;
    color: #FFFFFF;
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    padding: 4px 8px;
    border-radius: 4px;
    white-space: nowrap;
  }
  h2 {
    font-size: 12px;
    color: #0D3B66;
    border-left: 3px solid #0A79AB;
    padding-left: 8px;
    margin: 14px 0 8px 0;
  }
  h3 {
    font-size: 11px;
    color: #0F172A;
    margin: 10px 0 5px 0;
  }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 12px;
  }
  .kpi-grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .kpi-grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .kpi-box {
    border: 1px solid #CBD5E1;
    border-radius: 6px;
    padding: 8px 10px;
    background: #F8FAFC;
    break-inside: avoid;
  }
  .kpi-box.ok { border-color: #86EFAC; background: #F0FDF4; }
  .kpi-box.err { border-color: #FCA5A5; background: #FEF2F2; }
  .kpi-box.warn { border-color: #FCD34D; background: #FFFBEB; }
  .kpi-box .lbl {
    display: block;
    font-size: 8.5px;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: #64748B;
    font-weight: 700;
    margin-bottom: 2px;
  }
  .kpi-box .val {
    font-size: 12.5px;
    font-weight: 700;
    color: #0D3B66;
    font-variant-numeric: tabular-nums;
  }
  .kpi-box.ok .val { color: #15803D; }
  .kpi-box.err .val { color: #B91C1C; }
  .kpi-box.warn .val { color: #B45309; }
  .info-box {
    border: 1px solid #E5E7EB;
    background: #F8FAFC;
    border-radius: 6px;
    padding: 10px 12px;
    margin-bottom: 12px;
    break-inside: avoid;
  }
  .info-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 14px;
  }
  .info-row .lbl { font-size: 9px; color: #64748B; font-weight: 600; display: block; text-transform: uppercase; }
  .info-row .val { font-size: 10.5px; color: #0F172A; font-weight: 600; }
  .nota-box {
    border: 1px solid #CBD5E1;
    border-radius: 6px;
    padding: 10px 12px;
    background: #FFFFFF;
    white-space: pre-wrap;
    font-size: 10px;
    line-height: 1.5;
    margin-bottom: 12px;
    break-inside: avoid;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 6px 0 12px 0;
    font-size: 9.5px;
  }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th, td {
    border: 1px solid #E5E7EB;
    padding: 4px 6px;
    text-align: left;
    vertical-align: middle;
  }
  th {
    background: #F1F5F9;
    color: #0D3B66;
    font-weight: 700;
  }
  tbody tr:nth-child(even) { background: #F8FAFC; }
  tr.totale td {
    background: #DCE7F3 !important;
    color: #0D3B66;
    font-weight: 700;
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .pill {
    display: inline-block;
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 8.5px;
    font-weight: 700;
    white-space: nowrap;
  }
  .pill-ok { background: #DCFCE7; color: #15803D; }
  .pill-err { background: #FEE2E2; color: #B91C1C; }
  .pill-warn { background: #FEF3C7; color: #B45309; }
  .pill-muted { background: #E2E8F0; color: #475569; }
  .muted-box {
    border: 1px dashed #CBD5E1;
    border-radius: 6px;
    padding: 10px 12px;
    color: #64748B;
    background: #F8FAFC;
    margin-bottom: 10px;
  }
  .firme-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    margin-top: 18px;
    break-inside: avoid;
  }
  .firma-box {
    border: 1px solid #CBD5E1;
    border-radius: 6px;
    padding: 10px 12px;
    min-height: 68px;
  }
  .firma-box .lbl { font-size: 9px; color: #64748B; font-weight: 700; text-transform: uppercase; }
  .firma-box .line { margin-top: 34px; border-top: 1px solid #94A3B8; padding-top: 3px; font-size: 8.5px; color: #64748B; }
  .page-foot {
    margin-top: 10px;
    padding-top: 6px;
    border-top: 1px solid #E5E7EB;
    display: flex;
    justify-content: space-between;
    font-size: 8.5px;
    color: #64748B;
  }
`;

// ============================================================================
// 1. GENERATORE HTML MULTI-FOGLIO: FASCICOLO RENDICONTO GENERALE (6 FOGLI)
// ============================================================================

export function generaHtmlRendicontoGenerale(input: RendicontoGeneralePdfInput): string {
  const esc = escapeHtmlContabilitaPdf;
  const r = input.riepilogoFinanziario;
  const genStr = dataOraGenerazione(input.dataGenerazione);
  const periodo = `${dataIt(input.esercizio.dataInizio)} – ${dataIt(input.esercizio.dataFine)}`;
  const addr = indirizzoCondominio(input.condominio);
  const totaleFogli = 6;

  const completezza = validaCompletezzaRendiconto({
    registroContabilitaCompleto: input.esercizio.registroCompleto,
    riepilogoFinanziario: r,
    notaSintetica: input.esercizio.notaSintetica,
  });

  const notaEffettiva = (input.esercizio.notaSintetica ?? '').trim();
  const notaTesto =
    notaEffettiva.length > 0
      ? notaEffettiva
      : `${precompilaNotaSintetica({
          anno: input.esercizio.anno,
          riepilogo: r,
        })}\n[Nota sintetica automatica in bozza — completare prima dell'approvazione assembleare]`;

  const totalePreventivoComplessivo = input.spesePerCategoria.reduce(
    (s, c) => s + c.importoPreventivoCent,
    0,
  );
  const totaleConsuntivoComplessivo = input.spesePerCategoria.reduce(
    (s, c) => s + c.importoConsuntivoCent,
    0,
  );
  const scostamentoComplessivo = totaleConsuntivoComplessivo - totalePreventivoComplessivo;

  const totTabOrd = input.tabelloneRiparto.reduce((s, t) => s + t.quotaOrdinariaCent, 0);
  const totTabStra = input.tabelloneRiparto.reduce((s, t) => s + t.quotaStraordinariaCent, 0);
  const totTabCons = input.tabelloneRiparto.reduce((s, t) => s + t.totaleConsuntivoCent, 0);
  const totTabVers = input.tabelloneRiparto.reduce((s, t) => s + t.rateVersateCent, 0);
  const totTabCong = input.tabelloneRiparto.reduce((s, t) => s + t.saldoConguaglioCent, 0);

  const bannerHtml = (foglioNum: number, titoloFoglio: string) => `
    <div class="doc-banner">
      <div>
        <div class="kicker">${esc(input.condominio.nome)} · Esercizio ${input.esercizio.anno} (${esc(periodo)})</div>
        <h1>${esc(titoloFoglio)}</h1>
        <p class="sub">${esc(addr)}${input.condominio.codiceFiscale ? ` · C.F. ${esc(input.condominio.codiceFiscale)}` : ''}</p>
      </div>
      <span class="tag-riservato" style="background:#0A79AB;">Foglio ${foglioNum} di ${totaleFogli}</span>
    </div>`;

  const footerHtml = (foglioNum: number) => `
    <div class="page-foot">
      <span>IoCondo · Rendiconto Condominiale Esercizio ${input.esercizio.anno}</span>
      <span>Generato il ${esc(genStr)} · Foglio ${foglioNum} di ${totaleFogli}</span>
    </div>`;

  // Foglio 3: spese raggruppate per categoria
  const categorieHtml =
    input.spesePerCategoria.length === 0
      ? '<p class="muted-box">Nessuna spesa di uscita registrata in questo esercizio.</p>'
      : input.spesePerCategoria
          .map((cat) => {
            const scost = cat.importoConsuntivoCent - cat.importoPreventivoCent;
            const righeMov =
              cat.movimenti.length === 0
                ? '<tr><td colspan="5" style="color:#64748B;">Nessun movimento imputato a questa categoria.</td></tr>'
                : cat.movimenti
                    .map(
                      (m) => `
                    <tr>
                      <td>${esc(dataIt(m.data))}${m.numeroProgressivo ? ` (#${m.numeroProgressivo})` : ''}</td>
                      <td>${esc(m.descrizione)}${m.numeroFattura ? ` · Fatt. ${esc(m.numeroFattura)}` : ''}</td>
                      <td>${esc(m.fornitoreNome || '—')}</td>
                      <td>${m.tagSpesa === 'STRAORDINARIA' ? 'Straordinaria' : 'Ordinaria'}</td>
                      <td class="num">${esc(euro(m.importoCent))}</td>
                    </tr>`,
                    )
                    .join('');
            return `
              <h3>${esc(cat.categoriaNome)}${cat.tabellaNome ? ` (${esc(cat.tabellaNome)})` : ''} — Consuntivo ${esc(euro(cat.importoConsuntivoCent))} · Preventivo ${esc(euro(cat.importoPreventivoCent))} · Scostamento ${esc(euro(scost))}</h3>
              <table>
                <thead>
                  <tr>
                    <th style="width:16%;">Data / N.</th>
                    <th style="width:38%;">Descrizione spesa</th>
                    <th style="width:20%;">Fornitore</th>
                    <th style="width:12%;">Natura</th>
                    <th class="num" style="width:14%;">Importo</th>
                  </tr>
                </thead>
                <tbody>
                  ${righeMov}
                  <tr class="totale">
                    <td colspan="4">Subtotale ${esc(cat.categoriaNome)}</td>
                    <td class="num">${esc(euro(cat.importoConsuntivoCent))}</td>
                  </tr>
                </tbody>
              </table>`;
          })
          .join('');

  // Foglio 4: Tabellone riparto & conguagli
  const righeTabelloneHtml =
    input.tabelloneRiparto.length === 0
      ? '<tr><td colspan="8" style="color:#64748B;">Nessuna unità immobiliare presente nel riparto.</td></tr>'
      : input.tabelloneRiparto
          .map((t) => {
            const pillCong =
              t.saldoConguaglioCent > 0
                ? `<span class="pill pill-err">Debito ${esc(euro(t.saldoConguaglioCent))}</span>`
                : t.saldoConguaglioCent < 0
                  ? `<span class="pill pill-ok">Credito ${esc(euro(Math.abs(t.saldoConguaglioCent)))}</span>`
                  : `<span class="pill pill-muted">Pareggio</span>`;
            return `
              <tr>
                <td>${esc(t.unitaLabel)}</td>
                <td>${esc(t.titolareNome)}</td>
                <td class="num">${t.millesimiGenerali.toFixed(2)} ‰</td>
                <td class="num">${esc(euro(t.quotaOrdinariaCent))}</td>
                <td class="num">${esc(euro(t.quotaStraordinariaCent))}</td>
                <td class="num">${esc(euro(t.totaleConsuntivoCent))}</td>
                <td class="num">${esc(euro(t.rateVersateCent))}</td>
                <td class="num">${pillCong}</td>
              </tr>`;
          })
          .join('');

  // Foglio 5: Registro cronologico
  const righeRegistroHtml =
    input.registroCronologico.length === 0
      ? '<tr><td colspan="7" style="color:#64748B;">Nessun movimento contabile registrato.</td></tr>'
      : input.registroCronologico
          .map(
            (m) => `
            <tr>
              <td>${m.numeroProgressivo ?? '—'}</td>
              <td>${esc(dataIt(m.data))}</td>
              <td>${esc(m.descrizione)}</td>
              <td>${esc(m.categoria)}</td>
              <td>${m.mezzo === 'CASSA' ? 'Cassa' : 'C/C'}</td>
              <td class="num" style="color:${m.segno === '+' ? '#15803D' : '#0F172A'};">${m.segno === '+' ? '+' : '−'} ${esc(euro(m.importoCent))}</td>
              <td class="num">${esc(euro(m.saldoProgressivoCent))}</td>
            </tr>`,
          )
          .join('');

  // Foglio 6: Piano rate + Morosita
  const righeRateHtml =
    input.pianoRate.length === 0
      ? '<tr><td colspan="6" style="color:#64748B;">Nessun piano rate emesso per questo esercizio.</td></tr>'
      : input.pianoRate
          .map(
            (rt) => `
            <tr>
              <td>${rt.numeroRata ?? '—'}</td>
              <td>${esc(rt.descrizione)}</td>
              <td>${esc(dataIt(rt.dataScadenza))}</td>
              <td class="num">${esc(euro(rt.totaleEmessoCent))}</td>
              <td class="num">${esc(euro(rt.totaleIncassatoCent))}</td>
              <td class="num">${esc(euro(rt.residuoCent))}</td>
            </tr>`,
          )
          .join('');

  return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>Rendiconto Generale ${input.esercizio.anno} — ${esc(input.condominio.nome)}</title>
  <style>${CSS_DOCUMENTO_A4}</style>
</head>
<body>

  <!-- FOGLIO 1: COPERTINA, SINTESI & NOTA SINTETICA ESPLICATIVA -->
  <section class="foglio">
    ${bannerHtml(1, 'Fascicolo del Rendiconto Condominiale')}
    <div class="info-box">
      <div class="info-grid">
        <div class="info-row"><span class="lbl">Condominio</span><span class="val">${esc(input.condominio.nome)}</span></div>
        <div class="info-row"><span class="lbl">Esercizio contabile</span><span class="val">${input.esercizio.anno} (${esc(periodo)})</span></div>
        <div class="info-row"><span class="lbl">Amministratore</span><span class="val">${esc(input.condominio.amministratoreNome || 'Non indicato')}${input.condominio.amministratoreEmail ? ` (${esc(input.condominio.amministratoreEmail)})` : ''}</span></div>
        <div class="info-row"><span class="lbl">Stato rendiconto</span><span class="val">${esc(etichettaStatoRendiconto(input.esercizio.statoRendiconto))}</span></div>
        <div class="info-row"><span class="lbl">IBAN condominiale</span><span class="val">${esc(input.condominio.iban || 'Non impostato')}</span></div>
        <div class="info-row"><span class="lbl">Approvazione / Delibera</span><span class="val">${input.esercizio.deliberaApprovazione ? esc(input.esercizio.deliberaApprovazione) : 'In attesa di assemblea'}</span></div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-box"><span class="lbl">Entrate Totali</span><span class="val">${esc(euro(r.entrateTotaliCent))}</span></div>
      <div class="kpi-box"><span class="lbl">Uscite Totali</span><span class="val">${esc(euro(r.usciteTotaliCent))}</span></div>
      <div class="kpi-box ${r.liquiditaTotaleCent >= 0 ? 'ok' : 'err'}"><span class="lbl">Liquidità Finale</span><span class="val">${esc(euro(r.liquiditaTotaleCent))}</span></div>
      <div class="kpi-box ${r.patrimonioNettoCent >= 0 ? 'ok' : 'warn'}"><span class="lbl">Patrimonio Netto</span><span class="val">${esc(euro(r.patrimonioNettoCent))}</span></div>
    </div>

    <h2>Verifica Documenti Inscindibili (Art. 1130-bis c.c.)</h2>
    <table>
      <thead>
        <tr><th style="width:35%;">Documento obbligatorio</th><th style="width:20%;">Stato</th><th style="width:45%;">Esito controllo</th></tr>
      </thead>
      <tbody>
        ${completezza.documenti
          .map((d) => {
            const nomeDoc =
              d.documento === 'REGISTRO_CONTABILITA'
                ? '1. Registro di Contabilità'
                : d.documento === 'RIEPILOGO_FINANZIARIO'
                  ? '2. Riepilogo Finanziario'
                  : '3. Nota Sintetica Esplicativa';
            return `<tr>
              <td>${nomeDoc}</td>
              <td><span class="pill ${d.presente ? 'pill-ok' : 'pill-warn'}">${d.presente ? 'Presente' : 'Da completare'}</span></td>
              <td>${esc(d.motivo || 'Conforme')}</td>
            </tr>`;
          })
          .join('')}
      </tbody>
    </table>

    <h2>Nota Sintetica Esplicativa della Gestione</h2>
    <div class="nota-box">${esc(notaTesto)}</div>
    ${footerHtml(1)}
  </section>

  <!-- FOGLIO 2: RIEPILOGO FINANZIARIO, SITUAZIONE PATRIMONIALE E FONDI -->
  <section class="foglio">
    ${bannerHtml(2, 'Riepilogo Finanziario e Situazione Patrimoniale')}
    <h2>Quadratura Cassa e Conto Corrente (Art. 1130-bis c.c.)</h2>
    <table>
      <thead>
        <tr>
          <th style="width:40%;">Voce di Riepilogo</th>
          <th class="num" style="width:20%;">Conto Corrente</th>
          <th class="num" style="width:20%;">Cassa Contanti</th>
          <th class="num" style="width:20%;">Totale</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>Saldo iniziale esercizio</td><td class="num">${esc(euro(r.saldoInizialeContoCent))}</td><td class="num">${esc(euro(r.saldoInizialeCassaCent))}</td><td class="num">${esc(euro(r.saldoInizialeContoCent + r.saldoInizialeCassaCent))}</td></tr>
        <tr><td>(+) Entrate dell'esercizio</td><td class="num">${esc(euro(r.entrateContoCent))}</td><td class="num">${esc(euro(r.entrateCassaCent))}</td><td class="num">${esc(euro(r.entrateTotaliCent))}</td></tr>
        <tr><td>(−) Uscite dell'esercizio</td><td class="num">${esc(euro(r.usciteContoCent))}</td><td class="num">${esc(euro(r.usciteCassaCent))}</td><td class="num">${esc(euro(r.usciteTotaliCent))}</td></tr>
        <tr class="totale"><td>(=) Saldo finale calcolato</td><td class="num">${esc(euro(r.saldoFinaleCalcolatoContoCent))}</td><td class="num">${esc(euro(r.saldoFinaleCalcolatoCassaCent))}</td><td class="num">${esc(euro(r.saldoFinaleCalcolatoContoCent + r.saldoFinaleCalcolatoCassaCent))}</td></tr>
        <tr><td>Saldo finale dichiarato</td><td class="num">${esc(euro(r.saldoFinaleContoCent))}</td><td class="num">${esc(euro(r.saldoFinaleCassaCent))}</td><td class="num">${esc(euro(r.liquiditaTotaleCent))}</td></tr>
      </tbody>
    </table>

    <h2>Situazione Patrimoniale (Attività, Passività e Fondi)</h2>
    <table>
      <thead>
        <tr><th style="width:55%;">Posta Patrimoniale</th><th style="width:25%;">Dettaglio</th><th class="num" style="width:20%;">Importo</th></tr>
      </thead>
      <tbody>
        <tr><td>Liquidità disponibile (C/C + Cassa)</td><td>Quadratura: ${r.quadra ? 'VERIFICATA' : 'SCARTO'}</td><td class="num">${esc(euro(r.liquiditaTotaleCent))}</td></tr>
        <tr><td>Crediti verso condòmini</td><td>${r.numeroCondominiDebitori} posizioni</td><td class="num">${esc(euro(r.creditiVersoCondominiCent))}</td></tr>
        <tr><td>Debiti verso fornitori</td><td>${r.numeroFornitoriCreditori} fornitori</td><td class="num">− ${esc(euro(r.debitiVersoFornitoriCent))}</td></tr>
        <tr class="totale"><td>Patrimonio Netto Condominiale</td><td>Liquidità + Crediti − Debiti</td><td class="num">${esc(euro(r.patrimonioNettoCent))}</td></tr>
      </tbody>
    </table>

    <h2>Fondi Speciali e Accantonamenti (Art. 1135 c.c.)</h2>
    ${
      input.fondi.length === 0
        ? '<p class="muted-box">Nessun fondo speciale o accantonamento registrato per questo esercizio.</p>'
        : `<table>
            <thead>
              <tr><th>Nome Fondo</th><th>Tipologia</th><th>Stato</th><th class="num">Obiettivo</th><th class="num">Saldo Attuale</th></tr>
            </thead>
            <tbody>
              ${input.fondi
                .map(
                  (f) => `<tr>
                    <td>${esc(f.nome)}</td>
                    <td>${esc(f.tipo)}</td>
                    <td>${esc(f.stato)}</td>
                    <td class="num">${esc(euro(f.obiettivoCent))}</td>
                    <td class="num">${esc(euro(f.saldoAttualeCent))}</td>
                  </tr>`,
                )
                .join('')}
              <tr class="totale">
                <td colspan="4">Totale consistenza fondi (${r.fondiCoperti ? 'Coperti da liquidità' : 'ATTENZIONE: scopertura fondi'})</td>
                <td class="num">${esc(euro(input.fondi.reduce((s, f) => s + f.saldoAttualeCent, 0)))}</td>
              </tr>
            </tbody>
          </table>`
    }
    ${footerHtml(2)}
  </section>

  <!-- FOGLIO 3: RENDICONTO GESTIONALE & CONFRONTO PREVENTIVO VS CONSUNTIVO -->
  <section class="foglio">
    ${bannerHtml(3, 'Rendiconto Gestionale e Consuntivo Spese')}
    <div class="kpi-grid kpi-grid-3">
      <div class="kpi-box"><span class="lbl">Totale Preventivo</span><span class="val">${esc(euro(totalePreventivoComplessivo))}</span></div>
      <div class="kpi-box"><span class="lbl">Totale Consuntivo Spese</span><span class="val">${esc(euro(totaleConsuntivoComplessivo))}</span></div>
      <div class="kpi-box ${scostamentoComplessivo <= 0 ? 'ok' : 'warn'}"><span class="lbl">Scostamento vs Preventivo</span><span class="val">${esc(euro(scostamentoComplessivo))}</span></div>
    </div>
    <h2>Dettaglio Spese per Categoria e Capitolo</h2>
    ${categorieHtml}
    ${footerHtml(3)}
  </section>

  <!-- FOGLIO 4: PIANO DI RIPARTO CONSUNTIVO & TABELLONE CONGUAGLI -->
  <section class="foglio">
    ${bannerHtml(4, 'Piano di Riparto Consuntivo e Situazione Conguagli')}
    <h2>Tabellone Ripartizione Spese e Conguagli per Unità</h2>
    <table>
      <thead>
        <tr>
          <th style="width:15%;">Unità</th>
          <th style="width:19%;">Titolare</th>
          <th class="num" style="width:9%;">Millesimi</th>
          <th class="num" style="width:11%;">Quota Ord.</th>
          <th class="num" style="width:11%;">Quota Stra.</th>
          <th class="num" style="width:11%;">Tot. Consuntivo</th>
          <th class="num" style="width:11%;">Rate Versate</th>
          <th class="num" style="width:13%;">Conguaglio</th>
        </tr>
      </thead>
      <tbody>
        ${righeTabelloneHtml}
        ${
          input.tabelloneRiparto.length > 0
            ? `<tr class="totale">
                <td colspan="3">Totali generali (${input.tabelloneRiparto.length} unità)</td>
                <td class="num">${esc(euro(totTabOrd))}</td>
                <td class="num">${esc(euro(totTabStra))}</td>
                <td class="num">${esc(euro(totTabCons))}</td>
                <td class="num">${esc(euro(totTabVers))}</td>
                <td class="num">${esc(euro(totTabCong))}</td>
              </tr>`
            : ''
        }
      </tbody>
    </table>
    ${footerHtml(4)}
  </section>

  <!-- FOGLIO 5: REGISTRO CRONOLOGICO DI CONTABILITÀ -->
  <section class="foglio">
    ${bannerHtml(5, 'Registro Cronologico di Contabilità (Art. 1130 n. 7 c.c.)')}
    <h2>Movimenti in Ordine Cronologico (${input.registroCronologico.length} scritture)</h2>
    <table>
      <thead>
        <tr>
          <th style="width:6%;">N.</th>
          <th style="width:11%;">Data</th>
          <th style="width:35%;">Causale / Descrizione</th>
          <th style="width:17%;">Categoria</th>
          <th style="width:7%;">Mezzo</th>
          <th class="num" style="width:12%;">Importo</th>
          <th class="num" style="width:12%;">Saldo Progr.</th>
        </tr>
      </thead>
      <tbody>${righeRegistroHtml}</tbody>
    </table>
    ${footerHtml(5)}
  </section>

  <!-- FOGLIO 6: PIANO RATEALE, MOROSITÀ E FIRME -->
  <section class="foglio">
    ${bannerHtml(6, 'Piano Rateale, Sintesi Morosità e Sottoscrizione')}
    <h2>Piano Rate dell'Esercizio</h2>
    <table>
      <thead>
        <tr>
          <th style="width:7%;">Rata</th>
          <th style="width:35%;">Descrizione</th>
          <th style="width:14%;">Scadenza</th>
          <th class="num" style="width:15%;">Emesso</th>
          <th class="num" style="width:15%;">Incassato</th>
          <th class="num" style="width:14%;">Residuo</th>
        </tr>
      </thead>
      <tbody>${righeRateHtml}</tbody>
    </table>

    <h2>Sintesi Posizioni Scadute e Morosità</h2>
    <div class="kpi-grid kpi-grid-3">
      <div class="kpi-box"><span class="lbl">Posizioni scadute</span><span class="val">${input.sintesiMorosita.numeroPosizioniScadute}</span></div>
      <div class="kpi-box ${input.sintesiMorosita.totaleScadutoCent > 0 ? 'err' : 'ok'}"><span class="lbl">Totale scaduto</span><span class="val">${esc(euro(input.sintesiMorosita.totaleScadutoCent))}</span></div>
      <div class="kpi-box ${input.sintesiMorosita.posizioniOltre180gg > 0 ? 'warn' : 'ok'}"><span class="lbl">Oltre 180 gg (art. 1129 c.c.)</span><span class="val">${input.sintesiMorosita.posizioniOltre180gg}</span></div>
    </div>

    <div class="firme-grid">
      <div class="firma-box">
        <div class="lbl">L'Amministratore del Condominio</div>
        <div class="line">${esc(input.condominio.amministratoreNome || 'Firma amministratore')}</div>
      </div>
      <div class="firma-box">
        <div class="lbl">Approvazione Assembleare</div>
        <div class="line">Il Presidente dell'Assemblea · Data / Delibera</div>
      </div>
    </div>
    ${footerHtml(6)}
  </section>

</body>
</html>`;
}

// ============================================================================
// 2. GENERATORE HTML MULTI-FOGLIO: ESTRATTO CONTO INDIVIDUALE (3 FOGLI)
// ============================================================================

export function generaHtmlEstrattoContoCondomino(
  rawInput: EstrattoContoCondominoPdfInput,
): string {
  const input = filtraEstrattoContoPerUnita(rawInput);
  const esc = escapeHtmlContabilitaPdf;
  const genStr = dataOraGenerazione(input.dataGenerazione);
  const periodo = `${dataIt(input.esercizio.dataInizio)} – ${dataIt(input.esercizio.dataFine)}`;
  const addr = indirizzoCondominio(input.condominio);
  const totaleFogli = 3;

  const residuoRate = input.bollettiniERate.reduce((s, b) => s + Math.max(0, b.residuoCent), 0);
  const totaleRipartiPersonali = input.ripartiSpese.reduce(
    (s, r) => s + r.quotaPersonaleCent,
    0,
  );
  const totaleDovutoRate = input.bollettiniERate.reduce((s, b) => s + b.importoDovutoCent, 0);
  const totaleVersatoRate = input.bollettiniERate.reduce((s, b) => s + b.importoVersatoCent, 0);

  const bannerPrivato = (foglioNum: number, titoloFoglio: string) => `
    <div class="doc-banner">
      <div>
        <div class="kicker">${esc(input.condominio.nome)} · Esercizio ${input.esercizio.anno} (${esc(periodo)})</div>
        <h1>${esc(titoloFoglio)}</h1>
        <p class="sub">Intestatario: <strong>${esc(input.titolare.nome)}</strong> · Unità: <strong>${esc(input.unita.etichetta)}</strong></p>
      </div>
      <span class="tag-riservato">RISERVATO AL SOLO CONDÒMINO</span>
    </div>`;

  const footerPrivato = (foglioNum: number) => `
    <div class="page-foot">
      <span>Documento riservato a ${esc(input.titolare.nome)} (${esc(input.unita.etichetta)}) · ${esc(addr)}</span>
      <span>Generato il ${esc(genStr)} · Foglio ${foglioNum} di ${totaleFogli}</span>
    </div>`;

  const cong = input.conguaglio;
  const congLabel =
    cong.saldoConguaglioCent > 0
      ? `A debito ${euro(cong.saldoConguaglioCent)}`
      : cong.saldoConguaglioCent < 0
        ? `A credito ${euro(Math.abs(cong.saldoConguaglioCent))}`
        : 'In pareggio (€ 0,00)';

  // Raggruppa i riparti personali per categoria
  const perCat = new Map<string, RipartoSpesaIndividualePdf[]>();
  for (const r of input.ripartiSpese) {
    const lista = perCat.get(r.categoria) ?? [];
    lista.push(r);
    perCat.set(r.categoria, lista);
  }

  const ripartiHtml =
    input.ripartiSpese.length === 0
      ? '<p class="muted-box">Nessuna quota di spesa ripartita per questa unità nell’esercizio selezionato.</p>'
      : [...perCat.entries()]
          .map(([cat, righe]) => {
            const subtotale = righe.reduce((s, x) => s + x.quotaPersonaleCent, 0);
            return `
              <h3>${esc(cat)} — Subtotale a carico: ${esc(euro(subtotale))}</h3>
              <table>
                <thead>
                  <tr>
                    <th style="width:12%;">Data</th>
                    <th style="width:36%;">Descrizione spesa</th>
                    <th style="width:17%;">Tabella</th>
                    <th class="num" style="width:12%;">Tot. Condominio</th>
                    <th class="num" style="width:10%;">Millesimi</th>
                    <th class="num" style="width:13%;">Tua Quota</th>
                  </tr>
                </thead>
                <tbody>
                  ${righe
                    .map(
                      (r) => `<tr>
                        <td>${esc(dataIt(r.data))}</td>
                        <td>${esc(r.descrizione)}</td>
                        <td>${esc(r.tabellaNome)}</td>
                        <td class="num">${esc(euro(r.totaleSpesaCondominioCent))}</td>
                        <td class="num">${r.valoreMillesimale.toFixed(2)} ‰</td>
                        <td class="num"><strong>${esc(euro(r.quotaPersonaleCent))}</strong></td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>`;
          })
          .join('');

  return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>Estratto Conto ${input.esercizio.anno} — ${esc(input.titolare.nome)}</title>
  <style>${CSS_DOCUMENTO_A4}</style>
</head>
<body>

  <!-- FOGLIO 1: INTESTAZIONE PERSONALE, MILLESIMI E POSIZIONE SINTETICA -->
  <section class="foglio">
    ${bannerPrivato(1, 'Estratto Conto Individuale del Condòmino')}
    <div class="info-box">
      <div class="info-grid">
        <div class="info-row"><span class="lbl">Condòmino / Titolare</span><span class="val">${esc(input.titolare.nome)}</span></div>
        <div class="info-row"><span class="lbl">Unità Immobiliare</span><span class="val">${esc(input.unita.etichetta)}</span></div>
        <div class="info-row"><span class="lbl">Periodo di competenza</span><span class="val">${esc(dataIt(input.titolare.periodoDa || input.esercizio.dataInizio))} – ${esc(dataIt(input.titolare.periodoA || input.esercizio.dataFine))}</span></div>
        <div class="info-row"><span class="lbl">Stato regolazione conguaglio</span><span class="val">${esc(etichettaRegolazione(cong.modalitaRegolazione))}</span></div>
        <div class="info-row"><span class="lbl">IBAN per versamenti</span><span class="val">${esc(input.condominio.iban || 'Vedi bollettini emessi')}</span></div>
        <div class="info-row"><span class="lbl">Amministratore</span><span class="val">${esc(input.condominio.amministratoreNome || 'Amministrazione Condominio')}</span></div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-box"><span class="lbl">Quota Consuntivo</span><span class="val">${esc(euro(cong.quotaConsuntivoCent))}</span></div>
      <div class="kpi-box ok"><span class="lbl">Rate Versate</span><span class="val">${esc(euro(cong.rateVersateCent))}</span></div>
      <div class="kpi-box ${cong.saldoConguaglioCent > 0 ? 'err' : cong.saldoConguaglioCent < 0 ? 'ok' : ''}"><span class="lbl">Saldo Conguaglio</span><span class="val">${esc(congLabel)}</span></div>
      <div class="kpi-box ${residuoRate > 0 ? 'warn' : 'ok'}"><span class="lbl">Residuo Rate / Bollettini</span><span class="val">${esc(euro(residuoRate))}</span></div>
    </div>

    <h2>Quote Millesimali Associate all'Unità</h2>
    ${
      input.quoteMillesimali.length === 0
        ? '<p class="muted-box">Nessuna tabella millesimale associata a questa unità.</p>'
        : `<table>
            <thead>
              <tr><th style="width:50%;">Tabella Millesimale</th><th style="width:30%;">Tipologia</th><th class="num" style="width:20%;">Millesimi</th></tr>
            </thead>
            <tbody>
              ${input.quoteMillesimali
                .map(
                  (q) => `<tr>
                    <td>${esc(q.tabellaNome)}</td>
                    <td>${esc(q.tipoTabella || 'PROPRIETA')}</td>
                    <td class="num">${q.millesimi.toFixed(3)} ‰</td>
                  </tr>`,
                )
                .join('')}
            </tbody>
          </table>`
    }

    <h2>Comunicazione Riservata dell'Amministrazione</h2>
    <div class="nota-box">${esc(
      input.notaAmministratore?.trim() ||
        `Gentile ${input.titolare.nome}, il presente documento riepiloga esclusivamente le spese ripartite, le rate e i versamenti relativi alla Sua unità (${input.unita.etichetta}) per l'esercizio ${input.esercizio.anno}.`,
    )}</div>
    ${footerPrivato(1)}
  </section>

  <!-- FOGLIO 2: DETTAGLIO SPESE RIPARTITE SULL'UNITÀ -->
  <section class="foglio">
    ${bannerPrivato(2, 'Dettaglio Spese Ripartite sulla Tua Unità')}
    <h2>Ripartizione Analitica Spese (${input.ripartiSpese.length} voci)</h2>
    ${ripartiHtml}
    ${
      input.ripartiSpese.length > 0
        ? `<table>
            <tbody>
              <tr class="totale">
                <td style="width:87%;">Totale generale spese a carico dell'unità ${esc(input.unita.etichetta)}</td>
                <td class="num" style="width:13%;">${esc(euro(totaleRipartiPersonali))}</td>
              </tr>
            </tbody>
          </table>`
        : ''
    }
    ${footerPrivato(2)}
  </section>

  <!-- FOGLIO 3: ESTRATTO CONTO RATE, BOLLETTINI E VERSAMENTI -->
  <section class="foglio">
    ${bannerPrivato(3, 'Estratto Conto Rate, Bollettini e Versamenti')}
    <h2>Situazione Rate e Bollettini Personali (${input.bollettiniERate.length} voci)</h2>
    ${
      input.bollettiniERate.length === 0
        ? '<p class="muted-box">Nessuna rata o bollettino emesso per questa unità nell’esercizio selezionato.</p>'
        : `<table>
            <thead>
              <tr>
                <th style="width:11%;">Tipo</th>
                <th style="width:31%;">Descrizione</th>
                <th style="width:12%;">Scadenza</th>
                <th class="num" style="width:12%;">Dovuto</th>
                <th class="num" style="width:12%;">Versato</th>
                <th class="num" style="width:12%;">Residuo</th>
                <th style="width:10%;">Stato</th>
              </tr>
            </thead>
            <tbody>
              ${input.bollettiniERate
                .map((b) => {
                  const pillCls =
                    b.residuoCent <= 0 || b.stato === 'PAGATO'
                      ? 'pill-ok'
                      : b.stato === 'SCADUTO' || b.stato === 'RITARDO'
                        ? 'pill-err'
                        : 'pill-warn';
                  return `<tr>
                    <td>${b.tipo === 'BOLLETTINO' ? 'Bollettino' : 'Rata'}</td>
                    <td>${esc(b.descrizione)}${b.dataPagamento ? `<br/><span style="color:#64748B;font-size:8px;">Pagato il ${esc(dataIt(b.dataPagamento))}</span>` : ''}</td>
                    <td>${esc(dataIt(b.dataScadenza))}</td>
                    <td class="num">${esc(euro(b.importoDovutoCent))}</td>
                    <td class="num">${esc(euro(b.importoVersatoCent))}</td>
                    <td class="num">${esc(euro(b.residuoCent))}</td>
                    <td><span class="pill ${pillCls}">${esc(b.stato)}</span></td>
                  </tr>`;
                })
                .join('')}
              <tr class="totale">
                <td colspan="3">Totali rate e bollettini dell'unità</td>
                <td class="num">${esc(euro(totaleDovutoRate))}</td>
                <td class="num">${esc(euro(totaleVersatoRate))}</td>
                <td class="num">${esc(euro(residuoRate))}</td>
                <td></td>
              </tr>
            </tbody>
          </table>`
    }

    <div class="firme-grid">
      <div class="firma-box">
        <div class="lbl">Documento riservato — Destinatario</div>
        <div class="line">${esc(input.titolare.nome)} · ${esc(input.unita.etichetta)}</div>
      </div>
      <div class="firma-box">
        <div class="lbl">L'Amministratore del Condominio</div>
        <div class="line">${esc(input.condominio.amministratoreNome || 'Amministrazione Condominio')}</div>
      </div>
    </div>
    ${footerPrivato(3)}
  </section>

</body>
</html>`;
}

// ============================================================================
// 3. GENERATORI PDF BINARI (%PDF-1.4) MULTI-FOGLIO
// ============================================================================

export function generaPdfBinarioRendicontoGenerale(
  input: RendicontoGeneralePdfInput,
): Uint8Array {
  const pdf = new PdfDocumentoA4Builder();
  const r = input.riepilogoFinanziario;
  const periodo = `${dataIt(input.esercizio.dataInizio)} - ${dataIt(input.esercizio.dataFine)}`;
  const sub = `${indirizzoCondominio(input.condominio)} | Esercizio ${input.esercizio.anno} (${periodo})`;

  const completezza = validaCompletezzaRendiconto({
    registroContabilitaCompleto: input.esercizio.registroCompleto,
    riepilogoFinanziario: r,
    notaSintetica: input.esercizio.notaSintetica,
  });

  const notaEffettiva = (input.esercizio.notaSintetica ?? '').trim();
  const notaTesto =
    notaEffettiva.length > 0
      ? notaEffettiva
      : `${precompilaNotaSintetica({ anno: input.esercizio.anno, riepilogo: r })} (Bozza automatica)`;

  // Foglio 1: Copertina & Nota Sintetica
  pdf
    .nuovoFoglio({
      condominio: input.condominio.nome,
      sottotitolo: sub,
      titoloFoglio: 'Fascicolo del Rendiconto Condominiale',
    })
    .aggiungiRiquadroInfo('Dati Generali del Condominio ed Esercizio', [
      { label: 'Condominio', valore: `${input.condominio.nome}${input.condominio.codiceFiscale ? ` (C.F. ${input.condominio.codiceFiscale})` : ''}` },
      { label: 'Esercizio', valore: `${input.esercizio.anno} (${periodo})` },
      { label: 'Amministratore', valore: input.condominio.amministratoreNome || 'Non indicato' },
      { label: 'IBAN', valore: input.condominio.iban || 'Non impostato' },
      { label: 'Stato Rendiconto', valore: etichettaStatoRendiconto(input.esercizio.statoRendiconto) },
    ])
    .aggiungiKpiRiga([
      { label: 'Entrate Totali', valore: euro(r.entrateTotaliCent), tono: 'navy' },
      { label: 'Uscite Totali', valore: euro(r.usciteTotaliCent), tono: 'navy' },
      { label: 'Liquidita Finale', valore: euro(r.liquiditaTotaleCent), tono: r.liquiditaTotaleCent >= 0 ? 'ok' : 'err' },
      { label: 'Patrimonio Netto', valore: euro(r.patrimonioNettoCent), tono: r.patrimonioNettoCent >= 0 ? 'ok' : 'warn' },
    ])
    .aggiungiSezione('Documenti Inscindibili (Art. 1130-bis c.c.)')
    .aggiungiTabella({
      colonne: [
        { header: 'Documento obbligatorio', width: 200 },
        { header: 'Stato', width: 95 },
        { header: 'Esito controllo', width: 228 },
      ],
      righe: completezza.documenti.map((d) => ({
        celle: [
          d.documento === 'REGISTRO_CONTABILITA'
            ? '1. Registro di Contabilita'
            : d.documento === 'RIEPILOGO_FINANZIARIO'
              ? '2. Riepilogo Finanziario'
              : '3. Nota Sintetica Esplicativa',
          d.presente ? 'Presente' : 'Da completare',
          d.motivo || 'Conforme',
        ],
      })),
    })
    .aggiungiSezione('Nota Sintetica Esplicativa della Gestione')
    .aggiungiParagrafo(notaTesto, { fontSize: 9 });

  // Foglio 2: Riepilogo Finanziario, Situazione Patrimoniale & Fondi
  pdf
    .nuovoFoglio({
      condominio: input.condominio.nome,
      sottotitolo: sub,
      titoloFoglio: 'Riepilogo Finanziario e Situazione Patrimoniale',
    })
    .aggiungiSezione('Quadratura Conto Corrente e Cassa')
    .aggiungiTabella({
      colonne: [
        { header: 'Voce di Riepilogo', width: 223 },
        { header: 'Conto Corrente', width: 100, align: 'right' },
        { header: 'Cassa Contanti', width: 100, align: 'right' },
        { header: 'Totale', width: 100, align: 'right' },
      ],
      righe: [
        {
          celle: [
            'Saldo iniziale esercizio',
            euro(r.saldoInizialeContoCent),
            euro(r.saldoInizialeCassaCent),
            euro(r.saldoInizialeContoCent + r.saldoInizialeCassaCent),
          ],
        },
        {
          celle: [
            '(+) Entrate dell\'esercizio',
            euro(r.entrateContoCent),
            euro(r.entrateCassaCent),
            euro(r.entrateTotaliCent),
          ],
        },
        {
          celle: [
            '(-) Uscite dell\'esercizio',
            euro(r.usciteContoCent),
            euro(r.usciteCassaCent),
            euro(r.usciteTotaliCent),
          ],
        },
        {
          celle: [
            '(=) Saldo finale calcolato',
            euro(r.saldoFinaleCalcolatoContoCent),
            euro(r.saldoFinaleCalcolatoCassaCent),
            euro(r.saldoFinaleCalcolatoContoCent + r.saldoFinaleCalcolatoCassaCent),
          ],
          sfondo: 'totale',
        },
      ],
    })
    .aggiungiSezione('Situazione Patrimoniale')
    .aggiungiTabella({
      colonne: [
        { header: 'Posta Patrimoniale', width: 263 },
        { header: 'Dettaglio', width: 140 },
        { header: 'Importo', width: 120, align: 'right' },
      ],
      righe: [
        { celle: ['Liquidita disponibile (C/C + Cassa)', r.quadra ? 'Quadratura OK' : 'Scarto', euro(r.liquiditaTotaleCent)] },
        { celle: ['Crediti verso condomini', `${r.numeroCondominiDebitori} posizioni`, euro(r.creditiVersoCondominiCent)] },
        { celle: ['Debiti verso fornitori', `${r.numeroFornitoriCreditori} fornitori`, `- ${euro(r.debitiVersoFornitoriCent)}`] },
        { celle: ['Patrimonio Netto Condominiale', 'Attivita - Passivita', euro(r.patrimonioNettoCent)], sfondo: 'totale' },
      ],
    })
    .aggiungiSezione('Fondi Speciali e Accantonamenti (Art. 1135 c.c.)')
    .aggiungiTabella({
      colonne: [
        { header: 'Nome Fondo', width: 183 },
        { header: 'Tipologia', width: 90 },
        { header: 'Stato', width: 70 },
        { header: 'Obiettivo', width: 90, align: 'right' },
        { header: 'Saldo Attuale', width: 90, align: 'right' },
      ],
      righe: input.fondi.map((f) => ({
        celle: [f.nome, f.tipo, f.stato, euro(f.obiettivoCent), euro(f.saldoAttualeCent)],
      })),
      messaggioVuoto: 'Nessun fondo speciale attivo in questo esercizio.',
    });

  // Foglio 3: Rendiconto Gestionale & Confronto Preventivo vs Consuntivo
  const totPrev = input.spesePerCategoria.reduce((s, c) => s + c.importoPreventivoCent, 0);
  const totCons = input.spesePerCategoria.reduce((s, c) => s + c.importoConsuntivoCent, 0);
  pdf
    .nuovoFoglio({
      condominio: input.condominio.nome,
      sottotitolo: sub,
      titoloFoglio: 'Rendiconto Gestionale e Consuntivo Spese',
    })
    .aggiungiKpiRiga([
      { label: 'Totale Preventivo', valore: euro(totPrev) },
      { label: 'Totale Consuntivo', valore: euro(totCons) },
      { label: 'Scostamento', valore: euro(totCons - totPrev), tono: totCons - totPrev <= 0 ? 'ok' : 'warn' },
    ])
    .aggiungiSezione('Riepilogo Categorie: Preventivo vs Consuntivo')
    .aggiungiTabella({
      colonne: [
        { header: 'Categoria / Capitolo', width: 223 },
        { header: 'Preventivo', width: 100, align: 'right' },
        { header: 'Consuntivo', width: 100, align: 'right' },
        { header: 'Scostamento', width: 100, align: 'right' },
      ],
      righe:
        input.spesePerCategoria.length === 0
          ? []
          : [
              ...input.spesePerCategoria.map((c) => ({
                celle: [
                  c.categoriaNome,
                  euro(c.importoPreventivoCent),
                  euro(c.importoConsuntivoCent),
                  euro(c.importoConsuntivoCent - c.importoPreventivoCent),
                ],
              })),
              {
                celle: ['Totale Spese', euro(totPrev), euro(totCons), euro(totCons - totPrev)],
                sfondo: 'totale' as const,
              },
            ],
      messaggioVuoto: 'Nessuna spesa registrata per categoria.',
    });

  for (const cat of input.spesePerCategoria) {
    pdf.aggiungiSezione(`${cat.categoriaNome} (${cat.movimenti.length} movimenti)`);
    pdf.aggiungiTabella({
      colonne: [
        { header: 'Data', width: 70 },
        { header: 'Descrizione spesa', width: 223 },
        { header: 'Fornitore', width: 110 },
        { header: 'Natura', width: 55 },
        { header: 'Importo', width: 65, align: 'right' },
      ],
      righe: [
        ...cat.movimenti.map((m) => ({
          celle: [
            dataIt(m.data),
            m.descrizione,
            m.fornitoreNome || '-',
            m.tagSpesa === 'STRAORDINARIA' ? 'Straord.' : 'Ord.',
            euro(m.importoCent),
          ],
        })),
        {
          celle: ['', `Subtotale ${cat.categoriaNome}`, '', '', euro(cat.importoConsuntivoCent)],
          sfondo: 'totale' as const,
        },
      ],
    });
  }

  // Foglio 4: Tabellone Riparto & Conguagli
  const totTabOrd = input.tabelloneRiparto.reduce((s, t) => s + t.quotaOrdinariaCent, 0);
  const totTabStra = input.tabelloneRiparto.reduce((s, t) => s + t.quotaStraordinariaCent, 0);
  const totTabCons = input.tabelloneRiparto.reduce((s, t) => s + t.totaleConsuntivoCent, 0);
  const totTabVers = input.tabelloneRiparto.reduce((s, t) => s + t.rateVersateCent, 0);
  const totTabCong = input.tabelloneRiparto.reduce((s, t) => s + t.saldoConguaglioCent, 0);

  pdf
    .nuovoFoglio({
      condominio: input.condominio.nome,
      sottotitolo: sub,
      titoloFoglio: 'Piano di Riparto Consuntivo e Situazione Conguagli',
    })
    .aggiungiSezione('Tabellone Ripartizione e Conguagli per Unita')
    .aggiungiTabella({
      colonne: [
        { header: 'Unita', width: 75 },
        { header: 'Titolare', width: 108 },
        { header: 'Millesimi', width: 52, align: 'right' },
        { header: 'Ord.', width: 56, align: 'right' },
        { header: 'Straord.', width: 56, align: 'right' },
        { header: 'Consuntivo', width: 58, align: 'right' },
        { header: 'Versato', width: 58, align: 'right' },
        { header: 'Conguaglio', width: 60, align: 'right' },
      ],
      righe:
        input.tabelloneRiparto.length === 0
          ? []
          : [
              ...input.tabelloneRiparto.map((t) => ({
                celle: [
                  t.unitaLabel,
                  t.titolareNome,
                  `${t.millesimiGenerali.toFixed(2)} ‰`,
                  euro(t.quotaOrdinariaCent),
                  euro(t.quotaStraordinariaCent),
                  euro(t.totaleConsuntivoCent),
                  euro(t.rateVersateCent),
                  t.saldoConguaglioCent > 0
                    ? `Deb. ${euro(t.saldoConguaglioCent)}`
                    : t.saldoConguaglioCent < 0
                      ? `Cred. ${euro(Math.abs(t.saldoConguaglioCent))}`
                      : euro(0),
                ],
              })),
              {
                celle: [
                  'Totali',
                  `${input.tabelloneRiparto.length} unita`,
                  '',
                  euro(totTabOrd),
                  euro(totTabStra),
                  euro(totTabCons),
                  euro(totTabVers),
                  euro(totTabCong),
                ],
                sfondo: 'totale' as const,
              },
            ],
      messaggioVuoto: 'Nessuna unita immobiliare nel riparto.',
    });

  // Foglio 5: Registro Cronologico di Contabilita
  pdf
    .nuovoFoglio({
      condominio: input.condominio.nome,
      sottotitolo: sub,
      titoloFoglio: 'Registro Cronologico di Contabilita',
    })
    .aggiungiSezione(`Movimenti Cronologici (${input.registroCronologico.length} scritture)`)
    .aggiungiTabella({
      colonne: [
        { header: 'N.', width: 28, align: 'right' },
        { header: 'Data', width: 60 },
        { header: 'Descrizione / Causale', width: 175 },
        { header: 'Categoria', width: 90 },
        { header: 'Mezzo', width: 40 },
        { header: 'Importo', width: 65, align: 'right' },
        { header: 'Saldo Progr.', width: 65, align: 'right' },
      ],
      righe: input.registroCronologico.map((m) => ({
        celle: [
          m.numeroProgressivo ? String(m.numeroProgressivo) : '-',
          dataIt(m.data),
          m.descrizione,
          m.categoria,
          m.mezzo === 'CASSA' ? 'Cassa' : 'C/C',
          `${m.segno} ${euro(m.importoCent)}`,
          euro(m.saldoProgressivoCent),
        ],
      })),
      messaggioVuoto: 'Nessun movimento registrato nell\'esercizio.',
    });

  // Foglio 6: Piano Rate & Morosita
  pdf
    .nuovoFoglio({
      condominio: input.condominio.nome,
      sottotitolo: sub,
      titoloFoglio: 'Piano Rateale, Sintesi Morosita e Approvazione',
    })
    .aggiungiSezione('Piano Rate dell\'Esercizio')
    .aggiungiTabella({
      colonne: [
        { header: 'Rata', width: 35, align: 'right' },
        { header: 'Descrizione', width: 198 },
        { header: 'Scadenza', width: 70 },
        { header: 'Emesso', width: 73, align: 'right' },
        { header: 'Incassato', width: 73, align: 'right' },
        { header: 'Residuo', width: 74, align: 'right' },
      ],
      righe: input.pianoRate.map((rt) => ({
        celle: [
          rt.numeroRata ? String(rt.numeroRata) : '-',
          rt.descrizione,
          dataIt(rt.dataScadenza),
          euro(rt.totaleEmessoCent),
          euro(rt.totaleIncassatoCent),
          euro(rt.residuoCent),
        ],
      })),
      messaggioVuoto: 'Nessun piano rate emesso per l\'esercizio.',
    })
    .aggiungiSezione('Sintesi Morosita Scadute')
    .aggiungiKpiRiga([
      { label: 'Posizioni scadute', valore: String(input.sintesiMorosita.numeroPosizioniScadute) },
      { label: 'Totale scaduto', valore: euro(input.sintesiMorosita.totaleScadutoCent), tono: input.sintesiMorosita.totaleScadutoCent > 0 ? 'err' : 'ok' },
      { label: 'Oltre 180 gg (art. 1129 c.c.)', valore: String(input.sintesiMorosita.posizioniOltre180gg), tono: input.sintesiMorosita.posizioniOltre180gg > 0 ? 'warn' : 'ok' },
    ])
    .aggiungiRiquadroInfo('Sottoscrizione e Approvazione Assembleare', [
      { label: 'Amministratore', valore: input.condominio.amministratoreNome || 'Firma amministratore' },
      { label: 'Delibera', valore: input.esercizio.deliberaApprovazione || 'Da approvare in assemblea' },
      { label: 'Generato il', valore: dataOraGenerazione(input.dataGenerazione) },
    ]);

  return pdf.build();
}

export function generaPdfBinarioEstrattoContoCondomino(
  rawInput: EstrattoContoCondominoPdfInput,
): Uint8Array {
  const input = filtraEstrattoContoPerUnita(rawInput);
  const pdf = new PdfDocumentoA4Builder();
  const periodo = `${dataIt(input.esercizio.dataInizio)} - ${dataIt(input.esercizio.dataFine)}`;
  const sub = `${input.titolare.nome} | ${input.unita.etichetta} | Esercizio ${input.esercizio.anno} (${periodo})`;
  const badgeRiservato = 'RISERVATO AL SOLO CONDOMINO';

  const cong = input.conguaglio;
  const residuoRate = input.bollettiniERate.reduce((s, b) => s + Math.max(0, b.residuoCent), 0);
  const congLabel =
    cong.saldoConguaglioCent > 0
      ? `Debito ${euro(cong.saldoConguaglioCent)}`
      : cong.saldoConguaglioCent < 0
        ? `Credito ${euro(Math.abs(cong.saldoConguaglioCent))}`
        : euro(0);

  // Foglio 1: Posizione personale
  pdf
    .nuovoFoglio({
      condominio: input.condominio.nome,
      sottotitolo: sub,
      titoloFoglio: 'Estratto Conto Individuale del Condomino',
      etichettaRiservato: badgeRiservato,
    })
    .aggiungiRiquadroInfo('Dati Unita e Titolare', [
      { label: 'Condomino', valore: input.titolare.nome },
      { label: 'Unita Immobiliare', valore: input.unita.etichetta },
      { label: 'Periodo titolarita', valore: `${dataIt(input.titolare.periodoDa || input.esercizio.dataInizio)} - ${dataIt(input.titolare.periodoA || input.esercizio.dataFine)}` },
      { label: 'Regolazione conguaglio', valore: etichettaRegolazione(cong.modalitaRegolazione) },
      { label: 'IBAN condominiale', valore: input.condominio.iban || 'Vedi bollettini emessi' },
      { label: 'Amministratore', valore: input.condominio.amministratoreNome || 'Amministrazione' },
    ])
    .aggiungiKpiRiga([
      { label: 'Quota Consuntivo', valore: euro(cong.quotaConsuntivoCent) },
      { label: 'Rate Versate', valore: euro(cong.rateVersateCent), tono: 'ok' },
      { label: 'Saldo Conguaglio', valore: congLabel, tono: cong.saldoConguaglioCent > 0 ? 'err' : cong.saldoConguaglioCent < 0 ? 'ok' : 'navy' },
      { label: 'Residuo Bollettini', valore: euro(residuoRate), tono: residuoRate > 0 ? 'warn' : 'ok' },
    ])
    .aggiungiSezione('Quote Millesimali della Tua Unita')
    .aggiungiTabella({
      colonne: [
        { header: 'Tabella Millesimale', width: 263 },
        { header: 'Tipologia', width: 150 },
        { header: 'Millesimi', width: 110, align: 'right' },
      ],
      righe: input.quoteMillesimali.map((q) => ({
        celle: [q.tabellaNome, q.tipoTabella || 'PROPRIETA', `${q.millesimi.toFixed(3)} ‰`],
      })),
      messaggioVuoto: 'Nessuna tabella millesimale associata.',
    })
    .aggiungiSezione('Comunicazione Riservata')
    .aggiungiParagrafo(
      input.notaAmministratore?.trim() ||
        `Gentile ${input.titolare.nome}, questo documento riepiloga esclusivamente le spese ripartite, le rate e i versamenti della Sua unita (${input.unita.etichetta}) per l'esercizio ${input.esercizio.anno}.`,
      { fontSize: 9 },
    );

  // Foglio 2: Dettaglio spese ripartite sull'unita
  const totRiparti = input.ripartiSpese.reduce((s, r) => s + r.quotaPersonaleCent, 0);
  pdf
    .nuovoFoglio({
      condominio: input.condominio.nome,
      sottotitolo: sub,
      titoloFoglio: 'Dettaglio Spese Ripartite sulla Tua Unita',
      etichettaRiservato: badgeRiservato,
    })
    .aggiungiSezione(`Voci di Spesa a Carico (${input.ripartiSpese.length} voci)`)
    .aggiungiTabella({
      colonne: [
        { header: 'Data', width: 58 },
        { header: 'Categoria', width: 85 },
        { header: 'Descrizione spesa', width: 165 },
        { header: 'Tabella', width: 70 },
        { header: 'Tot. Cond.', width: 55, align: 'right' },
        { header: 'Mill.', width: 35, align: 'right' },
        { header: 'Tua Quota', width: 55, align: 'right' },
      ],
      righe:
        input.ripartiSpese.length === 0
          ? []
          : [
              ...input.ripartiSpese.map((r) => ({
                celle: [
                  dataIt(r.data),
                  r.categoria,
                  r.descrizione,
                  r.tabellaNome,
                  euro(r.totaleSpesaCondominioCent),
                  r.valoreMillesimale.toFixed(1),
                  euro(r.quotaPersonaleCent),
                ],
              })),
              {
                celle: ['', '', `Totale spese ripartite su ${input.unita.etichetta}`, '', '', '', euro(totRiparti)],
                sfondo: 'totale' as const,
              },
            ],
      messaggioVuoto: 'Nessuna spesa ripartita per questa unita nell\'esercizio selezionato.',
    });

  // Foglio 3: Estratto conto rate e versamenti
  const totDovuto = input.bollettiniERate.reduce((s, b) => s + b.importoDovutoCent, 0);
  const totVersato = input.bollettiniERate.reduce((s, b) => s + b.importoVersatoCent, 0);
  pdf
    .nuovoFoglio({
      condominio: input.condominio.nome,
      sottotitolo: sub,
      titoloFoglio: 'Estratto Conto Rate, Bollettini e Versamenti',
      etichettaRiservato: badgeRiservato,
    })
    .aggiungiSezione(`Situazione Rate e Bollettini (${input.bollettiniERate.length} voci)`)
    .aggiungiTabella({
      colonne: [
        { header: 'Tipo', width: 52 },
        { header: 'Descrizione', width: 161 },
        { header: 'Scadenza', width: 65 },
        { header: 'Dovuto', width: 62, align: 'right' },
        { header: 'Versato', width: 62, align: 'right' },
        { header: 'Residuo', width: 62, align: 'right' },
        { header: 'Stato', width: 59 },
      ],
      righe:
        input.bollettiniERate.length === 0
          ? []
          : [
              ...input.bollettiniERate.map((b) => ({
                celle: [
                  b.tipo === 'BOLLETTINO' ? 'Boll.' : 'Rata',
                  b.descrizione,
                  dataIt(b.dataScadenza),
                  euro(b.importoDovutoCent),
                  euro(b.importoVersatoCent),
                  euro(b.residuoCent),
                  b.stato,
                ],
              })),
              {
                celle: [
                  '',
                  'Totali rate e bollettini',
                  '',
                  euro(totDovuto),
                  euro(totVersato),
                  euro(residuoRate),
                  '',
                ],
                sfondo: 'totale' as const,
              },
            ],
      messaggioVuoto: 'Nessuna rata o bollettino emesso per questa unita.',
    })
    .aggiungiRiquadroInfo('Riservatezza e Riferimenti', [
      { label: 'Destinatario unico', valore: `${input.titolare.nome} (${input.unita.etichetta})` },
      { label: 'Amministratore', valore: input.condominio.amministratoreNome || 'Amministrazione Condominio' },
      { label: 'Generato il', valore: dataOraGenerazione(input.dataGenerazione) },
    ]);

  return pdf.build();
}
