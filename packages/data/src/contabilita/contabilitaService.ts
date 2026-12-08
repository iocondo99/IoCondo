import type { TypedSupabaseClient } from '@iocondo/supabase-client';
import type {
  IAnagraficaUnita,
  IAuditLog,
  IBollettino,
  IBollettinoRiga,
  IConguaglioUnita,
  IEsercizioContabile,
  IFondo,
  IGestioneEsercizio,
  IMovimentoContabile,
  IMovimentoFondo,
  IPagamentoRata,
  IPreventivo,
  IPreventivoVoce,
  IQuotaMillesimale,
  IRataDettaglio,
  IRataTestata,
  IRiconciliazioneLog,
  IRipartoSpesa,
  ISaldoPregresso,
  IScadenziarioRecuperoCredito,
  ISoggettoContabile,
  ITabellaMillesimale,
  ITransazioneBancaria,
  IVoceSpesaCatalogo,
  Json,
  TablesInsert,
  TablesUpdate,
} from '@iocondo/shared-types';

interface RisultatoSupabase<T> {
  data: T;
  error: { message: string; code?: string; details?: string } | null;
}

function unwrap<T>(res: RisultatoSupabase<T>): NonNullable<T> {
  if (res.error) {
    throw new Error(res.error.message || 'Errore query Supabase');
  }
  if (res.data === null || res.data === undefined) {
    throw new Error('Nessun dato restituito dalla query Supabase');
  }
  return res.data;
}

function assertOk(res: { error: { message: string } | null }): void {
  if (res.error) {
    throw new Error(res.error.message || 'Errore operazione Supabase');
  }
}
import {
  assertQuadraturaMillesimi,
  calcolaGiorniInclusivi,
  centsToEuro,
  normalizzaCentesimi,
  VERSIONE_MOTORE_CALCOLO,
  type Centesimi,
  type CentesimiInput,
  type ConsumoUnitaInput,
  type PeriodoTitolaritaInput,
  type StimeMancantiMapOrArray,
} from './contabilitaLogic.ts';
import {
  bloccaCancellazioneMovimento,
  calcolaEValidaFatturaFornitore,
  calcolaMenuChiPaga,
  creaScritturaStorno,
  ErroreModificaEconomicaVietata,
  ordinaRegistroCronologico,
  rilevaRitardoRegistrazione,
  risolviTagSpesaConTraccia,
  validaEccezioneContoCorrente,
  validaGiustificativoAllegato,
  validaModificaMovimento,
  verificaCompletezzaGiustificativiEsercizio,
  VOCI_SPESA_CATALOGO_DEFAULT,
  type AttoDerogaTipo,
  type CriterioChiPaga,
  type DerogaPersonalizzataInput,
  type RisultatoFatturaFornitore,
  type RisultatoMenuChiPaga,
  type RisultatoRitardoRegistrazione,
  type RisultatoValidazioneEccezioneCc,
  type RisultatoValidazioneGiustificativo,
  type StatoApprovazioneTabella,
  type StatoSpesa,
  type TabellaMillesimalePerRiparto,
  type TagSpesa,
  type TipoTabellaMillesimale,
  type UnitaCondominioRiparto,
} from './registroContabileLogic.ts';
import {
  approvaPreventivo as approvaPreventivoLogic,
  assertEmissioneRateConsentita,
  assertModificaBollettinoConsentita,
  assertPreventivoModificabile,
  calcolaTotalePreventivoDaVoci,
  creaNuovaVersionePreventivo as creaNuovaVersionePreventivoLogic,
  emettiBollettino as emettiBollettinoLogic,
  generaPianoRate,
  generaPianoRateSpesaStraordinaria,
  preparaBollettiniConguaglio,
  preparaNotificheBollettinoEmesso,
  rettificaBollettinoEmesso as rettificaBollettinoEmessoLogic,
  ripartisciTotaleSuRigheBollettino,
  verificaBollettino as verificaBollettinoLogic,
  type ControlliPreEmissioneInput,
  type EventoAuditContabile,
  type GeneraPianoRateOutput,
  type GeneraPianoRateSpesaStraordinariaOutput,
  type IncassoBollettinoInput,
  type OverridePreventivoNonApprovatoInput,
  type RettificaBollettinoEmessoOutput,
  type RigaControlloBollettinoInput,
  type RisultatoControlliPreEmissione,
  type ScadenzaRataInput,
  type StatoBollettino,
  type StatoPreventivo,
  type TipoGestioneEsercizio,
  type UnitaPianoRateInput,
  type VocePreventivoInput,
} from './bollettiniLogic.ts';
import {
  analizzaMorositaCondominio as analizzaMorositaCondominioLogic,
  calcolaConguagliSenzaRedistribuzioneMorosi as calcolaConguagliSenzaRedistribuzioneMorosiLogic,
  creaVoceScadenziarioRecupero as creaVoceScadenziarioRecuperoLogic,
  generaElencoMorosiPerCreditori as generaElencoMorosiPerCreditoriLogic,
  imputaIncasso as imputaIncassoLogic,
  stornaIncassoRespinto as stornaIncassoRespintoLogic,
  transitaStatoRecuperoCredito as transitaStatoRecuperoCreditoLogic,
  type AnalisiMorositaCondominioOutput,
  type AnagraficaMorosoArt63Input,
  type CreditoMorositaInput,
  type CriterioDecorrenzaRecuperoMesi,
  type CriterioEsigibilitaRatePreventivo,
  type DebitoImputabileInput,
  type ElencoMorosiArt63Output,
  type ImputazioneManualeInput,
  type ImputazionePrecedenteDaStornareInput,
  type MetodoPagamentoIncasso,
  type OrdineImputazioneIncassoInput,
  type PosizioneUnitaPerConguaglioNoMorositaInput,
  type RisultatoConguaglioSenzaRedistribuzioneMorosi,
  type RisultatoImputazioneIncasso,
  type RisultatoStornoIncassoRespinto,
  type StatoRecuperoCreditoInput,
  type VoceScadenziarioRecuperoValutata,
} from './morositaLogic.ts';
import {
  registraSubentroCompravendita as registraSubentroCompravenditaLogic,
  type DebitoSubentroInput,
  type RataSubentroInput,
  type RegistraSubentroCompravenditaInput,
  type RisultatoSubentroCompravendita,
} from './subentriLogic.ts';
import {
  calcolaRipartoLocatoreConduttoreVoce as calcolaRipartoLocatoreConduttoreVoceLogic,
  calcolaRipartoTripartitoUnitaVoce as calcolaRipartoTripartitoUnitaVoceLogic,
  calcolaRipartoUsufruttuarioNudoProprietarioVoce as calcolaRipartoUsufruttuarioNudoProprietarioVoceLogic,
  calcolaScadenzaPagamentoInquilino as calcolaScadenzaPagamentoInquilinoLogic,
  calcolaSubentroInquilinoVoce as calcolaSubentroInquilinoVoceLogic,
  generaProspettoInquilino as generaProspettoInquilinoLogic,
  type CalcolaRipartoLocatoreConduttoreVoceInput,
  type CalcolaRipartoUsufruttoInput,
  type GeneraProspettoInquilinoInput,
  type PeriodoConduttoreInput,
  type ProspettoInquilinoOutput,
  type RegolaUsufruttoCustomUnita,
  type RisultatoRipartoLocatoreConduttoreVoce,
  type RisultatoRipartoUsufrutto,
  type RisultatoSubentroInquilinoVoce,
  type SubentroInquilinoVoceInput,
  type TabellaOneriCustomMap,
  type VoceSpesaPerProspettoInquilinoInput,
} from './oneriAccessoriLogic.ts';
import {
  assertFondoSpecialeCostituitoPerRateStraordinarie as assertFondoSpecialeCostituitoPerRateStraordinarieLogic,
  calcolaSaldoEMovimentiFondo as calcolaSaldoEMovimentiFondoLogic,
  creaFondo as creaFondoLogic,
  riconciliaFondiConContoUnico as riconciliaFondiConContoUnicoLogic,
  validaERegistraMovimentoFondo as validaERegistraMovimentoFondoLogic,
  validaFondoSpecialePerEmissioneRateStraordinarie as validaFondoSpecialePerEmissioneRateStraordinarieLogic,
  type CreaFondoInput,
  type RisultatoRiconciliazioneFondiContoUnico,
  type RisultatoSaldoFondo,
  type RisultatoValidazioneFondoSpecialeRate,
  type ScaglioneSalFondoInput,
  type SegnoMovimentoFondo,
  type StatoFondo,
  type TipoFondo,
} from './fondiLogic.ts';
import {
  assertRendicontoModificabile,
  calcolaConguagliEsercizio as calcolaConguagliEsercizioLogic,
  calcolaScadenzaApprovazioneRendiconto,
  costruisciRiepilogoFinanziario as costruisciRiepilogoFinanziarioLogic,
  pianificaRegolazioneConguaglio as pianificaRegolazioneConguaglioLogic,
  precompilaNotaSintetica as precompilaNotaSinteticaLogic,
  preparaApprovazioneRendiconto as preparaApprovazioneRendicontoLogic,
  preparaChiusuraEsercizio as preparaChiusuraEsercizioLogic,
  preparaRettificaRendiconto as preparaRettificaRendicontoLogic,
  riconciliaCassaCompetenza as riconciliaCassaCompetenzaLogic,
  validaCompletezzaRendiconto as validaCompletezzaRendicontoLogic,
  valutaPromemoriaApprovazioneRendiconto as valutaPromemoriaApprovazioneRendicontoLogic,
  type ChiusuraEsercizioPreparata,
  type MovimentoCassaCompetenzaInput,
  type PromemoriaApprovazioneRendiconto,
  type RegolazioneConguaglioPianificata,
  type RiconciliazioneCassaCompetenza,
  type RisultatoCompletezzaRendiconto,
  type RisultatoConguagliEsercizio,
  type RiepilogoFinanziario,
  type ScelteRegolazioneConguaglio,
  type StatoRendiconto,
} from './rendicontoLogic.ts';
import {
  filtraEstrattoContoPerUnita,
  generaPdfBinarioEstrattoContoCondomino,
  generaPdfBinarioRendicontoGenerale,
  nomeFileEstrattoContoCondomino,
  nomeFileRendicontoGenerale,
  type BollettinoRataIndividualePdf,
  type CategoriaSpesaPdfGruppo,
  type CondominioPdfInfo,
  type EsercizioPdfInfo,
  type EstrattoContoCondominoPdfInput,
  type QuotaMillesimaleUnitaPdf,
  type RataPianoPdfVoce,
  type RendicontoGeneralePdfInput,
  type RigaTabelloneRipartoPdf,
  type RipartoSpesaIndividualePdf,
  type VoceRegistroCronologicoPdf,
} from './contabilitaPdfLogic.ts';
import { BUCKET_DOCUMENTI_CONDOMINIO } from '../documenti/documentiLogic.ts';
import { isEmailValida } from '../email/codaEmailLogic.ts';

export interface ChiudiEsercizioServiceInput {
  condominioId: string;
  esercizioId: string;
  dataChiusuraEffettiva?: string;
  autoreId?: string | null;
}

export interface RedigiRendicontoServiceInput {
  condominioId: string;
  esercizioId: string;
  /** Testo della nota sintetica (RC-K4); se omesso si mantiene quella già salvata. La bozza precompilata è solo restituita, mai salvata. */
  notaSintetica?: string | null;
  saldoInizialeContoCent?: CentesimiInput;
  saldoInizialeCassaCent?: CentesimiInput;
  saldoFinaleContoDichiaratoCent?: CentesimiInput | null;
  saldoFinaleCassaDichiaratoCent?: CentesimiInput | null;
  autoreId?: string | null;
}

export interface RedigiRendicontoServiceOutput {
  esercizio: IEsercizioContabile;
  riepilogo: RiepilogoFinanziario;
  riconciliazione: RiconciliazioneCassaCompetenza;
  completezza: RisultatoCompletezzaRendiconto;
  notaPrecompilata: string;
}

export interface ApprovaRendicontoServiceInput {
  condominioId: string;
  esercizioId: string;
  dataAssemblea: string;
  deliberaApprovazione: string;
  autoreId?: string | null;
}

export interface ApprovaRendicontoServiceOutput {
  esercizio: IEsercizioContabile;
  tardiva: boolean;
  giorniRitardo: number;
  auditLog: IAuditLog | null;
}

export interface RettificaRendicontoServiceInput {
  condominioId: string;
  esercizioId: string;
  motivo: string;
  autoreId?: string | null;
}

export interface CalcolaConguagliServiceInput {
  condominioId: string;
  esercizioId: string;
  autoreId?: string | null;
}

export interface CalcolaConguagliServiceOutput {
  conguagli: IConguaglioUnita[];
  risultato: RisultatoConguagliEsercizio;
}

export interface RegolaConguaglioServiceInput {
  condominioId: string;
  conguaglioId: string;
  scelta: ScelteRegolazioneConguaglio;
  /** Prima rata dell'esercizio successivo (`rate_dettaglio.id`), obbligatoria per la compensazione. */
  primaRataSuccessivaId?: string | null;
  autoreId?: string | null;
}

export interface RegolaConguaglioServiceOutput {
  conguaglio: IConguaglioUnita;
  regolazione: RegolazioneConguaglioPianificata;
  auditLog: IAuditLog | null;
}

export interface PromemoriaApprovazioneEsercizioView {
  esercizioId: string;
  anno: number;
  promemoria: PromemoriaApprovazioneRendiconto;
}

export interface FiltriRegistroContabile {
  esercizioId?: string;
  gestioneId?: string;
  statoSpesa?: StatoSpesa;
  soloEccezioniFuoriConto?: boolean;
  soloIncompleti?: boolean;
  soloInRitardo?: boolean;
  direzione?: 'asc' | 'desc';
}

export interface RigaRegistroContabileView {
  movimento: IMovimentoContabile;
  ritardoRegistrazione: RisultatoRitardoRegistrazione;
  giustificativo: RisultatoValidazioneGiustificativo;
  inElencoControlloFuoriConto: boolean;
}

export interface RegistraMovimentoInput {
  condominioId: string;
  esercizioId: string;
  gestioneId?: string | null;
  voceSpesaId?: string | null;
  sottocontoId?: string | null;
  fornitoreId?: string | null;
  dataMovimento: string;
  dataRegistrazione?: string;
  importoCent: CentesimiInput;
  segno: '+' | '-';
  descrizione: string;
  docAllegatoId?: string | null;
  improntaFileGiustificativo?: string | null;
  contenutoFileGiustificativo?: string | Uint8Array | null;
  tipoMimeGiustificativo?: string | null;
  eccezioneContoCorrente?: boolean;
  motivoEccezioneCc?: string | null;
  tagSpesa?: TagSpesa;
  competenzaDa?: string | null;
  competenzaA?: string | null;
  numeroProgressivo?: number | null;
  fondoId?: string | null;
  deliberaRiferimento?: string | null;
  salvaComeBozza?: boolean;
  autoreId?: string | null;
}

export interface RegistraMovimentoOutput {
  movimento: IMovimentoContabile;
  ritardoRegistrazione: RisultatoRitardoRegistrazione;
  giustificativo: RisultatoValidazioneGiustificativo;
  eccezioneCc: RisultatoValidazioneEccezioneCc;
  avvisi: string[];
}

export interface AggiornaMovimentoInput {
  descrizione?: string;
  docAllegatoId?: string | null;
  improntaFileGiustificativo?: string | null;
  contenutoFileGiustificativo?: string | Uint8Array | null;
  tipoMimeGiustificativo?: string | null;
  numeroFattura?: string | null;
  dataScadenzaFattura?: string | null;
  deliberaRiferimento?: string | null;
  motivoEccezioneCc?: string | null;
  [chiave: string]: unknown;
}

export interface StornaMovimentoInput {
  movimentoId: string;
  condominioId: string;
  motivoStorno: string;
  dataStorno?: string;
  dataRegistrazioneStorno?: string;
  autoreId?: string | null;
}

export interface StornaMovimentoOutput {
  movimentoOriginaleAggiornato: IMovimentoContabile;
  scritturaStorno: IMovimentoContabile;
  saldoNettoCent: 0;
}

export interface RegistraFatturaFornitoreServiceInput {
  condominioId: string;
  esercizioId: string;
  gestioneId?: string | null;
  voceSpesaId?: string | null;
  sottocontoId?: string | null;
  fornitoreId: string;
  codiceFiscaleFornitore?: string | null;
  partitaIvaFornitore?: string | null;
  numeroFattura: string;
  dataFattura: string;
  dataRegistrazione?: string;
  dataScadenzaFattura?: string | null;
  competenzaDa: string;
  competenzaA: string;
  imponibileCent: CentesimiInput;
  ivaCent?: CentesimiInput;
  aliquotaIvaPerc?: number;
  ritenutaAccontoCent?: CentesimiInput;
  ritenutaAliquotaPerc?: number | null;
  totaleFatturaCent?: CentesimiInput;
  descrizione?: string;
  tagSpesa?: TagSpesa;
  docAllegatoId?: string | null;
  improntaFileGiustificativo?: string | null;
  contenutoFileGiustificativo?: string | Uint8Array | null;
  tipoMimeGiustificativo?: string | null;
  eccezioneContoCorrente?: boolean;
  motivoEccezioneCc?: string | null;
  numeroProgressivo?: number | null;
  salvaComeBozza?: boolean;
  autoreId?: string | null;
}

export interface RegistraFatturaFornitoreOutput {
  movimento: IMovimentoContabile;
  fattura: RisultatoFatturaFornitore;
  ritardoRegistrazione: RisultatoRitardoRegistrazione;
  giustificativo: RisultatoValidazioneGiustificativo;
  avvisi: string[];
}

export interface RegistraSpesaConRipartoInput {
  condominioId: string;
  esercizioId: string;
  gestioneId?: string | null;
  voceSpesaId?: string | null;
  sottocontoId?: string | null;
  fornitoreId?: string | null;
  dataMovimento: string;
  dataRegistrazione?: string;
  importoCent: CentesimiInput;
  descrizione: string;
  /** Tag obbligatorio `ORDINARIA` o `STRAORDINARIA` (o risolto dal default della voce di catalogo, RC-C1). */
  tagSpesa?: TagSpesa;
  motivoCambioTag?: string | null;
  competenzaDa: string;
  competenzaA: string;
  chiPaga?: CriterioChiPaga;
  tabellaMillesimaleId?: string | null;
  palazzoId?: string | null;
  scalaColonnaId?: string | null;
  personalizzato?: DerogaPersonalizzataInput | null;
  consumi?: {
    consumiUnita: readonly ConsumoUnitaInput[];
    stimeMancanti?: StimeMancantiMapOrArray;
  } | null;
  docAllegatoId?: string | null;
  improntaFileGiustificativo?: string | null;
  contenutoFileGiustificativo?: string | Uint8Array | null;
  tipoMimeGiustificativo?: string | null;
  eccezioneContoCorrente?: boolean;
  motivoEccezioneCc?: string | null;
  deliberaRiferimento?: string | null;
  fondoId?: string | null;
  imponibileCent?: CentesimiInput | null;
  ivaCent?: CentesimiInput | null;
  ritenutaAccontoCent?: CentesimiInput | null;
  ritenutaAliquotaPerc?: number | null;
  numeroFattura?: string | null;
  dataScadenzaFattura?: string | null;
  quotaInquilinoPerc?: number;
  isAPeriodo?: boolean;
  periodiTitolaritaPerUnita?: Readonly<Record<string, readonly PeriodoTitolaritaInput[]>>;
  /** Dati opzionali già in memoria (se omessi vengono caricati da Supabase). */
  unitaCondominio?: readonly UnitaCondominioRiparto[];
  tabellaMillesimale?: TabellaMillesimalePerRiparto | null;
  salvaComeBozza?: boolean;
  numeroProgressivo?: number | null;
  autoreId?: string | null;
}

export interface RegistraSpesaConRipartoOutput {
  movimento: IMovimentoContabile;
  riparti: IRipartoSpesa[];
  risultatoRiparto: RisultatoMenuChiPaga;
  ritardoRegistrazione: RisultatoRitardoRegistrazione;
  giustificativo: RisultatoValidazioneGiustificativo;
  eccezioneCc: RisultatoValidazioneEccezioneCc;
  avvisi: string[];
}

export interface CreaRevisioneTabellaInput {
  condominioId: string;
  tabellaPrecedenteId: string;
  validaDa: string;
  statoApprovazione?: StatoApprovazioneTabella;
  dataApprovazione?: string | null;
  deliberaRiferimento?: string | null;
  totaleAtteso?: number;
  quote: ReadonlyArray<{ unitaId: string; valoreMillesimale: number }>;
  autoreId?: string | null;
}

// ============================================================================
// INTERFACCE SEZIONE 6: PREVENTIVI, PIANO RATE, BOLLETTINI E AUDIT LOG
// ============================================================================

export interface CreaPreventivoServiceInput {
  condominioId: string;
  esercizioId: string;
  gestioneId?: string | null;
  versione?: number;
  precedenteId?: string | null;
  note?: string | null;
  voci: readonly VocePreventivoInput[];
  totalePrevistoCent?: CentesimiInput;
  autoreId?: string | null;
}

export interface CreaPreventivoServiceOutput {
  preventivo: IPreventivo;
  voci: IPreventivoVoce[];
}

export interface ApprovaPreventivoServiceInput {
  preventivoId: string;
  condominioId: string;
  /** Data dell'assemblea che approva il preventivo (`YYYY-MM-DD`, obbligatoria per RC-D2). */
  dataAssemblea: string;
  /** Riferimento testuale alla delibera assembleare (obbligatorio per RC-D2). */
  deliberaRiferimento: string;
  autoreId?: string | null;
}

export interface ApprovaPreventivoServiceOutput {
  preventivoApprovato: IPreventivo;
  preventivoSuperato: IPreventivo | null;
  auditLog: IAuditLog | null;
}

export interface CreaNuovaVersionePreventivoServiceInput {
  preventivoPrecedenteId: string;
  condominioId: string;
  voci?: readonly VocePreventivoInput[];
  nuovoTotalePrevistoCent?: CentesimiInput;
  note?: string | null;
  approvaSubito?: boolean;
  dataAssemblea?: string | null;
  deliberaRiferimento?: string | null;
  autoreId?: string | null;
}

export interface CreaNuovaVersionePreventivoServiceOutput {
  nuovoPreventivo: IPreventivo;
  voci: IPreventivoVoce[];
  preventivoPrecedente: IPreventivo;
  auditLog: IAuditLog | null;
}

export interface GeneraPianoRateServiceInput {
  condominioId: string;
  esercizioId: string;
  preventivoId: string;
  gestioneId?: string | null;
  gestioneNome?: string | null;
  tipoGestione?: TipoGestioneEsercizio;
  annoBollettini?: number;
  primoProgressivoBollettino?: number;
  tabellaMillesimaleId?: string | null;
  /** Scadenze e percentuali/importi delle rate (default: 4 rate trimestrali al 25%). */
  scadenzeRate: readonly ScadenzaRataInput[];
  /** Override esplicito per emettere rate da preventivo non ancora approvato (RC-D4, T16). */
  overridePreventivoNonApprovato?: OverridePreventivoNonApprovatoInput | null;
  emessaConOverride?: boolean;
  motivoOverride?: string | null;
  deliberaOverride?: string | null;
  /** Verifica fondo speciale obbligatorio per lavori straordinari (RC-J2, T7). */
  importoLavoriStraordinariCent?: CentesimiInput | null;
  fondoSpecialeCostituito?: boolean;
  importoFondoSpecialeCent?: CentesimiInput | null;
  /** Se fornite in memoria, evita una query alle tabelle anagrafiche/millesimali. */
  unita?: readonly UnitaPianoRateInput[];
  vociPreventivo?: readonly VocePreventivoInput[];
  ibanAccredito?: string | null;
  pubblicaSubitoRate?: boolean;
  autoreId?: string | null;
}

export interface GeneraPianoRateServiceOutput {
  pianoCalcolato: GeneraPianoRateOutput;
  rateTestata: IRataTestata[];
  rateDettaglio: IRataDettaglio[];
  bollettiniBozza: Array<{
    bollettino: IBollettino;
    righe: IBollettinoRiga[];
  }>;
  auditLogOverride: IAuditLog | null;
  avvisi: string[];
}

export interface GeneraBollettiniSpesaStraordinariaServiceInput {
  condominioId: string;
  esercizioId: string;
  titoloSpesa: string;
  importoTotaleCent: CentesimiInput;
  tabellaMillesimaleId?: string | null;
  movimentoId?: string | null;
  deliberaRiferimento?: string | null;
  dataDelibera?: string | null;
  /** `'SEPARATO'` (default: crea bollettini dedicati) o `'ACCORPA_IN_RATA'` (aggiunge la quota straordinaria dentro i bollettini in bozza della rata scelta). */
  modalitaBollettino?: 'SEPARATO' | 'ACCORPA_IN_RATA';
  rataTestataTargetId?: string | null;
  scadenzeRate?: readonly ScadenzaRataInput[];
  dataScadenzaDefault?: string;
  annoBollettini?: number;
  primoProgressivoBollettino?: number;
  unita?: readonly UnitaPianoRateInput[];
  quoteEsplicitePerUnita?: ReadonlyArray<{ unitaId: string; quotaTotaleCent: CentesimiInput }>;
  ibanAccredito?: string | null;
  pubblicaSubitoRate?: boolean;
  autoreId?: string | null;
}

export interface GeneraBollettiniSpesaStraordinariaServiceOutput {
  gestione: IGestioneEsercizio;
  pianoCalcolato: GeneraPianoRateSpesaStraordinariaOutput;
  rateTestata: IRataTestata[];
  rateDettaglio: IRataDettaglio[];
  bollettiniBozza: Array<{
    bollettino: IBollettino;
    righe: IBollettinoRiga[];
  }>;
  bollettiniAggiornati?: Array<{
    bollettino: IBollettino;
    righeAggiunte: IBollettinoRiga[];
  }>;
}

export interface GeneraBollettiniConguaglioServiceInput {
  condominioId: string;
  esercizioId: string;
  dataScadenza: string;
  conguaglioIds?: readonly string[];
  titolo?: string | null;
  ibanAccredito?: string | null;
  pubblicaSubitoRate?: boolean;
  autoreId?: string | null;
}

export interface GeneraBollettiniConguaglioServiceOutput {
  rateTestata: IRataTestata;
  rateDettaglio: IRataDettaglio[];
  bollettiniBozza: Array<{
    bollettino: IBollettino;
    righe: IBollettinoRiga[];
  }>;
  conguagliAggiornati: IConguaglioUnita[];
}

export interface RiportaConguaglioNuovoEsercizioServiceInput {
  conguaglioId: string;
  condominioId: string;
  esercizioDestinazioneId?: string | null;
  autoreId?: string | null;
}

export interface RiportaConguaglioNuovoEsercizioServiceOutput {
  conguaglio: IConguaglioUnita;
  saldoPregresso: ISaldoPregresso | null;
}

export interface CreaBollettinoBozzaServiceInput {
  condominioId: string;
  esercizioId: string;
  anno: number;
  numeroProgressivo?: number;
  destinatarioUtenteId?: string | null;
  destinatarioSoggettoId?: string | null;
  intestazioneDestinatario: string;
  dataScadenza: string;
  ibanAccredito?: string | null;
  causaleVersamento?: string | null;
  righe: ReadonlyArray<{
    rataDettaglioId?: string | null;
    unitaId: string;
    gestioneId?: string | null;
    descrizione: string;
    importoCent: CentesimiInput;
    dataScadenza?: string;
  }>;
  autoreId?: string | null;
}

export interface VerificaBollettinoServiceInput {
  bollettinoId: string;
  condominioId: string;
  contestoControlli?: Omit<ControlliPreEmissioneInput, 'bollettino'>;
}

export interface VerificaBollettinoServiceOutput {
  bollettino: IBollettino;
  righe: IBollettinoRiga[];
  esitoControlli: RisultatoControlliPreEmissione;
}

export interface EmettiBollettinoServiceInput {
  bollettinoId: string;
  condominioId: string;
  confermaEsplicitaAdmin: boolean;
  confermatoDa: string;
  dataEmissione?: string;
}

export interface EmettiBollettinoServiceOutput {
  bollettino: IBollettino;
  auditLog: IAuditLog | null;
}

export interface RettificaBollettinoEmessoServiceInput {
  bollettinoOriginaleId: string;
  condominioId: string;
  nuovoNumeroProgressivo?: number;
  nuovoTotaleCent?: CentesimiInput;
  nuoveRighe?: ReadonlyArray<{
    rataDettaglioId?: string | null;
    unitaId: string;
    gestioneId?: string | null;
    descrizione: string;
    importoCent: CentesimiInput;
    dataScadenza?: string;
  }>;
  motivoRettifica: string;
  incassiGiaRegistrati?: readonly IncassoBollettinoInput[];
  importoGiaIncassatoCent?: CentesimiInput;
  statoOriginalePostRettifica?: 'ANNULLATO' | 'RETTIFICATO';
  nuovaDataScadenza?: string;
  dataEmissioneNuovo?: string;
  autoreId?: string | null;
}

export interface RettificaBollettinoEmessoServiceOutput {
  bollettinoOriginaleAnnullato: IBollettino;
  nuovoBollettino: IBollettino;
  nuoveRighe: IBollettinoRiga[];
  esitoRettifica: RettificaBollettinoEmessoOutput;
  auditLog: IAuditLog | null;
}

// ============================================================================
// INTERFACCE SEZIONE 6 (RC-F1..F4) E SEZIONE 7 (RC-G1..G5, RC-H1..H6):
// INCASSI, STORNI, MOROSITA', SCADENZIARIO RECUPERO E SUBENTRI
// ============================================================================

export interface RegistraEImputaIncassoServiceInput {
  condominioId: string;
  dataValuta: string;
  importoIncassoCent: CentesimiInput;
  contoAccredito?: string | null;
  riferimentoCro?: string | null;
  causale?: string | null;
  metodo?: MetodoPagamentoIncasso;
  debitoreUtenteId?: string | null;
  debitoreSoggettoId?: string | null;
  debitoreNome?: string | null;
  unitaId?: string | null;
  pagatoreNome: string;
  pagatoreUtenteId?: string | null;
  pagatoreSoggettoId?: string | null;
  pagatoreRelazione?: 'PROPRIETARIO' | 'CONDUTTORE' | 'FAMILIARE' | 'TERZO' | null;
  isPagamentoDaTerzo?: boolean;
  ordineImputazione?: OrdineImputazioneIncassoInput;
  /** Se passati in memoria evita query di caricamento dei debiti aperti. */
  debiti?: readonly DebitoImputabileInput[];
  imputazioniManuali?: readonly ImputazioneManualeInput[];
  completaEccedenzaManualeConFifo?: boolean;
  autoreId?: string | null;
}

export interface RegistraEImputaIncassoServiceOutput {
  transazioneBancaria: ITransazioneBancaria;
  pagamentiRate: IPagamentoRata[];
  riconciliazioniLog: IRiconciliazioneLog[];
  rateAggiornate: IRataDettaglio[];
  bollettiniAggiornati: IBollettino[];
  saldiPregressiAggiornati: ISaldoPregresso[];
  esitoImputazione: RisultatoImputazioneIncasso;
  auditLog: IAuditLog | null;
}

export interface StornaIncassoRespintoServiceInput {
  incassoOriginaleId: string;
  condominioId: string;
  dataStorno?: string;
  motivoStorno: string;
  importoOriginaleCent?: CentesimiInput;
  dataValutaOriginale?: string;
  pagatoreNome?: string | null;
  riferimentoCroOriginale?: string | null;
  giustificazioniImputazione?: readonly ImputazionePrecedenteDaStornareInput[];
  autoreId?: string | null;
}

export interface StornaIncassoRespintoServiceOutput {
  transazioneStorno: ITransazioneBancaria;
  rateRiaperte: IRataDettaglio[];
  bollettiniAggiornati: IBollettino[];
  saldiPregressiRiaperti: ISaldoPregresso[];
  esitoStorno: RisultatoStornoIncassoRespinto;
  auditLog: IAuditLog | null;
}

export interface AnalizzaMorositaServiceInput {
  condominioId: string;
  dataRiferimento?: string;
  esercizioId?: string;
  criterioEsigibilitaRatePreventivo?: CriterioEsigibilitaRatePreventivo;
  crediti?: readonly CreditoMorositaInput[];
}

export interface CreaVoceScadenziarioRecuperoServiceInput {
  condominioId: string;
  esercizioId: string;
  unitaId: string;
  utenteId?: string | null;
  soggettoId?: string | null;
  rataDettaglioId?: string | null;
  saldoPregressoId?: string | null;
  importoEsigibileCent: CentesimiInput;
  dataEsigibilita: string;
  dataChiusuraEsercizio: string;
  dataApprovazioneRendiconto?: string | null;
  decorrenza?: CriterioDecorrenzaRecuperoMesi;
  statoIniziale?: StatoRecuperoCreditoInput;
  dataAvvioAzione?: string | null;
  dataDispensa?: string | null;
  deliberaDispensa?: string | null;
  dataChiusura?: string | null;
  note?: string | null;
  dataValutazione?: string;
  autoreId?: string | null;
}

export interface CreaVoceScadenziarioRecuperoServiceOutput {
  record: IScadenziarioRecuperoCredito;
  valutazione: VoceScadenziarioRecuperoValutata;
}

export interface AggiornaStatoScadenziarioRecuperoServiceInput {
  scadenziarioId: string;
  condominioId: string;
  nuovoStato: StatoRecuperoCreditoInput;
  dataAvvioAzione?: string | null;
  dataDispensa?: string | null;
  deliberaDispensa?: string | null;
  dataChiusura?: string | null;
  note?: string | null;
  dataValutazione?: string;
  autoreId?: string | null;
}

export interface AggiornaStatoScadenziarioRecuperoServiceOutput {
  record: IScadenziarioRecuperoCredito;
  valutazione: VoceScadenziarioRecuperoValutata;
  auditLog: IAuditLog | null;
}

export interface GeneraElencoMorosiArt63ServiceInput {
  condominioId: string;
  dataRiferimento?: string;
  creditoreRichiedente: {
    ragioneSociale: string;
    codiceFiscaleOPiva?: string | null;
    pecOEmail?: string | null;
    riferimentoFatturaOCredito: string;
    importoCreditoInsolutoCent?: CentesimiInput | null;
    dataRichiesta: string;
    dataRisposta?: string;
  };
  criterioEsigibilitaRatePreventivo?: CriterioEsigibilitaRatePreventivo;
  crediti?: readonly CreditoMorositaInput[];
  anagraficheSoggetti?: readonly AnagraficaMorosoArt63Input[];
  autoreId?: string | null;
}

export interface GeneraElencoMorosiArt63ServiceOutput {
  elenco: ElencoMorosiArt63Output;
  auditLog: IAuditLog | null;
}

export interface RegistraSubentroCompravenditaServiceInput
  extends RegistraSubentroCompravenditaInput {
  aggiornaDatabase?: boolean;
}

export interface RegistraSubentroCompravenditaServiceOutput {
  esitoSubentro: RisultatoSubentroCompravendita;
  anagraficaVenditoreChiusa: IAnagraficaUnita | null;
  anagraficaAcquirenteAperta: IAnagraficaUnita;
  saldiPregressiAggiornati: ISaldoPregresso[];
  rateDettaglioAggiornate: IRataDettaglio[];
  auditLog: IAuditLog | null;
}

// ============================================================================
// INTERFACCE SEZIONE 7 (RC-I1..I7, T10) E SEZIONE 8 (RC-J1..J5, T7):
// PROSPETTO INQUILINO / USUFRUTTUARIO E FONDI CONDOMINIALI
// ============================================================================

export interface GeneraProspettoInquilinoServiceInput {
  condominioId: string;
  nomeCondominio?: string;
  unitaId: string;
  internoUnita?: string;
  esercizioId?: string | null;
  periodoDa: string;
  periodoA: string;
  dataRichiesta: string;
  proprietario?: {
    utenteId?: string | null;
    soggettoId?: string | null;
    nomeDenominazione: string;
  };
  conduttore?: PeriodoConduttoreInput;
  conduttori?: readonly PeriodoConduttoreInput[];
  usufruttuario?: {
    utenteId?: string | null;
    soggettoId?: string | null;
    nomeDenominazione: string;
    regolaUsufruttoCustom?: RegolaUsufruttoCustomUnita | null;
  } | null;
  pattoContrarioOneri?: boolean;
  tabellaOneriCustom?: TabellaOneriCustomMap | null;
  accontiVersatiConduttoreCent?: CentesimiInput;
  /** Se passate in memoria evita la lettura di `riparti_spese` / `movimenti_contabili` dal DB. */
  vociSpesa?: readonly VoceSpesaPerProspettoInquilinoInput[];
}

export interface FondoConSaldoEMovimentiView {
  fondo: IFondo;
  movimenti: IMovimentoFondo[];
  riepilogoSaldo: RisultatoSaldoFondo;
}

export interface CreaFondoServiceOutput {
  fondo: IFondo;
  auditLog: IAuditLog | null;
}

export interface RegistraMovimentoFondoServiceInput {
  condominioId: string;
  fondoId: string;
  movimentoContabileId?: string | null;
  data?: string;
  importoCent: CentesimiInput;
  segno: SegnoMovimentoFondo;
  causale: string;
  codiceVoceSpesa?: string | null;
  descrizioneSpesa?: string | null;
  isCompensoAdmin?: boolean;
  destinazioneConformeAlVincolo?: boolean;
  isOverrideVincolo?: boolean;
  motivoOverride?: string | null;
  deliberaOverride?: string | null;
  autoreId?: string | null;
}

export interface RegistraMovimentoFondoServiceOutput {
  movimentoFondo: IMovimentoFondo;
  fondoAggiornato: IFondo;
  auditLogOverride: IAuditLog | null;
}

const dataOggiIso = (): string => new Date().toISOString().slice(0, 10);

export interface ContabilitaServiceOptions {
  /** Se `false`, evita insert diretti su `audit_logs` dal client (delegati ai trigger DB `trg_audit`). */
  auditClientSide?: boolean;
}

export interface CreaEsercizioContabileServiceInput {
  condominioId: string;
  anno: number;
  dataInizio: string;
  dataFine: string;
  saldoInizialeContoCent?: CentesimiInput;
  saldoInizialeCassaCent?: CentesimiInput;
  autoreId?: string | null;
}

export interface EmettiBollettiniInBloccoServiceInput {
  condominioId: string;
  bollettinoIds: readonly string[];
  confermatoDa: string;
  dataEmissione?: string;
}

export interface EmettiBollettiniInBloccoServiceOutput {
  emessi: IBollettino[];
  falliti: Array<{ bollettinoId: string; errore: string }>;
}

export interface InviaSollecitoMorositaServiceInput {
  condominioId: string;
  unitaId: string;
  utenteId?: string | null;
  rataDettaglioId?: string | null;
  livelloGravita?: 1 | 2 | 3;
  importoScadutoCent: CentesimiInput;
  nomeCondominio?: string;
}

export interface InviaSollecitoMorositaServiceOutput {
  sollecitoId: string;
  notificaInviata: boolean;
}

/**
 * Servizio per il Registro Cronologico di Contabilità, il Catalogo Voci, la Gestione Spese,
 * il Ciclo di Vita del Preventivo, il Piano Rate e i Bollettini
 * (Sezioni 4, 5 e 6 dei requisiti contabili: RC-A1..A5, RC-B1..B5, RC-C1..C8, RC-D1..D5, RC-E1..E6).
 * Riceve `TypedSupabaseClient` tramite dependency injection (nessuna istanza singleton).
 */
export function createContabilitaService(
  db: TypedSupabaseClient,
  options: ContabilitaServiceOptions = {},
) {
  const auditClientSide = options.auditClientSide ?? true;

  /**
   * Registra un evento di audit su `audit_logs` per le operazioni contabili critiche.
   * Quando `auditClientSide` è disabilitato (o la tabella è protetta da trigger DB),
   * non lancia errori bloccanti così notifiche, email e chiusura modale non vengono mai interrotte.
   */
  async function registraEventoAudit(evento: EventoAuditContabile): Promise<IAuditLog | null> {
    if (!auditClientSide) return null;
    const payload: TablesInsert<'audit_logs'> = {
      utente_id: evento.autoreId,
      condominio_id: evento.condominioId,
      azione: evento.azione,
      tabella: evento.tabella,
      record_id: evento.recordId,
      motivo: evento.motivo,
      valore_prima: (evento.valorePrima ?? null) as Json | null,
      valore_dopo: (evento.valoreDopo ?? null) as Json | null,
      timestamp: evento.timestampIso,
    };
    try {
      const { data, error } = await db.from('audit_logs').insert(payload).select('*').single();
      if (error) {
        const msg = (error.message || '').toLowerCase();
        if (error.code === '42501' || msg.includes('permission denied') || msg.includes('row-level security')) {
          return null;
        }
        throw new Error(error.message || 'Errore audit log');
      }
      return data;
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('permission denied') || msg.includes('42501') || msg.includes('row-level security')) {
        return null;
      }
      throw err;
    }
  }

  /**
   * Crea le notifiche in-app (`public.notifiche`) per i condòmini destinatari di un bollettino emesso,
   * risolvendo gli `utente_id` dal bollettino o (se assente) da rate/anagrafiche/ruoli delle unità collegate,
   * ed evitando duplicati se il bollettino fosse già stato notificato.
   */
  async function notificaEmissioneBollettino(
    bollettino: IBollettino,
    righe: readonly IBollettinoRiga[],
  ): Promise<void> {
    try {
      const candidatiUtenteId: Array<string | null | undefined> = [bollettino.destinatario_utente_id];

      if (!bollettino.destinatario_utente_id) {
        const rataIds = Array.from(
          new Set(
            righe
              .map((r) => r.rata_dettaglio_id)
              .filter((id): id is string => typeof id === 'string' && id.length > 0),
          ),
        );
        if (rataIds.length > 0) {
          const { data: rateRows } = await db
            .from('rate_dettaglio')
            .select('utente_id')
            .in('id', rataIds)
            .eq('condominio_id', bollettino.condominio_id);
          for (const rr of rateRows ?? []) {
            if (rr.utente_id) candidatiUtenteId.push(rr.utente_id);
          }
        }

        const unitaIds = Array.from(
          new Set(
            righe
              .map((r) => r.unita_id)
              .filter((id): id is string => typeof id === 'string' && id.length > 0),
          ),
        );
        if (unitaIds.length > 0) {
          const [anagraficheRes, ruoliRes] = await Promise.all([
            db
              .from('anagrafiche_unita')
              .select('utente_id')
              .in('unita_id', unitaIds)
              .is('data_fine', null),
            db
              .from('utente_entita_ruolo')
              .select('utente_id')
              .eq('condominio_id', bollettino.condominio_id)
              .in('unita_id', unitaIds),
          ]);
          for (const a of anagraficheRes.data ?? []) {
            if (a.utente_id) candidatiUtenteId.push(a.utente_id);
          }
          for (const r of ruoliRes.data ?? []) {
            if (r.utente_id) candidatiUtenteId.push(r.utente_id);
          }
        }
      }

      const utentiValidi = Array.from(
        new Set(
          candidatiUtenteId.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0,
          ),
        ),
      );
      if (utentiValidi.length === 0) return;

      const { data: giaNotificati } = await db
        .from('notifiche')
        .select('utente_id')
        .eq('condominio_id', bollettino.condominio_id)
        .eq('tipo', 'BOLLETTINO_EMESSO')
        .eq('riferimento_tabella', 'bollettini')
        .eq('riferimento_id', bollettino.id)
        .in('utente_id', utentiValidi);

      const righeNotifiche = preparaNotificheBollettinoEmesso({
        bollettino,
        descrizioniRighe: righe.map((r) => r.descrizione),
        utentiDestinatari: utentiValidi,
        utentiGiaNotificati: (giaNotificati ?? []).map((n) => n.utente_id),
      });

      if (righeNotifiche.length > 0) {
        await db.from('notifiche').insert(righeNotifiche);
      }
    } catch {
      // L'eventuale errore di invio notifica in-app non deve annullare l'emissione contabile già confermata.
    }
  }

  async function caricaBollettinoConRigheInterno(
    bollettinoId: string,
    condominioId: string,
  ): Promise<{ bollettino: IBollettino; righe: IBollettinoRiga[] } | null> {
    const { data: bollettino, error } = await db
      .from('bollettini')
      .select('*')
      .eq('id', bollettinoId)
      .eq('condominio_id', condominioId)
      .maybeSingle();
    if (error) throw error;
    if (!bollettino) return null;

    const righe = unwrap(
      await db
        .from('bollettini_righe')
        .select('*')
        .eq('bollettino_id', bollettinoId)
        .eq('condominio_id', condominioId),
    );

    return { bollettino, righe };
  }

  /**
   * Ricalcola `importo_pagato_centesimi` e `stato` dei bollettini collegati alle `rate_dettaglio` aggiornate.
   */
  async function aggiornaBollettiniCollegatiARate(
    condominioId: string,
    rateIds: readonly string[],
    bollettiniIdsNoti: readonly (string | null | undefined)[] = [],
  ): Promise<IBollettino[]> {
    const idSet = new Set<string>(
      bollettiniIdsNoti.filter((id): id is string => typeof id === 'string' && id.length > 0),
    );

    if (rateIds.length > 0) {
      try {
        const { data: righeDaRate } = await db
          .from('bollettini_righe')
          .select('bollettino_id')
          .eq('condominio_id', condominioId)
          .in('rata_dettaglio_id', Array.from(new Set(rateIds)));
        for (const r of righeDaRate ?? []) {
          if (r.bollettino_id) idSet.add(r.bollettino_id);
        }
      } catch {
        // Ambiente di test parziale senza bollettini_righe
      }
    }

    if (idSet.size === 0) return [];

    const aggiornati: IBollettino[] = [];
    for (const bollettinoId of idSet) {
      const caricato = await caricaBollettinoConRigheInterno(bollettinoId, condominioId);
      if (!caricato) continue;
      const boll = caricato.bollettino;
      if (boll.stato === 'ANNULLATO' || boll.stato === 'RETTIFICATO') continue;

      const rateCollegateIds = Array.from(
        new Set(
          caricato.righe
            .map((r) => r.rata_dettaglio_id)
            .filter((id): id is string => typeof id === 'string' && id.length > 0),
        ),
      );
      if (rateCollegateIds.length === 0) continue;

      const { data: rateRows } = await db
        .from('rate_dettaglio')
        .select('id, importo_pagato_centesimi, importo_pagato')
        .eq('condominio_id', condominioId)
        .in('id', rateCollegateIds);

      const totalePagatoCent = (rateRows ?? []).reduce(
        (acc, rd) =>
          acc +
          normalizzaCentesimi(
            rd.importo_pagato_centesimi ?? Math.round(Number(rd.importo_pagato ?? 0) * 100),
          ),
        0,
      );

      const totaleDovutoCent = normalizzaCentesimi(boll.totale_centesimi);
      const nuovoStato: StatoBollettino =
        totalePagatoCent >= totaleDovutoCent && totaleDovutoCent > 0
          ? 'PAGATO'
          : totalePagatoCent > 0
            ? 'PARZIALMENTE_PAGATO'
            : boll.data_emissione
              ? 'EMESSO'
              : (boll.stato as StatoBollettino);

      const bollAgg = unwrap(
        await db
          .from('bollettini')
          .update({
            importo_pagato_centesimi: totalePagatoCent,
            stato: nuovoStato,
            versione_lock: (boll.versione_lock ?? 1) + 1,
          })
          .eq('id', boll.id)
          .eq('condominio_id', condominioId)
          .select('*')
          .single(),
      );
      aggiornati.push(bollAgg);
    }

    return aggiornati;
  }

  /**
   * Calcola il prossimo numero progressivo del bollettino per condominio e anno (RC-E1).
   */
  async function prossimoProgressivoBollettino(
    condominioId: string,
    anno: number,
  ): Promise<number> {
    const righe = unwrap(
      await db
        .from('bollettini')
        .select('numero_progressivo')
        .eq('condominio_id', condominioId)
        .eq('anno', anno),
    );
    let maxProg = 0;
    for (const r of righe) {
      if (typeof r.numero_progressivo === 'number' && r.numero_progressivo > maxProg) {
        maxProg = r.numero_progressivo;
      }
    }
    return maxProg + 1;
  }
  /**
   * Calcola il prossimo numero progressivo del movimento per il condominio e l'esercizio.
   */
  async function prossimoNumeroProgressivo(
    condominioId: string,
    esercizioId: string,
  ): Promise<number> {
    const righe = unwrap(
      await db
        .from('movimenti_contabili')
        .select('numero_progressivo')
        .eq('condominio_id', condominioId)
        .eq('esercizio_id', esercizioId),
    );
    let maxProg = 0;
    for (const r of righe) {
      if (typeof r.numero_progressivo === 'number' && r.numero_progressivo > maxProg) {
        maxProg = r.numero_progressivo;
      }
    }
    return maxProg + 1;
  }

  /**
   * Aggiorna il flag `registro_contabilita_completo` sull'esercizio contabile
   * verificando se tutti i movimenti attivi hanno giustificativo e impronta validi (RC-B3, RC-K1).
   */
  async function aggiornaStatoCompletezzaRegistroEsercizio(
    condominioId: string,
    esercizioId: string,
  ): Promise<boolean> {
    const movimenti = unwrap(
      await db
        .from('movimenti_contabili')
        .select('id, descrizione, stato_spesa, storno_di_id, doc_allegato_id, impronta_file_giustificativo')
        .eq('condominio_id', condominioId)
        .eq('esercizio_id', esercizioId),
    );
    const esito = verificaCompletezzaGiustificativiEsercizio(movimenti);
    await db
      .from('esercizi_contabili')
      .update({ registro_contabilita_completo: esito.registroCompleto })
      .eq('id', esercizioId)
      .eq('condominio_id', condominioId);
    return esito.registroCompleto;
  }

  /**
   * Blocca ogni modifica contabile su un esercizio il cui rendiconto è `APPROVATO` (RC-K7).
   * Solleva `ErroreRendicontoApprovatoImmodificabile`.
   */
  async function assertEsercizioModificabile(
    condominioId: string,
    esercizioId: string,
    operazione: string,
  ): Promise<void> {
    const { data } = await db
      .from('esercizi_contabili')
      .select('stato_rendiconto')
      .eq('id', esercizioId)
      .eq('condominio_id', condominioId)
      .maybeSingle();
    assertRendicontoModificabile(data?.stato_rendiconto ?? null, operazione);
  }

  /** Carica l'esercizio contabile del condominio (errore se non trovato). */
  async function caricaEsercizio(condominioId: string, esercizioId: string): Promise<IEsercizioContabile> {
    return unwrap(
      await db
        .from('esercizi_contabili')
        .select('*')
        .eq('id', esercizioId)
        .eq('condominio_id', condominioId)
        .single(),
    );
  }

  /**
   * Aggiorna l'esercizio con lock ottimistico su `versione_lock` (RC-K7, T15): se un altro utente ha
   * modificato l'esercizio nel frattempo, l'operazione fallisce senza sovrascrivere.
   */
  async function aggiornaEsercizioConLock(
    esercizio: IEsercizioContabile,
    patch: TablesUpdate<'esercizi_contabili'>,
  ): Promise<IEsercizioContabile> {
    const versione = esercizio.versione_lock ?? 1;
    const { data, error } = await db
      .from('esercizi_contabili')
      .update({ ...patch, versione_lock: versione + 1 })
      .eq('id', esercizio.id)
      .eq('condominio_id', esercizio.condominio_id)
      .eq('versione_lock', versione)
      .select('*')
      .maybeSingle();
    if (error) throw new Error(error.message || 'Errore aggiornamento esercizio');
    if (!data) {
      throw new Error(
        "Conflitto di versione: l'esercizio è stato modificato da un altro utente. Ricaricare e riprovare.",
      );
    }
    return data;
  }

  /** Importo in centesimi di un movimento (colonna `importo_centesimi` o, in mancanza, `importo` × 100). */
  function centesimiMovimento(m: IMovimentoContabile): Centesimi {
    return m.importo_centesimi ?? Math.round(m.importo * 100);
  }

  /** Crediti verso i condomini: rate dell'esercizio dovute e non ancora versate (RC-K3). */
  async function caricaCreditiVersoCondomini(
    esercizioId: string,
  ): Promise<Array<{ unitaId: string; soggettoId: string | null; importoCent: Centesimi }>> {
    const testate = unwrap(await db.from('rate_testata').select('id').eq('esercizio_id', esercizioId));
    if (testate.length === 0) return [];
    const dettagli = unwrap(
      await db
        .from('rate_dettaglio')
        .select('*')
        .in('rata_testata_id', testate.map((t) => t.id)),
    );
    const crediti: Array<{ unitaId: string; soggettoId: string | null; importoCent: Centesimi }> = [];
    for (const d of dettagli) {
      const dovuto = d.importo_dovuto_centesimi ?? Math.round(d.importo_dovuto * 100);
      const pagato = d.importo_pagato_centesimi ?? Math.round(d.importo_pagato * 100);
      if (dovuto > pagato) {
        crediti.push({ unitaId: d.unita_id, soggettoId: d.soggetto_id ?? null, importoCent: dovuto - pagato });
      }
    }
    return crediti;
  }

  /**
   * Carica le unità del condominio con i rispettivi titolari attivi per il riparto.
   */
  async function caricaUnitaCondominioPerRiparto(
    condominioId: string,
  ): Promise<UnitaCondominioRiparto[]> {
    const palazzi = unwrap(
      await db
        .from('palazzi')
        .select('id')
        .eq('condominio_id', condominioId),
    );
    if (palazzi.length === 0) return [];

    const palazzoIds = palazzi.map((p) => p.id);
    const unitaRows = unwrap(
      await db
        .from('unita_immobiliari')
        .select('id, palazzo_id, scala_colonna_id, interno')
        .in('palazzo_id', palazzoIds)
        .order('interno'),
    );
    if (unitaRows.length === 0) return [];

    const unitaIds = unitaRows.map((u) => u.id);
    const anagraficheRows = unwrap(
      await db
        .from('anagrafiche_unita')
        .select('unita_id, utente_id, soggetto_id, tipo_possesso, ruolo_titolarita, is_referente_bollettino, data_fine')
        .in('unita_id', unitaIds)
        .is('data_fine', null),
    );

    const perUnita = new Map<
      string,
      {
        utenteId: string | null;
        soggettoId: string | null;
        haConduttoreAttivo: boolean;
        haUsufruttuarioAttivo: boolean;
      }
    >();

    for (const a of anagraficheRows) {
      const curr = perUnita.get(a.unita_id) ?? {
        utenteId: null,
        soggettoId: null,
        haConduttoreAttivo: false,
        haUsufruttuarioAttivo: false,
      };
      const ruolo = a.ruolo_titolarita ?? (a.tipo_possesso === 'INQUILINO' ? 'CONDUTTORE' : 'PROPRIETARIO');
      if (ruolo === 'CONDUTTORE' || a.tipo_possesso === 'INQUILINO') {
        curr.haConduttoreAttivo = true;
      } else if (ruolo === 'USUFRUTTUARIO') {
        curr.haUsufruttuarioAttivo = true;
        if (!curr.utenteId) {
          curr.utenteId = a.utente_id;
          curr.soggettoId = a.soggetto_id ?? null;
        }
      } else {
        if (!curr.utenteId || a.is_referente_bollettino) {
          curr.utenteId = a.utente_id;
          curr.soggettoId = a.soggetto_id ?? null;
        }
      }
      perUnita.set(a.unita_id, curr);
    }

    const soggettoIds = Array.from(
      new Set(
        Array.from(perUnita.values())
          .map((x) => x.soggettoId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0),
      ),
    );
    const utenteIds = Array.from(
      new Set(
        Array.from(perUnita.values())
          .map((x) => x.utenteId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0),
      ),
    );

    const nomiSoggetti = new Map<string, string>();
    const nomiUtenti = new Map<string, string>();

    if (soggettoIds.length > 0) {
      const { data: soggettiRows } = await db
        .from('soggetti_contabili')
        .select('id, nome_denominazione')
        .eq('condominio_id', condominioId)
        .in('id', soggettoIds);
      for (const s of soggettiRows ?? []) {
        if (s.nome_denominazione?.trim()) {
          nomiSoggetti.set(s.id, s.nome_denominazione.trim());
        }
      }
    }

    if (utenteIds.length > 0) {
      const { data: utentiRows } = await db
        .from('utenti')
        .select('id, nome_cognome, email')
        .in('id', utenteIds);
      for (const ut of utentiRows ?? []) {
        const nome = ut.nome_cognome?.trim() || ut.email?.trim() || '';
        if (nome) nomiUtenti.set(ut.id, nome);
      }
    }

    return unitaRows.map((u) => {
      const info = perUnita.get(u.id);
      const nomeDest =
        (info?.soggettoId ? nomiSoggetti.get(info.soggettoId) : undefined) ??
        (info?.utenteId ? nomiUtenti.get(info.utenteId) : undefined) ??
        null;
      return {
        id: u.id,
        palazzoId: u.palazzo_id,
        scalaColonnaId: u.scala_colonna_id,
        interno: u.interno,
        utenteId: info?.utenteId ?? null,
        soggettoId: info?.soggettoId ?? null,
        intestazioneDestinatario: nomeDest,
        haConduttoreAttivo: info?.haConduttoreAttivo ?? false,
        haUsufruttuarioAttivo: info?.haUsufruttuarioAttivo ?? false,
      };
    });
  }

  /**
   * Carica una tabella millesimale e le relative quote dal DB.
   */
  async function caricaTabellaMillesimalePerRiparto(
    condominioId: string,
    tabellaId?: string | null,
    chiPaga?: CriterioChiPaga,
    palazzoId?: string | null,
    scalaColonnaId?: string | null,
  ): Promise<TabellaMillesimalePerRiparto> {
    let tabRow: ITabellaMillesimale | null = null;

    if (tabellaId) {
      const { data, error } = await db
        .from('tabelle_millesimali')
        .select('*')
        .eq('id', tabellaId)
        .eq('condominio_id', condominioId)
        .maybeSingle();
      if (error) throw error;
      tabRow = data;
    } else {
      const tutteTabelle = unwrap(
        await db
          .from('tabelle_millesimali')
          .select('*')
          .eq('condominio_id', condominioId)
          .is('valida_a', null)
          .order('versione', { ascending: false }),
      );

      if (chiPaga === 'PALAZZO_SCALA') {
        tabRow =
          tutteTabelle.find(
            (t) =>
              (scalaColonnaId && t.scala_colonna_id === scalaColonnaId) ||
              (palazzoId && t.palazzo_id === palazzoId),
          ) ??
          tutteTabelle.find((t) => (t.tipo ?? 'PROPRIETA') === 'PROPRIETA') ??
          tutteTabelle[0] ??
          null;
      } else {
        tabRow =
          tutteTabelle.find((t) => (t.tipo ?? 'PROPRIETA') === 'PROPRIETA') ??
          tutteTabelle[0] ??
          null;
      }
    }

    if (!tabRow) {
      throw new Error(
        `Tabella millesimale non trovata per il condominio "${condominioId}". Configurare almeno una tabella millesimale.`,
      );
    }

    const quoteRows = unwrap(
      await db
        .from('quote_millesimali')
        .select('unita_id, valore_millesimale, valore_millesimi_int')
        .eq('tabella_id', tabRow.id),
    );

    return {
      id: tabRow.id,
      nome: tabRow.nome,
      tipo: (tabRow.tipo as TipoTabellaMillesimale | undefined) ?? 'PROPRIETA',
      versione: tabRow.versione ?? 1,
      statoApprovazione: (tabRow.stato_approvazione as StatoApprovazioneTabella | undefined) ?? 'APPROVATA',
      palazzoId: tabRow.palazzo_id,
      scalaColonnaId: tabRow.scala_colonna_id,
      totale: Number(tabRow.totale ?? 1000),
      quote: quoteRows.map((q) => ({
        unitaId: q.unita_id,
        millesimi:
          typeof q.valore_millesimi_int === 'number' && q.valore_millesimi_int > 0
            ? q.valore_millesimi_int / 1000
            : Number(q.valore_millesimale),
      })),
    };
  }

  return {
    // =========================================================================
    // 1. CATALOGO VOCI DI SPESA E TABELLE MILLESIMALI VERSIONATE (RC-A3..A5, RC-C2)
    // =========================================================================

    /**
     * Restituisce il catalogo delle voci di spesa configurate per il condominio (RC-C2).
     */
    async listVociCatalogo(
      condominioId: string,
      soloAttive: boolean = true,
    ): Promise<IVoceSpesaCatalogo[]> {
      let query = db
        .from('voci_spesa_catalogo')
        .select('*')
        .eq('condominio_id', condominioId)
        .order('nome');
      if (soloAttive) {
        query = query.eq('attiva', true);
      }
      return unwrap(await query);
    },

    /**
     * Inizializza le 10 voci di spesa standard per un condominio se assenti (RC-C2).
     */
    async inizializzaCatalogoDefault(
      condominioId: string,
      autoreId?: string | null,
    ): Promise<IVoceSpesaCatalogo[]> {
      const esistenti = await this.listVociCatalogo(condominioId, false);
      const codiciEsistenti = new Set(esistenti.map((v) => v.codice));

      const mancanti: TablesInsert<'voci_spesa_catalogo'>[] = VOCI_SPESA_CATALOGO_DEFAULT.filter(
        (v) => !codiciEsistenti.has(v.codice),
      ).map((v) => ({
        condominio_id: condominioId,
        codice: v.codice,
        nome: v.nome,
        tag_default: v.tagDefault,
        criterio_default: v.criterioDefault,
        quota_inquilino_default_perc: v.quotaInquilinoDefaultPerc,
        is_a_periodo: v.isAPeriodo,
        is_compenso_admin: v.isCompensoAdmin,
        attiva: true,
        autore_id: autoreId ?? null,
      }));

      if (mancanti.length > 0) {
        assertOk(await db.from('voci_spesa_catalogo').insert(mancanti));
      }

      return this.listVociCatalogo(condominioId, false);
    },

    /**
     * Crea una nuova voce nel catalogo delle spese del condominio (RC-C2).
     */
    async creaVoceCatalogo(
      input: TablesInsert<'voci_spesa_catalogo'>,
    ): Promise<IVoceSpesaCatalogo> {
      return unwrap(
        await db.from('voci_spesa_catalogo').insert(input).select('*').single(),
      );
    },

    /**
     * Aggiorna una voce esistente del catalogo delle spese (RC-C2).
     */
    async aggiornaVoceCatalogo(
      id: string,
      condominioId: string,
      patch: TablesUpdate<'voci_spesa_catalogo'>,
    ): Promise<IVoceSpesaCatalogo> {
      return unwrap(
        await db
          .from('voci_spesa_catalogo')
          .update(patch)
          .eq('id', id)
          .eq('condominio_id', condominioId)
          .select('*')
          .single(),
      );
    },

    /**
     * Crea una nuova versione di una tabella millesimale esistente con data di inizio validità (`valida_da`),
     * chiudendo la validità della versione precedente senza alterare i riparti o rendiconti storici (RC-A4).
     */
    async creaRevisioneTabellaMillesimale(
      input: CreaRevisioneTabellaInput,
    ): Promise<{ tabella: ITabellaMillesimale; quote: IQuotaMillesimale[] }> {
      const totaleAtteso = input.totaleAtteso ?? 1000;
      assertQuadraturaMillesimi(
        input.quote.map((q) => ({ unitaId: q.unitaId, millesimi: q.valoreMillesimale })),
        totaleAtteso,
      );

      const precedente = unwrap(
        await db
          .from('tabelle_millesimali')
          .select('*')
          .eq('id', input.tabellaPrecedenteId)
          .eq('condominio_id', input.condominioId)
          .single(),
      );

      const nuovaVersione = (precedente.versione ?? 1) + 1;

      // Chiude la validità della tabella precedente
      assertOk(
        await db
          .from('tabelle_millesimali')
          .update({ valida_a: input.validaDa })
          .eq('id', precedente.id)
          .eq('condominio_id', input.condominioId),
      );

      const nuovaTabella = unwrap(
        await db
          .from('tabelle_millesimali')
          .insert({
            condominio_id: input.condominioId,
            palazzo_id: precedente.palazzo_id,
            scala_colonna_id: precedente.scala_colonna_id,
            nome: precedente.nome,
            totale: totaleAtteso,
            tipo: precedente.tipo ?? 'PROPRIETA',
            origine: precedente.origine ?? 'INSERITA',
            tabella_sorgente_id: precedente.tabella_sorgente_id ?? null,
            stato_approvazione: input.statoApprovazione ?? 'APPROVATA',
            data_approvazione: input.dataApprovazione ?? null,
            delibera_riferimento: input.deliberaRiferimento ?? null,
            valida_da: input.validaDa,
            valida_a: null,
            versione: nuovaVersione,
            precedente_id: precedente.id,
            autore_id: input.autoreId ?? null,
          })
          .select('*')
          .single(),
      );

      const quotePayload: TablesInsert<'quote_millesimali'>[] = input.quote.map((q) => ({
        condominio_id: input.condominioId,
        tabella_id: nuovaTabella.id,
        unita_id: q.unitaId,
        valore_millesimale: q.valoreMillesimale,
        valore_millesimi_int: Math.round(q.valoreMillesimale * 1000),
        autore_id: input.autoreId ?? null,
      }));

      const quoteInserite = unwrap(
        await db.from('quote_millesimali').insert(quotePayload).select('*'),
      );

      return { tabella: nuovaTabella, quote: quoteInserite };
    },

    // =========================================================================
    // 2. CRUD REGISTRO CRONOLOGICO DI CONTABILITA' E MOVIMENTI (RC-B1..B4)
    // =========================================================================

    /**
     * Restituisce le righe del registro cronologico di contabilità per il condominio,
     * arricchite con la rilevazione del ritardo > 30gg (RC-B2), lo stato del giustificativo (RC-B3)
     * e la marcatura di eccezione fuori conto corrente (RC-B1).
     */
    async listRegistroContabile(
      condominioId: string,
      filtri: FiltriRegistroContabile = {},
    ): Promise<RigaRegistroContabileView[]> {
      let query = db
        .from('movimenti_contabili')
        .select('*')
        .eq('condominio_id', condominioId);

      if (filtri.esercizioId) {
        query = query.eq('esercizio_id', filtri.esercizioId);
      }
      if (filtri.gestioneId) {
        query = query.eq('gestione_id', filtri.gestioneId);
      }
      if (filtri.statoSpesa) {
        query = query.eq('stato_spesa', filtri.statoSpesa);
      }
      if (filtri.soloEccezioniFuoriConto) {
        query = query.eq('eccezione_conto_corrente', true);
      }

      const righe = unwrap(await query);
      const ordinate = ordinaRegistroCronologico(righe, filtri.direzione ?? 'asc');

      const arricchite: RigaRegistroContabileView[] = ordinate.map((m) => {
        const ritardoRegistrazione = rilevaRitardoRegistrazione({
          dataMovimento: m.data,
          dataRegistrazione: m.data_registrazione ?? m.data,
        });
        const giustificativo = validaGiustificativoAllegato({
          docAllegatoId: m.doc_allegato_id,
          improntaFile: m.impronta_file_giustificativo,
        });
        return {
          movimento: m,
          ritardoRegistrazione,
          giustificativo,
          inElencoControlloFuoriConto: Boolean(m.eccezione_conto_corrente),
        };
      });

      return arricchite.filter((item) => {
        if (filtri.soloIncompleti && item.giustificativo.spesaCompleta) {
          return false;
        }
        if (filtri.soloInRitardo && !item.ritardoRegistrazione.inRitardo) {
          return false;
        }
        return true;
      });
    },

    /**
     * Elenco di controllo dei movimenti registrati fuori dal conto corrente condominiale (RC-B1).
     */
    async listMovimentiFuoriConto(
      condominioId: string,
      esercizioId?: string,
    ): Promise<IMovimentoContabile[]> {
      const righe = await this.listRegistroContabile(condominioId, {
        esercizioId,
        soloEccezioniFuoriConto: true,
      });
      return righe.map((r) => r.movimento);
    },

    /**
     * Carica un singolo movimento contabile con le relative righe di riparto per unità.
     */
    async getMovimentoConRiparti(
      movimentoId: string,
      condominioId: string,
    ): Promise<{ movimento: IMovimentoContabile; riparti: IRipartoSpesa[] } | null> {
      const { data: movimento, error } = await db
        .from('movimenti_contabili')
        .select('*')
        .eq('id', movimentoId)
        .eq('condominio_id', condominioId)
        .maybeSingle();
      if (error) throw error;
      if (!movimento) return null;

      const riparti = unwrap(
        await db
          .from('riparti_spese')
          .select('*')
          .eq('movimento_id', movimentoId)
          .eq('condominio_id', condominioId),
      );

      return { movimento, riparti };
    },

    /**
     * Registra un movimento nel registro cronologico di contabilità (RC-B1, RC-B2, RC-B3).
     */
    async registraMovimento(input: RegistraMovimentoInput): Promise<RegistraMovimentoOutput> {
      const importoCent = normalizzaCentesimi(input.importoCent);
      if (importoCent <= 0) {
        throw new RangeError(`L'importo del movimento deve essere maggiore di zero: ${importoCent}`);
      }

      const descrizione = input.descrizione?.trim() ?? '';
      if (!descrizione) {
        throw new Error('La causale/descrizione del movimento è obbligatoria.');
      }

      const dataMovimento = input.dataMovimento.trim().slice(0, 10);
      const dataRegistrazione = (input.dataRegistrazione ?? dataOggiIso()).trim().slice(0, 10);

      // 0. Blocco modifiche su rendiconto approvato (RC-K7)
      await assertEsercizioModificabile(input.condominioId, input.esercizioId, 'registrazione movimento');

      // 1. Validazione eccezione fuori conto corrente (RC-B1)
      const eccezioneCc = validaEccezioneContoCorrente({
        eccezioneContoCorrente: input.eccezioneContoCorrente,
        motivoEccezioneCc: input.motivoEccezioneCc,
      });
      if (!eccezioneCc.valido) {
        throw new Error(eccezioneCc.errore ?? 'Eccezione conto corrente non valida.');
      }

      // 2. Rilevazione ritardo di registrazione > 30 giorni (RC-B2)
      const ritardoRegistrazione = rilevaRitardoRegistrazione({
        dataMovimento,
        dataRegistrazione,
      });

      // 3. Validazione giustificativo e impronta file (RC-B3)
      const giustificativo = validaGiustificativoAllegato({
        docAllegatoId: input.docAllegatoId,
        improntaFile: input.improntaFileGiustificativo,
        contenutoFile: input.contenutoFileGiustificativo,
        tipoMime: input.tipoMimeGiustificativo,
      });
      if (!giustificativo.valido) {
        throw new Error(giustificativo.errore ?? 'Giustificativo non valido.');
      }

      const avvisi: string[] = [];
      if (eccezioneCc.avviso) avvisi.push(eccezioneCc.avviso);
      if (ritardoRegistrazione.messaggioAlert) avvisi.push(ritardoRegistrazione.messaggioAlert);
      if (giustificativo.avviso) avvisi.push(giustificativo.avviso);

      const numeroProgressivo =
        input.numeroProgressivo ??
        (await prossimoNumeroProgressivo(input.condominioId, input.esercizioId));

      const statoSpesa: StatoSpesa = input.salvaComeBozza ? 'BOZZA' : 'REGISTRATA';

      const payload: TablesInsert<'movimenti_contabili'> = {
        condominio_id: input.condominioId,
        esercizio_id: input.esercizioId,
        gestione_id: input.gestioneId ?? null,
        voce_spesa_id: input.voceSpesaId ?? null,
        sottoconto_id: input.sottocontoId ?? null,
        fornitore_id: input.fornitoreId ?? null,
        numero_progressivo: numeroProgressivo,
        data: dataMovimento,
        data_registrazione: dataRegistrazione,
        importo: centsToEuro(importoCent),
        importo_centesimi: importoCent,
        segno: input.segno,
        descrizione,
        doc_allegato_id: input.docAllegatoId ?? null,
        impronta_file_giustificativo: giustificativo.improntaNormalizzata,
        tag_spesa: input.tagSpesa ?? 'ORDINARIA',
        competenza_da: input.competenzaDa ?? dataMovimento,
        competenza_a: input.competenzaA ?? dataMovimento,
        stato_spesa: statoSpesa,
        eccezione_conto_corrente: eccezioneCc.eccezioneContoCorrente,
        motivo_eccezione_cc: eccezioneCc.motivoEccezioneCc,
        fondo_id: input.fondoId ?? null,
        delibera_riferimento: input.deliberaRiferimento ?? null,
        versione_motore_calcolo: VERSIONE_MOTORE_CALCOLO,
        autore_id: input.autoreId ?? null,
      };

      const movimento = unwrap(
        await db.from('movimenti_contabili').insert(payload).select('*').single(),
      );

      await aggiornaStatoCompletezzaRegistroEsercizio(input.condominioId, input.esercizioId);

      return {
        movimento,
        ritardoRegistrazione,
        giustificativo,
        eccezioneCc,
        avvisi,
      };
    },

    /**
     * Aggiorna i campi non economici (es. causale/descrizione, allegato e impronta) di un movimento (RC-B4).
     * Se il movimento è in stato `REGISTRATA` o `STORNATA`, qualsiasi tentativo di alterare importi o criteri
     * solleva `ErroreModificaEconomicaVietata`.
     */
    async aggiornaMovimento(
      movimentoId: string,
      condominioId: string,
      patch: AggiornaMovimentoInput,
    ): Promise<IMovimentoContabile> {
      const originale = unwrap(
        await db
          .from('movimenti_contabili')
          .select('*')
          .eq('id', movimentoId)
          .eq('condominio_id', condominioId)
          .single(),
      );

      await assertEsercizioModificabile(condominioId, originale.esercizio_id, 'modifica movimento');

      // Mappa eventuali chiavi camelCase in snake_case per il controllo di RC-B4
      const patchDb: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) continue;
        if (k === 'descrizione') patchDb.descrizione = typeof v === 'string' ? v.trim() : v;
        else if (k === 'docAllegatoId') patchDb.doc_allegato_id = v;
        else if (k === 'improntaFileGiustificativo') patchDb.impronta_file_giustificativo = v;
        else if (k === 'numeroFattura') patchDb.numero_fattura = v;
        else if (k === 'dataScadenzaFattura') patchDb.data_scadenza_fattura = v;
        else if (k === 'deliberaRiferimento') patchDb.delibera_riferimento = v;
        else if (k === 'motivoEccezioneCc') patchDb.motivo_eccezione_cc = v;
        else if (k === 'importoCent') patchDb.importo_centesimi = v;
        else if (k !== 'contenutoFileGiustificativo' && k !== 'tipoMimeGiustificativo') {
          patchDb[k] = v;
        }
      }

      const esitoModifica = validaModificaMovimento(originale, patchDb);
      if (!esitoModifica.ammessa) {
        throw new ErroreModificaEconomicaVietata(esitoModifica.campiEconomiciToccati);
      }

      if (
        patch.docAllegatoId !== undefined ||
        patch.improntaFileGiustificativo !== undefined ||
        patch.contenutoFileGiustificativo !== undefined
      ) {
        const docId =
          patch.docAllegatoId !== undefined ? patch.docAllegatoId : originale.doc_allegato_id;
        const imp =
          patch.improntaFileGiustificativo !== undefined
            ? patch.improntaFileGiustificativo
            : originale.impronta_file_giustificativo;

        const validazioneGiust = validaGiustificativoAllegato({
          docAllegatoId: docId,
          improntaFile: imp,
          contenutoFile: patch.contenutoFileGiustificativo,
          tipoMime: patch.tipoMimeGiustificativo,
        });
        if (!validazioneGiust.valido) {
          throw new Error(validazioneGiust.errore ?? 'Giustificativo non valido.');
        }
        patchDb.doc_allegato_id = docId ?? null;
        patchDb.impronta_file_giustificativo = validazioneGiust.improntaNormalizzata;
        if (originale.stato_spesa === 'BOZZA' && validazioneGiust.spesaCompleta) {
          patchDb.stato_spesa = 'REGISTRATA';
        }
      }

      const aggiornato = unwrap(
        await db
          .from('movimenti_contabili')
          .update(patchDb as TablesUpdate<'movimenti_contabili'>)
          .eq('id', movimentoId)
          .eq('condominio_id', condominioId)
          .select('*')
          .single(),
      );

      await aggiornaStatoCompletezzaRegistroEsercizio(condominioId, originale.esercizio_id);

      return aggiornato;
    },

    /**
     * Storna un movimento contabile registrando una scrittura contraria collegata all'originale (`storno_di_id`)
     * senza alcuna cancellazione fisica (RC-B4).
     */
    async stornaMovimento(input: StornaMovimentoInput): Promise<StornaMovimentoOutput> {
      const originale = unwrap(
        await db
          .from('movimenti_contabili')
          .select('*')
          .eq('id', input.movimentoId)
          .eq('condominio_id', input.condominioId)
          .single(),
      );

      await assertEsercizioModificabile(input.condominioId, originale.esercizio_id, 'storno movimento');

      const numeroProgressivoStorno = await prossimoNumeroProgressivo(
        input.condominioId,
        originale.esercizio_id,
      );

      const stornoGenerato = creaScritturaStorno({
        movimentoOriginale: originale,
        motivoStorno: input.motivoStorno,
        dataStorno: input.dataStorno ?? dataOggiIso(),
        dataRegistrazioneStorno: input.dataRegistrazioneStorno ?? dataOggiIso(),
        numeroProgressivoStorno,
        autoreId: input.autoreId,
      });

      const scritturaStorno = unwrap(
        await db
          .from('movimenti_contabili')
          .insert(stornoGenerato.scritturaContraria)
          .select('*')
          .single(),
      );

      const movimentoOriginaleAggiornato = unwrap(
        await db
          .from('movimenti_contabili')
          .update(stornoGenerato.patchMovimentoOriginale)
          .eq('id', originale.id)
          .eq('condominio_id', input.condominioId)
          .select('*')
          .single(),
      );

      await aggiornaStatoCompletezzaRegistroEsercizio(
        input.condominioId,
        originale.esercizio_id,
      );

      return {
        movimentoOriginaleAggiornato,
        scritturaStorno,
        saldoNettoCent: 0,
      };
    },

    /**
     * Vietato da RC-B4: i movimenti contabili non possono mai essere eliminati; usare `stornaMovimento`.
     */
    async eliminaMovimento(movimentoId?: string): Promise<never> {
      return bloccaCancellazioneMovimento(movimentoId);
    },

    // =========================================================================
    // 3. REGISTRAZIONE FATTURE FORNITORI (RC-B5)
    // =========================================================================

    /**
     * Registra una fattura fornitore nel registro di contabilità con imponibile, IVA,
     * ritenuta d'acconto (solo dato analitico: importo e aliquota, senza F24/CU/770),
     * totale, scadenza e periodo di competenza (RC-B5).
     */
    async registraFatturaFornitore(
      input: RegistraFatturaFornitoreServiceInput,
    ): Promise<RegistraFatturaFornitoreOutput> {
      let cfFornitore = input.codiceFiscaleFornitore;
      let pivaFornitore = input.partitaIvaFornitore;
      let ragioneSociale = 'Fornitore';

      if (cfFornitore === undefined && pivaFornitore === undefined) {
        const { data: fornitoreRow, error: errForn } = await db
          .from('fornitori')
          .select('id, ragione_sociale, p_iva, codice_fiscale')
          .eq('id', input.fornitoreId)
          .maybeSingle();
        if (errForn) throw errForn;
        if (!fornitoreRow) {
          throw new Error(`Fornitore "${input.fornitoreId}" non trovato in anagrafica.`);
        }
        ragioneSociale = fornitoreRow.ragione_sociale;
        cfFornitore = fornitoreRow.codice_fiscale ?? null;
        pivaFornitore = fornitoreRow.p_iva ?? null;
      }

      const fattura = calcolaEValidaFatturaFornitore({
        fornitoreId: input.fornitoreId,
        codiceFiscaleFornitore: cfFornitore,
        partitaIvaFornitore: pivaFornitore,
        numeroFattura: input.numeroFattura,
        dataFattura: input.dataFattura,
        dataScadenzaFattura: input.dataScadenzaFattura,
        competenzaDa: input.competenzaDa,
        competenzaA: input.competenzaA,
        imponibileCent: input.imponibileCent,
        ivaCent: input.ivaCent,
        aliquotaIvaPerc: input.aliquotaIvaPerc,
        ritenutaAccontoCent: input.ritenutaAccontoCent,
        ritenutaAliquotaPerc: input.ritenutaAliquotaPerc,
        totaleFatturaCent: input.totaleFatturaCent,
      });

      if (!fattura.valido) {
        throw new Error(fattura.errore ?? 'Dati fattura fornitore non validi (RC-B5).');
      }

      const dataMovimento = input.dataFattura.trim().slice(0, 10);
      const dataRegistrazione = (input.dataRegistrazione ?? dataOggiIso()).trim().slice(0, 10);

      // 0. Blocco modifiche su rendiconto approvato (RC-K7)
      await assertEsercizioModificabile(input.condominioId, input.esercizioId, 'registrazione movimento');

      const eccezioneCc = validaEccezioneContoCorrente({
        eccezioneContoCorrente: input.eccezioneContoCorrente,
        motivoEccezioneCc: input.motivoEccezioneCc,
      });
      if (!eccezioneCc.valido) {
        throw new Error(eccezioneCc.errore ?? 'Eccezione conto corrente non valida.');
      }

      const ritardoRegistrazione = rilevaRitardoRegistrazione({
        dataMovimento,
        dataRegistrazione,
      });

      const giustificativo = validaGiustificativoAllegato({
        docAllegatoId: input.docAllegatoId,
        improntaFile: input.improntaFileGiustificativo,
        contenutoFile: input.contenutoFileGiustificativo,
        tipoMime: input.tipoMimeGiustificativo,
      });
      if (!giustificativo.valido) {
        throw new Error(giustificativo.errore ?? 'Allegato fattura non valido.');
      }

      const avvisi: string[] = [];
      if (eccezioneCc.avviso) avvisi.push(eccezioneCc.avviso);
      if (ritardoRegistrazione.messaggioAlert) avvisi.push(ritardoRegistrazione.messaggioAlert);
      if (giustificativo.avviso) avvisi.push(giustificativo.avviso);

      const numeroProgressivo =
        input.numeroProgressivo ??
        (await prossimoNumeroProgressivo(input.condominioId, input.esercizioId));

      const descrizione =
        input.descrizione?.trim() ||
        `Fattura n. ${fattura.numeroFattura} — ${ragioneSociale}`;

      const statoSpesa: StatoSpesa = input.salvaComeBozza ? 'BOZZA' : 'REGISTRATA';

      const payload: TablesInsert<'movimenti_contabili'> = {
        condominio_id: input.condominioId,
        esercizio_id: input.esercizioId,
        gestione_id: input.gestioneId ?? null,
        voce_spesa_id: input.voceSpesaId ?? null,
        sottoconto_id: input.sottocontoId ?? null,
        fornitore_id: input.fornitoreId,
        numero_progressivo: numeroProgressivo,
        data: dataMovimento,
        data_registrazione: dataRegistrazione,
        importo: centsToEuro(fattura.totaleFatturaCent),
        importo_centesimi: fattura.totaleFatturaCent,
        segno: '-',
        descrizione,
        doc_allegato_id: input.docAllegatoId ?? null,
        impronta_file_giustificativo: giustificativo.improntaNormalizzata,
        tag_spesa: input.tagSpesa ?? 'ORDINARIA',
        competenza_da: fattura.competenzaDa,
        competenza_a: fattura.competenzaA,
        stato_spesa: statoSpesa,
        eccezione_conto_corrente: eccezioneCc.eccezioneContoCorrente,
        motivo_eccezione_cc: eccezioneCc.motivoEccezioneCc,
        imponibile_centesimi: fattura.imponibileCent,
        iva_centesimi: fattura.ivaCent,
        ritenuta_acconto_centesimi: fattura.ritenutaAccontoCent,
        ritenuta_aliquota_perc: fattura.ritenutaAliquotaPerc,
        numero_fattura: fattura.numeroFattura,
        data_scadenza_fattura: fattura.dataScadenzaFattura,
        versione_motore_calcolo: VERSIONE_MOTORE_CALCOLO,
        autore_id: input.autoreId ?? null,
      };

      const movimento = unwrap(
        await db.from('movimenti_contabili').insert(payload).select('*').single(),
      );

      await aggiornaStatoCompletezzaRegistroEsercizio(input.condominioId, input.esercizioId);

      return {
        movimento,
        fattura,
        ritardoRegistrazione,
        giustificativo,
        avvisi,
      };
    },

    // =========================================================================
    // 4. REGISTRAZIONE SPESA E GENERAZIONE RIGHE DI RIPARTO (RC-C1, RC-C3, RC-C4)
    // =========================================================================

    /**
     * Registra una spesa condominiale con tag obbligatorio (`ORDINARIA`/`STRAORDINARIA`),
     * periodo di competenza, validazione giustificativo e generazione atomica delle righe di riparto
     * per unità in `riparti_spese` secondo il menu "Chi paga" (RC-C1, RC-C2, RC-C3, RC-C4).
     */
    async registraSpesaConRiparto(
      input: RegistraSpesaConRipartoInput,
    ): Promise<RegistraSpesaConRipartoOutput> {
      const importoCent = normalizzaCentesimi(input.importoCent);
      if (importoCent <= 0) {
        throw new RangeError(`L'importo della spesa deve essere maggiore di zero: ${importoCent}`);
      }

      const descrizione = input.descrizione?.trim() ?? '';
      if (!descrizione) {
        throw new Error('La descrizione della spesa è obbligatoria.');
      }

      // Verifica intervallo competenza (RC-C1)
      calcolaGiorniInclusivi(input.competenzaDa, input.competenzaA);
      const competenzaDa = input.competenzaDa.trim().slice(0, 10);
      const competenzaA = input.competenzaA.trim().slice(0, 10);
      const dataMovimento = input.dataMovimento.trim().slice(0, 10);
      const dataRegistrazione = (input.dataRegistrazione ?? dataOggiIso()).trim().slice(0, 10);

      // 0. Blocco modifiche su rendiconto approvato (RC-K7)
      await assertEsercizioModificabile(input.condominioId, input.esercizioId, 'registrazione movimento');

      // 1. Se è indicata una voce di spesa dal catalogo, carica i suoi default (RC-C1, RC-C2)
      let voceCatalogo: IVoceSpesaCatalogo | null = null;
      if (input.voceSpesaId) {
        const { data: voceRow, error: errVoce } = await db
          .from('voci_spesa_catalogo')
          .select('*')
          .eq('id', input.voceSpesaId)
          .eq('condominio_id', input.condominioId)
          .maybeSingle();
        if (errVoce) throw errVoce;
        voceCatalogo = voceRow;
      }

      // 2. Risolve e valida il tag obbligatorio ORDINARIA / STRAORDINARIA con traccia di eventuale cambio (RC-C1)
      const esitoTag = risolviTagSpesaConTraccia({
        tagSpesa: input.tagSpesa,
        tagDefaultVoce: voceCatalogo?.tag_default ?? null,
        motivoCambioTag: input.motivoCambioTag,
      });

      const criterioVoce =
        voceCatalogo?.criterio_default &&
        ['TUTTI', 'PALAZZO_SCALA', 'TABELLA_SPECIFICA', 'PERSONALIZZATO', 'CONSUMI'].includes(
          voceCatalogo.criterio_default,
        )
          ? (voceCatalogo.criterio_default as CriterioChiPaga)
          : undefined;

      const chiPaga: CriterioChiPaga = input.chiPaga ?? criterioVoce ?? 'TUTTI';
      const quotaInquilinoPerc =
        input.quotaInquilinoPerc ?? Number(voceCatalogo?.quota_inquilino_default_perc ?? 0);
      const isAPeriodo = input.isAPeriodo ?? Boolean(voceCatalogo?.is_a_periodo);

      // 3. Validazione eccezione conto corrente (RC-B1), ritardo > 30gg (RC-B2) e giustificativo (RC-B3)
      const eccezioneCc = validaEccezioneContoCorrente({
        eccezioneContoCorrente: input.eccezioneContoCorrente,
        motivoEccezioneCc: input.motivoEccezioneCc,
      });
      if (!eccezioneCc.valido) {
        throw new Error(eccezioneCc.errore ?? 'Eccezione conto corrente non valida.');
      }

      const ritardoRegistrazione = rilevaRitardoRegistrazione({
        dataMovimento,
        dataRegistrazione,
      });

      const giustificativo = validaGiustificativoAllegato({
        docAllegatoId: input.docAllegatoId,
        improntaFile: input.improntaFileGiustificativo,
        contenutoFile: input.contenutoFileGiustificativo,
        tipoMime: input.tipoMimeGiustificativo,
      });
      if (!giustificativo.valido) {
        throw new Error(giustificativo.errore ?? 'Giustificativo non valido.');
      }

      // 4. Carica unità e tabella millesimale dal DB se non fornite direttamente
      const unitaCondominio =
        input.unitaCondominio ?? (await caricaUnitaCondominioPerRiparto(input.condominioId));

      let tabellaMillesimale: TabellaMillesimalePerRiparto | null =
        input.tabellaMillesimale ?? null;

      if (
        !tabellaMillesimale &&
        (chiPaga === 'TUTTI' || chiPaga === 'PALAZZO_SCALA' || chiPaga === 'TABELLA_SPECIFICA')
      ) {
        const targetTabId = input.tabellaMillesimaleId ?? voceCatalogo?.tabella_default_id ?? null;
        tabellaMillesimale = await caricaTabellaMillesimalePerRiparto(
          input.condominioId,
          targetTabId,
          chiPaga,
          input.palazzoId,
          input.scalaColonnaId,
        );
      }

      // 5. Calcola le righe di riparto secondo il menu "Chi paga" (RC-C3, RC-C4)
      const risultatoRiparto = calcolaMenuChiPaga({
        importoCent,
        chiPaga,
        unitaCondominio,
        tabellaMillesimale,
        palazzoId: input.palazzoId,
        scalaColonnaId: input.scalaColonnaId,
        personalizzato: input.personalizzato,
        consumi: input.consumi,
        tagSpesa: esitoTag.tagSpesa,
        quotaInquilinoPerc,
        isAPeriodo,
        competenzaDa,
        competenzaA,
        periodiTitolaritaPerUnita: input.periodiTitolaritaPerUnita,
      });

      const avvisi: string[] = [];
      if (esitoTag.tracciaCambioTag) avvisi.push(esitoTag.tracciaCambioTag);
      if (eccezioneCc.avviso) avvisi.push(eccezioneCc.avviso);
      if (ritardoRegistrazione.messaggioAlert) avvisi.push(ritardoRegistrazione.messaggioAlert);
      if (giustificativo.avviso) avvisi.push(giustificativo.avviso);
      avvisi.push(...risultatoRiparto.avvisi);

      const numeroProgressivo =
        input.numeroProgressivo ??
        (await prossimoNumeroProgressivo(input.condominioId, input.esercizioId));

      // Una spesa senza giustificativo resta comunque registrata in contabilità, ma è segnata "incompleta" finché manca il file (RC-B3)
      const statoSpesa: StatoSpesa = input.salvaComeBozza ? 'BOZZA' : 'REGISTRATA';

      const movPayload: TablesInsert<'movimenti_contabili'> = {
        condominio_id: input.condominioId,
        esercizio_id: input.esercizioId,
        gestione_id: input.gestioneId ?? null,
        voce_spesa_id: input.voceSpesaId ?? null,
        sottoconto_id: input.sottocontoId ?? voceCatalogo?.sottoconto_id ?? null,
        fornitore_id: input.fornitoreId ?? null,
        numero_progressivo: numeroProgressivo,
        data: dataMovimento,
        data_registrazione: dataRegistrazione,
        importo: centsToEuro(importoCent),
        importo_centesimi: importoCent,
        segno: '-',
        descrizione,
        doc_allegato_id: input.docAllegatoId ?? null,
        impronta_file_giustificativo: giustificativo.improntaNormalizzata,
        tag_spesa: esitoTag.tagSpesa,
        competenza_da: competenzaDa,
        competenza_a: competenzaA,
        chi_paga: chiPaga,
        tabella_millesimale_id: risultatoRiparto.tabellaMillesimaleId,
        versione_tabella: risultatoRiparto.versioneTabella,
        palazzo_id: input.palazzoId ?? null,
        scala_colonna_id: input.scalaColonnaId ?? null,
        atto_deroga_tipo: (risultatoRiparto.attoDeroga?.tipo as AttoDerogaTipo | undefined) ?? null,
        atto_deroga_data: risultatoRiparto.attoDeroga?.data ?? null,
        atto_deroga_numero: risultatoRiparto.attoDeroga?.numero ?? null,
        motivazione_deroga: risultatoRiparto.attoDeroga?.motivazione ?? null,
        delibera_riferimento: input.deliberaRiferimento ?? null,
        stato_spesa: statoSpesa,
        eccezione_conto_corrente: eccezioneCc.eccezioneContoCorrente,
        motivo_eccezione_cc: eccezioneCc.motivoEccezioneCc,
        imponibile_centesimi:
          input.imponibileCent !== undefined && input.imponibileCent !== null
            ? normalizzaCentesimi(input.imponibileCent)
            : null,
        iva_centesimi:
          input.ivaCent !== undefined && input.ivaCent !== null
            ? normalizzaCentesimi(input.ivaCent)
            : null,
        ritenuta_acconto_centesimi:
          input.ritenutaAccontoCent !== undefined && input.ritenutaAccontoCent !== null
            ? normalizzaCentesimi(input.ritenutaAccontoCent)
            : null,
        ritenuta_aliquota_perc: input.ritenutaAliquotaPerc ?? null,
        numero_fattura: input.numeroFattura ?? null,
        data_scadenza_fattura: input.dataScadenzaFattura ?? null,
        fondo_id: input.fondoId ?? null,
        versione_motore_calcolo: VERSIONE_MOTORE_CALCOLO,
        autore_id: input.autoreId ?? null,
      };

      const movimento = unwrap(
        await db.from('movimenti_contabili').insert(movPayload).select('*').single(),
      );

      const righeRipartoPayload: TablesInsert<'riparti_spese'>[] =
        risultatoRiparto.righeRiparto.map((r) => ({
          condominio_id: input.condominioId,
          movimento_id: movimento.id,
          unita_id: r.unitaId,
          utente_id: r.utenteId,
          soggetto_id: r.soggettoId,
          tabella_millesimale_id: r.tabellaMillesimaleId,
          versione_tabella: r.versioneTabella,
          valore_unitario: r.valoreUnitario,
          somma_valori_partecipanti: r.sommaValoriPartecipanti,
          giorni_titolarita: r.giorniTitolarita,
          giorni_periodo: r.giorniPeriodo,
          quota_calcolata_centesimi: r.quotaCalcolataCent,
          resto_arrotondamento_centesimi: r.restoArrotondamentoCent,
          importo_quota_centesimi: r.importoQuotaCent,
          quota_proprietario_centesimi: r.quotaProprietarioCent,
          quota_conduttore_centesimi: r.quotaConduttoreCent,
          quota_usufruttuario_centesimi: r.quotaUsufruttuarioCent,
          da_conguagliare: r.daConguagliare,
          versione_motore_calcolo: r.versioneMotoreCalcolo,
          autore_id: input.autoreId ?? null,
        }));

      const riparti = unwrap(
        await db.from('riparti_spese').insert(righeRipartoPayload).select('*'),
      );

      await aggiornaStatoCompletezzaRegistroEsercizio(input.condominioId, input.esercizioId);

      return {
        movimento,
        riparti,
        risultatoRiparto,
        ritardoRegistrazione,
        giustificativo,
        eccezioneCc,
        avvisi,
      };
    },

    /** Alias di `registraSpesaConRiparto`. */
    async registraSpesa(
      input: RegistraSpesaConRipartoInput,
    ): Promise<RegistraSpesaConRipartoOutput> {
      return this.registraSpesaConRiparto(input);
    },

    // =========================================================================
    // 5. CICLO DI VITA DEL PREVENTIVO (RC-D1, RC-D2, RC-D5)
    // =========================================================================

    /**
     * Elenca i preventivi del condominio per esercizio e/o gestione, ordinati per versione decrescente.
     */
    async listPreventivi(
      condominioId: string,
      filtri: {
        esercizioId?: string;
        gestioneId?: string;
        stato?: StatoPreventivo;
      } = {},
    ): Promise<IPreventivo[]> {
      let query = db
        .from('preventivi')
        .select('*')
        .eq('condominio_id', condominioId);

      if (filtri.esercizioId) query = query.eq('esercizio_id', filtri.esercizioId);
      if (filtri.gestioneId) query = query.eq('gestione_id', filtri.gestioneId);
      if (filtri.stato) query = query.eq('stato', filtri.stato);

      return unwrap(await query.order('versione', { ascending: false }));
    },

    /**
     * Carica un preventivo con tutte le sue voci previsionali (`preventivi_voci`).
     */
    async getPreventivoConVoci(
      preventivoId: string,
      condominioId: string,
    ): Promise<{ preventivo: IPreventivo; voci: IPreventivoVoce[] } | null> {
      const { data: preventivo, error } = await db
        .from('preventivi')
        .select('*')
        .eq('id', preventivoId)
        .eq('condominio_id', condominioId)
        .maybeSingle();
      if (error) throw error;
      if (!preventivo) return null;

      const voci = unwrap(
        await db
          .from('preventivi_voci')
          .select('*')
          .eq('preventivo_id', preventivoId)
          .eq('condominio_id', condominioId),
      );

      return { preventivo, voci };
    },

    /**
     * Crea un nuovo preventivo in stato `BOZZA` e le relative righe in `preventivi_voci` (RC-D2).
     */
    async creaPreventivo(
      input: CreaPreventivoServiceInput,
    ): Promise<CreaPreventivoServiceOutput> {
      const totaleDaVoci = calcolaTotalePreventivoDaVoci(input.voci);
      const totalePrevistoCent =
        input.totalePrevistoCent !== undefined
          ? normalizzaCentesimi(input.totalePrevistoCent)
          : totaleDaVoci;

      if (input.voci.length > 0 && totalePrevistoCent !== totaleDaVoci) {
        throw new Error(
          `Il totale del preventivo (${totalePrevistoCent} cent) non coincide con la somma delle voci (${totaleDaVoci} cent).`,
        );
      }

      const prevPayload: TablesInsert<'preventivi'> = {
        condominio_id: input.condominioId,
        esercizio_id: input.esercizioId,
        gestione_id: input.gestioneId ?? null,
        versione: input.versione ?? 1,
        stato: 'BOZZA',
        totale_previsto_centesimi: totalePrevistoCent,
        data_approvazione: null,
        delibera_approvazione: null,
        precedente_id: input.precedenteId ?? null,
        note: input.note ?? null,
        autore_id: input.autoreId ?? null,
      };

      const preventivo = unwrap(
        await db.from('preventivi').insert(prevPayload).select('*').single(),
      );

      let voci: IPreventivoVoce[] = [];
      if (input.voci.length > 0) {
        const vociPayload: TablesInsert<'preventivi_voci'>[] = input.voci.map((v) => ({
          condominio_id: input.condominioId,
          preventivo_id: preventivo.id,
          voce_spesa_id: v.voceSpesaId ?? null,
          sottoconto_id: v.sottocontoId ?? null,
          tabella_millesimale_id: v.tabellaMillesimaleId ?? null,
          versione_tabella: v.versioneTabella ?? 1,
          criterio_ripartizione: v.criterioRipartizione ?? 'TUTTI',
          descrizione: v.descrizione.trim(),
          importo_previsto_centesimi: normalizzaCentesimi(v.importoPrevistoCent),
        }));
        voci = unwrap(
          await db.from('preventivi_voci').insert(vociPayload).select('*'),
        );
      }

      return { preventivo, voci };
    },

    /**
     * Approva formalmente un preventivo in stato `BOZZA` registrando data assemblea e delibera (RC-D2).
     * Se esiste una versione precedente in stato `APPROVATO` per la stessa gestione/esercizio,
     * la transita automaticamente nello stato `SUPERATO` senza alterarne i dati storici (RC-D5)
     * e traccia l'operazione in `audit_logs` (RC-M1).
     */
    async approvaPreventivo(
      input: ApprovaPreventivoServiceInput,
    ): Promise<ApprovaPreventivoServiceOutput> {
      const bozza = unwrap(
        await db
          .from('preventivi')
          .select('*')
          .eq('id', input.preventivoId)
          .eq('condominio_id', input.condominioId)
          .single(),
      );

      // Cerca eventuale versione precedente attualmente APPROVATO per lo stesso esercizio e gestione
      let precedenteApprovato: IPreventivo | null = null;
      if (bozza.precedente_id) {
        const { data: prevById, error: errPrev } = await db
          .from('preventivi')
          .select('*')
          .eq('id', bozza.precedente_id)
          .eq('condominio_id', input.condominioId)
          .maybeSingle();
        if (errPrev) throw errPrev;
        if (prevById && prevById.stato === 'APPROVATO') {
          precedenteApprovato = prevById;
        }
      } else {
        let queryPrev = db
          .from('preventivi')
          .select('*')
          .eq('condominio_id', input.condominioId)
          .eq('esercizio_id', bozza.esercizio_id)
          .eq('stato', 'APPROVATO');
        if (bozza.gestione_id) {
          queryPrev = queryPrev.eq('gestione_id', bozza.gestione_id);
        } else {
          queryPrev = queryPrev.is('gestione_id', null);
        }
        const candidati = unwrap(await queryPrev);
        precedenteApprovato = candidati.find((c) => c.id !== bozza.id) ?? null;
      }

      const esito = approvaPreventivoLogic({
        preventivo: bozza,
        dataAssemblea: input.dataAssemblea,
        deliberaRiferimento: input.deliberaRiferimento,
        preventivoPrecedenteApprovato: precedenteApprovato,
        autoreId: input.autoreId ?? bozza.autore_id,
      });

      let preventivoSuperato: IPreventivo | null = null;
      if (esito.preventivoSuperato) {
        preventivoSuperato = unwrap(
          await db
            .from('preventivi')
            .update({ stato: 'SUPERATO' })
            .eq('id', esito.preventivoSuperato.id)
            .eq('condominio_id', input.condominioId)
            .select('*')
            .single(),
        );
      }

      const preventivoApprovato = unwrap(
        await db
          .from('preventivi')
          .update({
            stato: 'APPROVATO',
            versione: esito.preventivoApprovato.versione,
            data_approvazione: esito.preventivoApprovato.data_approvazione,
            delibera_approvazione: esito.preventivoApprovato.delibera_approvazione,
            precedente_id: esito.preventivoApprovato.precedente_id,
            autore_id: esito.preventivoApprovato.autore_id,
          })
          .eq('id', bozza.id)
          .eq('condominio_id', input.condominioId)
          .select('*')
          .single(),
      );

      const auditLog = await registraEventoAudit(esito.eventoAudit);

      return {
        preventivoApprovato,
        preventivoSuperato,
        auditLog,
      };
    },

    /**
     * Crea una nuova versione di un preventivo esistente per una variazione in corso d'esercizio (RC-D5),
     * lasciando intatti gli importi della versione precedente e registrando l'evento in `audit_logs`.
     */
    async creaNuovaVersionePreventivo(
      input: CreaNuovaVersionePreventivoServiceInput,
    ): Promise<CreaNuovaVersionePreventivoServiceOutput> {
      const precedente = unwrap(
        await db
          .from('preventivi')
          .select('*')
          .eq('id', input.preventivoPrecedenteId)
          .eq('condominio_id', input.condominioId)
          .single(),
      );

      const esito = creaNuovaVersionePreventivoLogic({
        preventivoPrecedente: precedente,
        nuovoId: `${precedente.id}-v${(precedente.versione ?? 1) + 1}`,
        voci: input.voci,
        nuovoTotalePrevistoCent: input.nuovoTotalePrevistoCent,
        note: input.note,
        approvaSubito: input.approvaSubito,
        dataAssemblea: input.dataAssemblea,
        deliberaRiferimento: input.deliberaRiferimento,
        autoreId: input.autoreId,
      });

      let preventivoPrecedente = precedente;
      if (esito.preventivoPrecedenteAggiornato.stato === 'SUPERATO' && precedente.stato !== 'SUPERATO') {
        preventivoPrecedente = unwrap(
          await db
            .from('preventivi')
            .update({ stato: 'SUPERATO' })
            .eq('id', precedente.id)
            .eq('condominio_id', input.condominioId)
            .select('*')
            .single(),
        );
      }

      const nuovoPreventivo = unwrap(
        await db
          .from('preventivi')
          .insert({
            condominio_id: esito.nuovoPreventivo.condominio_id,
            esercizio_id: esito.nuovoPreventivo.esercizio_id,
            gestione_id: esito.nuovoPreventivo.gestione_id,
            versione: esito.nuovoPreventivo.versione,
            stato: esito.nuovoPreventivo.stato,
            totale_previsto_centesimi: esito.nuovoPreventivo.totale_previsto_centesimi,
            data_approvazione: esito.nuovoPreventivo.data_approvazione,
            delibera_approvazione: esito.nuovoPreventivo.delibera_approvazione,
            precedente_id: precedente.id,
            note: esito.nuovoPreventivo.note,
            autore_id: esito.nuovoPreventivo.autore_id,
          })
          .select('*')
          .single(),
      );

      let voci: IPreventivoVoce[] = [];
      if (input.voci && input.voci.length > 0) {
        const vociPayload: TablesInsert<'preventivi_voci'>[] = input.voci.map((v) => ({
          condominio_id: input.condominioId,
          preventivo_id: nuovoPreventivo.id,
          voce_spesa_id: v.voceSpesaId ?? null,
          sottoconto_id: v.sottocontoId ?? null,
          tabella_millesimale_id: v.tabellaMillesimaleId ?? null,
          versione_tabella: v.versioneTabella ?? 1,
          criterio_ripartizione: v.criterioRipartizione ?? 'TUTTI',
          descrizione: v.descrizione.trim(),
          importo_previsto_centesimi: normalizzaCentesimi(v.importoPrevistoCent),
        }));
        voci = unwrap(
          await db.from('preventivi_voci').insert(vociPayload).select('*'),
        );
      }

      const auditLog = await registraEventoAudit({
        ...esito.eventoAudit,
        recordId: nuovoPreventivo.id,
      });

      return {
        nuovoPreventivo,
        voci,
        preventivoPrecedente,
        auditLog,
      };
    },

    /**
     * Aggiorna le note di un preventivo solo se ancora in stato `BOZZA`;
     * se è `APPROVATO` o `SUPERATO` solleva `ErrorePreventivoImmutabile` (RC-D5).
     */
    async aggiornaPreventivoBozza(
      preventivoId: string,
      condominioId: string,
      patch: { note?: string | null; totalePrevistoCent?: CentesimiInput },
    ): Promise<IPreventivo> {
      const esistente = unwrap(
        await db
          .from('preventivi')
          .select('*')
          .eq('id', preventivoId)
          .eq('condominio_id', condominioId)
          .single(),
      );

      assertPreventivoModificabile(esistente);

      const updatePayload: TablesUpdate<'preventivi'> = {};
      if (patch.note !== undefined) updatePayload.note = patch.note;
      if (patch.totalePrevistoCent !== undefined) {
        updatePayload.totale_previsto_centesimi = normalizzaCentesimi(patch.totalePrevistoCent);
      }

      return unwrap(
        await db
          .from('preventivi')
          .update(updatePayload)
          .eq('id', preventivoId)
          .eq('condominio_id', condominioId)
          .select('*')
          .single(),
      );
    },

    // =========================================================================
    // 6. CALCOLO QUOTE RATEALI E GENERAZIONE PIANO RATE + BOLLETTINI BOZZA (RC-D3, RC-D4, T13, T16)
    // =========================================================================

    /**
     * Calcola in pura logica le quote rateali per unità e soggetto pagante e i bollettini multi-riga
     * senza scrivere nel database (utile per l'anteprima prima della conferma dell'amministratore, RC-D3, RC-E3, T13).
     */
    async calcolaQuoteRateali(
      input: GeneraPianoRateServiceInput,
    ): Promise<GeneraPianoRateOutput> {
      const preventivo = unwrap(
        await db
          .from('preventivi')
          .select('*')
          .eq('id', input.preventivoId)
          .eq('condominio_id', input.condominioId)
          .single(),
      );

      let unita = input.unita ? [...input.unita] : undefined;
      if (!unita) {
        const unitaRiparto = await caricaUnitaCondominioPerRiparto(input.condominioId);
        const tab = await caricaTabellaMillesimalePerRiparto(
          input.condominioId,
          input.tabellaMillesimaleId,
        );
        const millesimiMap = new Map(tab.quote.map((q) => [q.unitaId, q.millesimi]));

        unita = unitaRiparto.map((u) => ({
          unitaId: u.id,
          interno: u.interno,
          unitaInterno: u.interno,
          millesimi: millesimiMap.get(u.id) ?? 0,
          utenteId: u.utenteId,
          soggettoId: u.soggettoId,
          intestazioneDestinatario: u.intestazioneDestinatario ?? undefined,
        }));
      }

      const annoBollettini =
        input.annoBollettini ?? Number(new Date().toISOString().slice(0, 4));
      const primoProgressivo =
        input.primoProgressivoBollettino ??
        (await prossimoProgressivoBollettino(input.condominioId, annoBollettini));

      const gestioneIdEffettiva = input.gestioneId ?? preventivo.gestione_id ?? null;
      let tipoGestioneEffettivo: TipoGestioneEsercizio = input.tipoGestione ?? 'ORDINARIA';
      let importoLavoriStraordinariCent = input.importoLavoriStraordinariCent;
      let fondoSpecialeCostituito = input.fondoSpecialeCostituito;
      let importoFondoSpecialeCent = input.importoFondoSpecialeCent;

      // Se la gestione non ha i parametri del fondo speciale passati in memoria, li risolve da gestioni_esercizio / fondi (RC-J2, T7)
      if (
        gestioneIdEffettiva &&
        importoLavoriStraordinariCent === undefined &&
        fondoSpecialeCostituito === undefined &&
        importoFondoSpecialeCent === undefined
      ) {
        const { data: gestRow } = await db
          .from('gestioni_esercizio')
          .select('*')
          .eq('id', gestioneIdEffettiva)
          .eq('condominio_id', input.condominioId)
          .maybeSingle();

        if (gestRow) {
          tipoGestioneEffettivo = input.tipoGestione ?? gestRow.tipo;
          if (tipoGestioneEffettivo === 'STRAORDINARIA') {
            importoLavoriStraordinariCent =
              gestRow.importo_lavori_centesimi ?? preventivo.totale_previsto_centesimi;
            if (gestRow.fondo_speciale_id) {
              const { data: fondoRow } = await db
                .from('fondi')
                .select('*')
                .eq('id', gestRow.fondo_speciale_id)
                .eq('condominio_id', input.condominioId)
                .maybeSingle();
              if (fondoRow && fondoRow.tipo === 'SPECIALE' && fondoRow.stato !== 'CHIUSO') {
                fondoSpecialeCostituito = true;
                importoFondoSpecialeCent = fondoRow.importo_obiettivo_centesimi;
              } else {
                fondoSpecialeCostituito = false;
                importoFondoSpecialeCent = 0;
              }
            } else {
              fondoSpecialeCostituito = false;
              importoFondoSpecialeCent = 0;
            }
          }
        }
      }

      if (
        tipoGestioneEffettivo === 'STRAORDINARIA' &&
        (importoLavoriStraordinariCent !== undefined ||
          fondoSpecialeCostituito !== undefined ||
          importoFondoSpecialeCent !== undefined)
      ) {
        assertFondoSpecialeCostituitoPerRateStraordinarieLogic({
          tipoGestione: 'STRAORDINARIA',
          importoLavoriDeliberatiCent: importoLavoriStraordinariCent,
          fondoSpecialeCostituito,
          importoFondoSpecialeDeliberatoCent: importoFondoSpecialeCent,
        });
      }

      return generaPianoRate({
        condominioId: input.condominioId,
        esercizioId: input.esercizioId,
        preventivoId: preventivo.id,
        versionePreventivo: preventivo.versione ?? 1,
        statoPreventivo: preventivo.stato,
        gestioneId: gestioneIdEffettiva,
        tipoGestione: tipoGestioneEffettivo,
        importoPreventivoCent: preventivo.totale_previsto_centesimi,
        vociPreventivo: input.vociPreventivo,
        unita,
        scadenze: input.scadenzeRate,
        override: input.overridePreventivoNonApprovato,
        emessaConOverride: input.emessaConOverride,
        motivoOverride: input.motivoOverride,
        deliberaOverride: input.deliberaOverride,
        importoLavoriStraordinariCent,
        fondoSpecialeCostituito,
        importoFondoSpecialeCent,
        annoBollettini,
        numeroProgressivoInizialeBollettini: primoProgressivo,
        autoreId: input.autoreId ?? preventivo.autore_id,
      });
    },

    /**
     * Genera il piano rate (`rate_testata` e `rate_dettaglio`) e i relativi bollettini in stato `BOZZA`
     * (`bollettini` e `bollettini_righe`), raggruppando più unità dello stesso proprietario in un unico
     * bollettino multi-riga per scadenza (RC-D3, RC-E1, T13).
     * Blocca l'emissione se il preventivo non è approvato salvo override motivato e tracciato in `audit_logs` (RC-D4, T16).
     */
    async generaPianoRateEBozzeBollettini(
      input: GeneraPianoRateServiceInput,
    ): Promise<GeneraPianoRateServiceOutput> {
      const preventivo = unwrap(
        await db
          .from('preventivi')
          .select('*')
          .eq('id', input.preventivoId)
          .eq('condominio_id', input.condominioId)
          .single(),
      );

      const pianoCalcolato = await this.calcolaQuoteRateali(input);

      // Se le rate sono state generate da un preventivo BOZZA con override, registra subito l'evento in audit_logs (RC-D4, T16)
      let auditLogOverride: IAuditLog | null = null;
      if (pianoCalcolato.validazionePreventivo.eventoAudit) {
        auditLogOverride = await registraEventoAudit(
          pianoCalcolato.validazionePreventivo.eventoAudit,
        );
      }

      const rateTestataInserite: IRataTestata[] = [];
      const rateDettaglioInserite: IRataDettaglio[] = [];
      // Mappa `(numeroRata, unitaId)` -> `rata_dettaglio.id` per collegare le righe dei bollettini
      const mappaRataDettaglioId = new Map<string, string>();

      for (const rataGen of pianoCalcolato.rateTestata) {
        const testataPayload: TablesInsert<'rate_testata'> = {
          condominio_id: input.condominioId,
          esercizio_id: input.esercizioId,
          gestione_id: input.gestioneId ?? preventivo.gestione_id,
          preventivo_id: preventivo.id,
          versione_preventivo: preventivo.versione ?? 1,
          stato_preventivo: pianoCalcolato.statoPreventivo,
          data_approvazione_preventivo: preventivo.data_approvazione,
          delibera_approvazione: preventivo.delibera_approvazione,
          emessa_con_override: rataGen.emessaConOverride,
          motivo_override: rataGen.motivoOverride,
          delibera_override: rataGen.deliberaOverride,
          numero_rata: rataGen.numeroRata,
          percentuale_preventivo: rataGen.percentualePreventivo,
          tabella_millesimale_id: input.tabellaMillesimaleId ?? null,
          data_scadenza: rataGen.dataScadenza,
          descrizione: rataGen.descrizione,
          pubblicata: Boolean(input.pubblicaSubitoRate),
          autore_id: input.autoreId ?? null,
        };

        const testataRow = unwrap(
          await db.from('rate_testata').insert(testataPayload).select('*').single(),
        );
        rateTestataInserite.push(testataRow);

        const dettagliPayload: TablesInsert<'rate_dettaglio'>[] = rataGen.dettagli.map(
          (d) => ({
            condominio_id: input.condominioId,
            rata_testata_id: testataRow.id,
            unita_id: d.unitaId,
            utente_id: d.utenteId,
            soggetto_id: d.soggettoId,
            obbligato_in_solido_utente_id: null,
            importo_dovuto: d.importoDovutoEuro,
            importo_pagato: 0,
            importo_dovuto_centesimi: d.importoDovutoCent,
            importo_pagato_centesimi: 0,
            stato: 'DA_PAGARE',
            stato_rata_modello: d.statoRataModello,
            data_esigibilita: d.dataEsigibilita,
            versione_motore_calcolo: d.versioneMotoreCalcolo,
            autore_id: input.autoreId ?? null,
          }),
        );

        const dettagliRows = unwrap(
          await db.from('rate_dettaglio').insert(dettagliPayload).select('*'),
        );
        rateDettaglioInserite.push(...dettagliRows);

        for (const dRow of dettagliRows) {
          mappaRataDettaglioId.set(`${rataGen.numeroRata}::${dRow.unita_id}`, dRow.id);
        }
      }

      // Inserimento bollettini in stato BOZZA e relative righe (raggruppate per proprietario con più unità, T13)
      const descrizioniRataByNumero = new Map<number, string>(
        pianoCalcolato.rateTestata.map((rt) => [rt.numeroRata, rt.descrizione]),
      );
      const bollettiniBozza: Array<{ bollettino: IBollettino; righe: IBollettinoRiga[] }> = [];

      for (const bollGen of pianoCalcolato.bollettiniProposti) {
        const descRata =
          bollGen.righe[0]?.numeroRata != null
            ? descrizioniRataByNumero.get(bollGen.righe[0].numeroRata)
            : undefined;
        const causaleVersamento = descRata
          ? `${descRata} — Avviso n. ${bollGen.numeroProgressivo}/${bollGen.anno}`
          : `Bollettino n. ${bollGen.numeroProgressivo}/${bollGen.anno} — ${bollGen.intestazioneDestinatario}`;

        const bollPayload: TablesInsert<'bollettini'> = {
          condominio_id: input.condominioId,
          esercizio_id: input.esercizioId,
          anno: bollGen.anno,
          numero_progressivo: bollGen.numeroProgressivo,
          destinatario_utente_id: bollGen.destinatarioUtenteId,
          destinatario_soggetto_id: bollGen.destinatarioSoggettoId,
          intestazione_destinatario: bollGen.intestazioneDestinatario,
          totale_centesimi: bollGen.totaleCent,
          importo_pagato_centesimi: 0,
          data_emissione: null,
          data_scadenza: bollGen.dataScadenza,
          stato: 'BOZZA',
          iban_accredito: input.ibanAccredito ?? null,
          causale_versamento: causaleVersamento,
          versione: 1,
          versione_lock: 1,
          versione_motore_calcolo: bollGen.versioneMotoreCalcolo,
          autore_id: input.autoreId ?? null,
        };

        const bollettinoRow = unwrap(
          await db.from('bollettini').insert(bollPayload).select('*').single(),
        );

        const righePayload: TablesInsert<'bollettini_righe'>[] = bollGen.righe.map((r) => {
          const rataDettId =
            mappaRataDettaglioId.get(`${r.numeroRata}::${r.unitaId}`) ?? null;
          return {
            condominio_id: input.condominioId,
            bollettino_id: bollettinoRow.id,
            rata_dettaglio_id: rataDettId,
            unita_id: r.unitaId,
            gestione_id: r.gestioneId,
            descrizione: r.descrizione,
            importo_centesimi: r.importoCent,
            data_scadenza: r.dataScadenza,
          };
        });

        const righeRows = unwrap(
          await db.from('bollettini_righe').insert(righePayload).select('*'),
        );

        bollettiniBozza.push({
          bollettino: bollettinoRow,
          righe: righeRows,
        });
      }

      return {
        pianoCalcolato,
        rateTestata: rateTestataInserite,
        rateDettaglio: rateDettaglioInserite,
        bollettiniBozza,
        auditLogOverride,
        avvisi: pianoCalcolato.avvisi,
      };
    },

    /** Alias di `generaPianoRateEBozzeBollettini`. */
    async calcolaECreaPianoRate(
      input: GeneraPianoRateServiceInput,
    ): Promise<GeneraPianoRateServiceOutput> {
      return this.generaPianoRateEBozzeBollettini(input);
    },

    /**
     * Elenca le gestioni (ordinaria, straordinaria, riscaldamento) configurate per un esercizio.
     */
    async listGestioniEsercizio(
      condominioId: string,
      esercizioId: string,
    ): Promise<IGestioneEsercizio[]> {
      return unwrap(
        await db
          .from('gestioni_esercizio')
          .select('*')
          .eq('condominio_id', condominioId)
          .eq('esercizio_id', esercizioId)
          .order('created_at', { ascending: true }),
      );
    },

    /**
     * Genera i bollettini dedicati a una Spesa Straordinaria (rata unica o piano rateale separato),
     * riutilizzando l'eventuale ripartizione già salvata sul movimento oppure ripartendo per millesimi.
     */
    async generaBollettiniSpesaStraordinaria(
      input: GeneraBollettiniSpesaStraordinariaServiceInput,
    ): Promise<GeneraBollettiniSpesaStraordinariaServiceOutput> {
      const importoTotaleCent = normalizzaCentesimi(input.importoTotaleCent);
      const titoloInput = (input.titoloSpesa ?? '').trim();
      if (titoloInput.length < 2) {
        throw new Error('Inserisci una descrizione valida (almeno 2 caratteri) per la spesa straordinaria.');
      }
      if (importoTotaleCent <= 0) {
        throw new RangeError('L’importo totale della spesa straordinaria deve essere maggiore di zero.');
      }

      let unita = input.unita ? [...input.unita] : undefined;
      if (!unita) {
        const unitaRiparto = await caricaUnitaCondominioPerRiparto(input.condominioId);
        const tab = await caricaTabellaMillesimalePerRiparto(
          input.condominioId,
          input.tabellaMillesimaleId,
        );
        const millesimiMap = new Map(tab.quote.map((q) => [q.unitaId, q.millesimi]));

        unita = unitaRiparto.map((u) => ({
          unitaId: u.id,
          interno: u.interno,
          unitaInterno: u.interno,
          millesimi: millesimiMap.get(u.id) ?? 0,
          utenteId: u.utenteId,
          soggettoId: u.soggettoId,
          intestazioneDestinatario: u.intestazioneDestinatario ?? undefined,
        }));
      }

      let quoteEsplicite = input.quoteEsplicitePerUnita
        ? [...input.quoteEsplicitePerUnita]
        : undefined;
      if (!quoteEsplicite && input.movimentoId) {
        const { data: ripartiRows } = await db
          .from('riparti_spese')
          .select('unita_id, importo_quota_centesimi')
          .eq('movimento_id', input.movimentoId)
          .eq('condominio_id', input.condominioId);
        if (ripartiRows && ripartiRows.length > 0) {
          const sommaRiparti = ripartiRows.reduce(
            (acc, r) => normalizzaCentesimi(acc + (r.importo_quota_centesimi ?? 0)),
            0,
          );
          if (sommaRiparti === importoTotaleCent) {
            quoteEsplicite = ripartiRows.map((r) => ({
              unitaId: r.unita_id,
              quotaTotaleCent: r.importo_quota_centesimi,
            }));
          }
        }
      }

      const annoBollettini =
        input.annoBollettini ?? Number(new Date().toISOString().slice(0, 4));
      const primoProgressivo =
        input.primoProgressivoBollettino ??
        (await prossimoProgressivoBollettino(input.condominioId, annoBollettini));

      const titoloPulito =
        titoloInput.replace(/^spesa\s+straordinaria\s*[—–-]\s*/i, '').trim() || titoloInput;

      // Se richiesto di accorpare dentro una rata esistente in bozza, valida subito la rata target e carica le bozze
      const isAccorpa = input.modalitaBollettino === 'ACCORPA_IN_RATA';
      let scadenzeEffettive = input.scadenzeRate;
      const candidateBozze: Array<{ bollettino: IBollettino; unitaIds: Set<string> }> = [];

      if (isAccorpa) {
        if (!input.rataTestataTargetId) {
          throw new Error('Seleziona la rata in bozza in cui accorpare la spesa straordinaria.');
        }
        const targetTestata = unwrap(
          await db
            .from('rate_testata')
            .select('*')
            .eq('id', input.rataTestataTargetId)
            .single(),
        );
        const dettTarget = unwrap(
          await db
            .from('rate_dettaglio')
            .select('id, unita_id, bollettino_id')
            .eq('rata_testata_id', targetTestata.id),
        );
        const dettIdsTarget = dettTarget.map((d) => d.id);
        const righeTarget = dettIdsTarget.length
          ? unwrap(
              await db
                .from('bollettini_righe')
                .select('*')
                .eq('condominio_id', input.condominioId)
                .in('rata_dettaglio_id', dettIdsTarget),
            )
          : [];
        const bollIdsTarget = Array.from(
          new Set([
            ...righeTarget.map((r) => r.bollettino_id),
            ...dettTarget
              .map((d) => d.bollettino_id)
              .filter((id): id is string => typeof id === 'string' && id.length > 0),
          ]),
        );
        const bozzeRaw = bollIdsTarget.length
          ? unwrap(
              await db
                .from('bollettini')
                .select('*')
                .eq('condominio_id', input.condominioId)
                .in('id', bollIdsTarget),
            ).filter((b) => b.stato === 'BOZZA' || b.stato === 'VERIFICATO')
          : [];

        if (bozzeRaw.length === 0) {
          throw new Error(
            'La rata selezionata non ha bollettini in bozza su cui accorpare la spesa straordinaria. Scegli un’altra rata in bozza oppure genera bollettini a parte.',
          );
        }

        const tutteRigheBozze = unwrap(
          await db
            .from('bollettini_righe')
            .select('bollettino_id, unita_id')
            .eq('condominio_id', input.condominioId)
            .in(
              'bollettino_id',
              bozzeRaw.map((b) => b.id),
            ),
        );
        for (const b of bozzeRaw) {
          const unitSet = new Set<string>(
            tutteRigheBozze.filter((r) => r.bollettino_id === b.id).map((r) => r.unita_id),
          );
          for (const d of dettTarget) {
            if (d.bollettino_id === b.id) unitSet.add(d.unita_id);
          }
          candidateBozze.push({ bollettino: b, unitaIds: unitSet });
        }

        scadenzeEffettive = [
          {
            numeroRata: 1,
            dataScadenza: targetTestata.data_scadenza,
            percentuale: 100,
          },
        ];
      }

      const gestione = unwrap(
        await db
          .from('gestioni_esercizio')
          .insert({
            condominio_id: input.condominioId,
            esercizio_id: input.esercizioId,
            tipo: 'STRAORDINARIA',
            nome: titoloPulito,
            descrizione: titoloPulito,
            delibera_riferimento: input.deliberaRiferimento?.trim() || null,
            data_delibera: input.dataDelibera || null,
            importo_lavori_centesimi: importoTotaleCent,
            stato: 'ATTIVA',
            autore_id: input.autoreId ?? null,
          })
          .select('*')
          .single(),
      );

      const pianoCalcolato = generaPianoRateSpesaStraordinaria({
        condominioId: input.condominioId,
        esercizioId: input.esercizioId,
        gestioneId: gestione.id,
        titoloSpesa: titoloPulito,
        importoTotaleCent,
        unita,
        quoteEsplicitePerUnita: quoteEsplicite,
        scadenze: scadenzeEffettive,
        dataScadenzaDefault: input.dataScadenzaDefault,
        numeroProgressivoInizialeBollettini: primoProgressivo,
        annoBollettini,
      });

      const rateTestataInserite: IRataTestata[] = [];
      const rateDettaglioInserite: IRataDettaglio[] = [];
      const mappaRataDettaglioId = new Map<string, string>();

      for (const rataGen of pianoCalcolato.rateTestata) {
        const testataPayload: TablesInsert<'rate_testata'> = {
          condominio_id: input.condominioId,
          esercizio_id: input.esercizioId,
          gestione_id: gestione.id,
          preventivo_id: null,
          versione_preventivo: 1,
          stato_preventivo: 'APPROVATO',
          data_approvazione_preventivo: input.dataDelibera || null,
          delibera_approvazione: input.deliberaRiferimento?.trim() || null,
          emessa_con_override: false,
          motivo_override: null,
          delibera_override: null,
          numero_rata: rataGen.numeroRata,
          percentuale_preventivo: rataGen.percentualePreventivo,
          tabella_millesimale_id: input.tabellaMillesimaleId ?? null,
          data_scadenza: rataGen.dataScadenza,
          descrizione: rataGen.descrizione,
          pubblicata: isAccorpa ? false : Boolean(input.pubblicaSubitoRate),
          autore_id: input.autoreId ?? null,
        };

        const testataRow = unwrap(
          await db.from('rate_testata').insert(testataPayload).select('*').single(),
        );
        rateTestataInserite.push(testataRow);

        const dettagliPayload: TablesInsert<'rate_dettaglio'>[] = rataGen.dettagli.map(
          (d) => ({
            condominio_id: input.condominioId,
            rata_testata_id: testataRow.id,
            unita_id: d.unitaId,
            utente_id: d.utenteId,
            soggetto_id: d.soggettoId,
            obbligato_in_solido_utente_id: null,
            importo_dovuto: centsToEuro(d.importoDovutoCent),
            importo_pagato: 0,
            importo_dovuto_centesimi: d.importoDovutoCent,
            importo_pagato_centesimi: 0,
            stato: 'DA_PAGARE',
            stato_rata_modello: d.statoRataModello,
            data_esigibilita: d.dataEsigibilita,
            versione_motore_calcolo: d.versioneMotoreCalcolo,
            autore_id: input.autoreId ?? null,
          }),
        );

        const dettagliRows = unwrap(
          await db.from('rate_dettaglio').insert(dettagliPayload).select('*'),
        );
        rateDettaglioInserite.push(...dettagliRows);

        for (const dRow of dettagliRows) {
          mappaRataDettaglioId.set(`${rataGen.numeroRata}::${dRow.unita_id}`, dRow.id);
        }
      }

      const descrizioniRataByNumero = new Map<number, string>(
        pianoCalcolato.rateTestata.map((rt) => [rt.numeroRata, rt.descrizione]),
      );
      const bollettiniBozza: Array<{ bollettino: IBollettino; righe: IBollettinoRiga[] }> = [];
      const bollettiniAggiornati: Array<{ bollettino: IBollettino; righeAggiunte: IBollettinoRiga[] }> = [];
      let nextProgFallback = primoProgressivo;

      for (const bollGen of pianoCalcolato.bollettiniProposti) {
        if (isAccorpa) {
          const bollHaPayer = Boolean(
            bollGen.destinatarioSoggettoId || bollGen.destinatarioUtenteId,
          );
          const matchedEntry = candidateBozze.find((cand) => {
            if (
              bollGen.destinatarioSoggettoId &&
              cand.bollettino.destinatario_soggetto_id === bollGen.destinatarioSoggettoId
            ) {
              return true;
            }
            if (
              bollGen.destinatarioUtenteId &&
              cand.bollettino.destinatario_utente_id === bollGen.destinatarioUtenteId
            ) {
              return true;
            }
            const candHaPayer = Boolean(
              cand.bollettino.destinatario_soggetto_id || cand.bollettino.destinatario_utente_id,
            );
            // Non accorpare sullo stesso immobile se i soggetti paganti sono esplicitamente diversi (es. usufruttuario vs nudo proprietario RC-I5)
            if (bollHaPayer && candHaPayer) {
              return false;
            }
            return bollGen.unitaIds.some((uId) => cand.unitaIds.has(uId));
          });

          if (matchedEntry) {
            const existing = matchedEntry.bollettino;
            const righePayload: TablesInsert<'bollettini_righe'>[] = bollGen.righe.map((r) => ({
              condominio_id: input.condominioId,
              bollettino_id: existing.id,
              rata_dettaglio_id:
                mappaRataDettaglioId.get(`${r.numeroRata}::${r.unitaId}`) ?? null,
              unita_id: r.unitaId,
              gestione_id: gestione.id,
              descrizione: r.descrizione,
              importo_centesimi: r.importoCent,
              data_scadenza: existing.data_scadenza,
            }));

            const righeAggiunte = unwrap(
              await db.from('bollettini_righe').insert(righePayload).select('*'),
            );

            const nuovoTotale = normalizzaCentesimi(
              existing.totale_centesimi + bollGen.totaleCent,
            );
            const suffissoCausale = `Spesa Straordinaria: ${titoloPulito}`;
            const causaleBase = (existing.causale_versamento ?? '').trim();
            const nuovaCausale = causaleBase.includes(titoloPulito)
              ? causaleBase
              : causaleBase
                ? `${causaleBase} + ${suffissoCausale}`
                : suffissoCausale;

            const updatedBoll = unwrap(
              await db
                .from('bollettini')
                .update({
                  totale_centesimi: nuovoTotale,
                  stato: 'BOZZA',
                  versione_lock: (existing.versione_lock ?? 1) + 1,
                  causale_versamento: nuovaCausale,
                })
                .eq('id', existing.id)
                .eq('condominio_id', input.condominioId)
                .select('*')
                .single(),
            );
            matchedEntry.bollettino = updatedBoll;
            for (const uId of bollGen.unitaIds) matchedEntry.unitaIds.add(uId);

            bollettiniAggiornati.push({ bollettino: updatedBoll, righeAggiunte });
            continue;
          }
        }

        const numProgEffettivo = isAccorpa ? nextProgFallback++ : bollGen.numeroProgressivo;
        const descRata =
          bollGen.righe[0]?.numeroRata != null
            ? descrizioniRataByNumero.get(bollGen.righe[0].numeroRata)
            : undefined;
        const causaleVersamento = descRata
          ? `${descRata} — Avviso n. ${numProgEffettivo}/${bollGen.anno}`
          : `Spesa Straordinaria — ${titoloPulito} — Avviso n. ${numProgEffettivo}/${bollGen.anno}`;

        const bollPayload: TablesInsert<'bollettini'> = {
          condominio_id: input.condominioId,
          esercizio_id: input.esercizioId,
          anno: bollGen.anno,
          numero_progressivo: numProgEffettivo,
          destinatario_utente_id: bollGen.destinatarioUtenteId,
          destinatario_soggetto_id: bollGen.destinatarioSoggettoId,
          intestazione_destinatario: bollGen.intestazioneDestinatario,
          totale_centesimi: bollGen.totaleCent,
          importo_pagato_centesimi: 0,
          data_emissione: null,
          data_scadenza: bollGen.dataScadenza,
          stato: 'BOZZA',
          iban_accredito: input.ibanAccredito ?? null,
          causale_versamento: causaleVersamento,
          versione: 1,
          versione_lock: 1,
          versione_motore_calcolo: bollGen.versioneMotoreCalcolo,
          autore_id: input.autoreId ?? null,
        };

        const bollettinoRow = unwrap(
          await db.from('bollettini').insert(bollPayload).select('*').single(),
        );

        const righePayload: TablesInsert<'bollettini_righe'>[] = bollGen.righe.map((r) => ({
          condominio_id: input.condominioId,
          bollettino_id: bollettinoRow.id,
          rata_dettaglio_id:
            mappaRataDettaglioId.get(`${r.numeroRata}::${r.unitaId}`) ?? null,
          unita_id: r.unitaId,
          gestione_id: gestione.id,
          descrizione: r.descrizione,
          importo_centesimi: r.importoCent,
          data_scadenza: r.dataScadenza,
        }));

        const righeRows = unwrap(
          await db.from('bollettini_righe').insert(righePayload).select('*'),
        );

        bollettiniBozza.push({
          bollettino: bollettinoRow,
          righe: righeRows,
        });
      }

      return {
        gestione,
        pianoCalcolato,
        rateTestata: rateTestataInserite,
        rateDettaglio: rateDettaglioInserite,
        bollettiniBozza,
        ...(isAccorpa ? { bollettiniAggiornati } : {}),
      };
    },

    // =========================================================================
    // 7. CICLO DI VITA DEI BOLLETTINI E RETTIFICA (RC-E1..E6, T11, T14)
    // =========================================================================

    /**
     * Elenca i bollettini del condominio filtrabili per esercizio, stato o destinatario.
     */
    async listBollettini(
      condominioId: string,
      filtri: {
        esercizioId?: string;
        stato?: StatoBollettino;
        destinatarioUtenteId?: string;
        destinatarioSoggettoId?: string;
        anno?: number;
      } = {},
    ): Promise<IBollettino[]> {
      let query = db
        .from('bollettini')
        .select('*')
        .eq('condominio_id', condominioId);

      if (filtri.esercizioId) query = query.eq('esercizio_id', filtri.esercizioId);
      if (filtri.stato) query = query.eq('stato', filtri.stato);
      if (filtri.destinatarioUtenteId) {
        query = query.eq('destinatario_utente_id', filtri.destinatarioUtenteId);
      }
      if (filtri.destinatarioSoggettoId) {
        query = query.eq('destinatario_soggetto_id', filtri.destinatarioSoggettoId);
      }
      if (filtri.anno !== undefined) query = query.eq('anno', filtri.anno);

      return unwrap(await query.order('numero_progressivo', { ascending: true }));
    },

    /**
     * Elenca le righe analitiche dei bollettini indicati (utile per classificarli per rata o gestione).
     */
    async listBollettiniRighe(
      condominioId: string,
      bollettinoIds: readonly string[],
    ): Promise<IBollettinoRiga[]> {
      if (bollettinoIds.length === 0) return [];
      return unwrap(
        await db
          .from('bollettini_righe')
          .select('*')
          .eq('condominio_id', condominioId)
          .in('bollettino_id', [...bollettinoIds]),
      );
    },

    /**
     * Carica un bollettino con le relative righe analitiche (`bollettini_righe`).
     */
    async getBollettinoConRighe(
      bollettinoId: string,
      condominioId: string,
    ): Promise<{ bollettino: IBollettino; righe: IBollettinoRiga[] } | null> {
      const { data: bollettino, error } = await db
        .from('bollettini')
        .select('*')
        .eq('id', bollettinoId)
        .eq('condominio_id', condominioId)
        .maybeSingle();
      if (error) throw error;
      if (!bollettino) return null;

      const righe = unwrap(
        await db
          .from('bollettini_righe')
          .select('*')
          .eq('bollettino_id', bollettinoId)
          .eq('condominio_id', condominioId),
      );

      return { bollettino, righe };
    },

    /**
     * Crea un singolo bollettino in stato `BOZZA` con le sue righe analitiche (RC-E1, RC-E2).
     */
    async creaBollettinoBozza(
      input: CreaBollettinoBozzaServiceInput,
    ): Promise<{ bollettino: IBollettino; righe: IBollettinoRiga[] }> {
      if (input.righe.length === 0) {
        throw new Error('Un bollettino deve contenere almeno una riga di addebito.');
      }

      const numeroProgressivo =
        input.numeroProgressivo ??
        (await prossimoProgressivoBollettino(input.condominioId, input.anno));

      let totaleCent = 0;
      for (const r of input.righe) {
        const imp = normalizzaCentesimi(r.importoCent);
        if (imp < 0) {
          throw new RangeError(`L'importo della riga "${r.descrizione}" non può essere negativo: ${imp}`);
        }
        totaleCent = normalizzaCentesimi(totaleCent + imp);
      }

      const bollettino = unwrap(
        await db
          .from('bollettini')
          .insert({
            condominio_id: input.condominioId,
            esercizio_id: input.esercizioId,
            anno: input.anno,
            numero_progressivo: numeroProgressivo,
            destinatario_utente_id: input.destinatarioUtenteId ?? null,
            destinatario_soggetto_id: input.destinatarioSoggettoId ?? null,
            intestazione_destinatario: input.intestazioneDestinatario.trim(),
            totale_centesimi: totaleCent,
            importo_pagato_centesimi: 0,
            data_emissione: null,
            data_scadenza: input.dataScadenza,
            stato: 'BOZZA',
            iban_accredito: input.ibanAccredito ?? null,
            causale_versamento:
              input.causaleVersamento ??
              `Bollettino n. ${numeroProgressivo}/${input.anno} — ${input.intestazioneDestinatario.trim()}`,
            versione: 1,
            versione_lock: 1,
            versione_motore_calcolo: VERSIONE_MOTORE_CALCOLO,
            autore_id: input.autoreId ?? null,
          })
          .select('*')
          .single(),
      );

      const righePayload: TablesInsert<'bollettini_righe'>[] = input.righe.map((r) => ({
        condominio_id: input.condominioId,
        bollettino_id: bollettino.id,
        rata_dettaglio_id: r.rataDettaglioId ?? null,
        unita_id: r.unitaId,
        gestione_id: r.gestioneId ?? null,
        descrizione: r.descrizione.trim(),
        importo_centesimi: normalizzaCentesimi(r.importoCent),
        data_scadenza: r.dataScadenza ?? input.dataScadenza,
      }));

      const righe = unwrap(
        await db.from('bollettini_righe').insert(righePayload).select('*'),
      );

      return { bollettino, righe };
    },

    /**
     * Esegue i controlli bloccanti pre-emissione (RC-E3, RC-N2, T14) e i warning non bloccanti (RC-N3)
     * sul bollettino in `BOZZA`, transitandolo nello stato `VERIFICATO` se superati.
     */
    async verificaBollettino(
      input: VerificaBollettinoServiceInput,
    ): Promise<VerificaBollettinoServiceOutput> {
      const caricato = await this.getBollettinoConRighe(input.bollettinoId, input.condominioId);
      if (!caricato) {
        throw new Error(`Bollettino "${input.bollettinoId}" non trovato.`);
      }

      const righeControllo: RigaControlloBollettinoInput[] = caricato.righe.map((r) => ({
        unitaId: r.unita_id,
        rataDettaglioId: r.rata_dettaglio_id,
        gestioneId: r.gestione_id,
        descrizione: r.descrizione,
        importoCent: r.importo_centesimi,
        dataScadenza: r.data_scadenza,
      }));

      const esito = verificaBollettinoLogic({
        bollettino: caricato.bollettino,
        righe: righeControllo,
        contestoControlli: input.contestoControlli,
      });

      const bollettinoAggiornato = unwrap(
        await db
          .from('bollettini')
          .update({
            stato: 'VERIFICATO',
            anomalie_rilevate: esito.bollettinoVerificato.anomalie_rilevate as unknown as Json,
            versione_lock: esito.bollettinoVerificato.versione_lock,
          })
          .eq('id', caricato.bollettino.id)
          .eq('condominio_id', input.condominioId)
          .select('*')
          .single(),
      );

      return {
        bollettino: bollettinoAggiornato,
        righe: caricato.righe,
        esitoControlli: esito.esitoControlli,
      };
    },

    /**
     * Emette formalmente un bollettino già `VERIFICATO`, richiedendo conferma esplicita dell'amministratore (RC-E2, RC-E3),
     * aggiornando le rate collegate nello stato `EMESSA` e registrando l'evento in `audit_logs` (RC-M1).
     */
    async emettiBollettino(
      input: EmettiBollettinoServiceInput,
    ): Promise<EmettiBollettinoServiceOutput> {
      const caricato = await this.getBollettinoConRighe(input.bollettinoId, input.condominioId);
      if (!caricato) {
        throw new Error(`Bollettino "${input.bollettinoId}" non trovato.`);
      }

      const esito = emettiBollettinoLogic({
        bollettino: caricato.bollettino,
        confermaEsplicitaAdmin: input.confermaEsplicitaAdmin,
        confermatoDa: input.confermatoDa,
        dataEmissione: input.dataEmissione,
      });

      const bollettino = unwrap(
        await db
          .from('bollettini')
          .update({
            stato: 'EMESSO',
            data_emissione: esito.bollettinoEmesso.data_emissione,
            confermato_da: esito.bollettinoEmesso.confermato_da,
            confermato_at: esito.bollettinoEmesso.confermato_at,
            versione_lock: esito.bollettinoEmesso.versione_lock,
            versione_motore_calcolo: esito.bollettinoEmesso.versione_motore_calcolo,
          })
          .eq('id', caricato.bollettino.id)
          .eq('condominio_id', input.condominioId)
          .select('*')
          .single(),
      );

      // Aggiorna le rate collegate da PIANIFICATA a EMESSA
      const rataDettaglioIds = caricato.righe
        .map((r) => r.rata_dettaglio_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0);

      if (rataDettaglioIds.length > 0) {
        assertOk(
          await db
            .from('rate_dettaglio')
            .update({
              stato_rata_modello: 'EMESSA',
              bollettino_id: bollettino.id,
            })
            .in('id', rataDettaglioIds)
            .eq('condominio_id', input.condominioId),
        );

        // Pubblica automaticamente le sole rate_testata collegate a questo bollettino emesso
        const { data: detRows } = await db
          .from('rate_dettaglio')
          .select('rata_testata_id')
          .in('id', rataDettaglioIds);
        const testataIds = Array.from(
          new Set(
            (detRows ?? [])
              .map((r) => r.rata_testata_id)
              .filter((id): id is string => typeof id === 'string' && id.length > 0),
          ),
        );
        if (testataIds.length > 0) {
          await db
            .from('rate_testata')
            .update({ pubblicata: true })
            .in('id', testataIds);
        }
      }

      const auditLog = await registraEventoAudit(esito.eventoAudit);

      await notificaEmissioneBollettino(bollettino, caricato.righe);

      return {
        bollettino,
        auditLog,
      };
    },

    /**
     * Aggiorna un bollettino solo se in stato `BOZZA` o `VERIFICATO`.
     * Se il bollettino è già stato emesso, solleva `ErroreBollettinoEmessoImmutabile` (RC-E2).
     */
    async aggiornaBollettino(
      bollettinoId: string,
      condominioId: string,
      patch: TablesUpdate<'bollettini'>,
    ): Promise<IBollettino> {
      const originale = unwrap(
        await db
          .from('bollettini')
          .select('*')
          .eq('id', bollettinoId)
          .eq('condominio_id', condominioId)
          .single(),
      );

      assertModificaBollettinoConsentita(
        originale as unknown as { id: string; stato: StatoBollettino } & Record<string, unknown>,
        patch as Record<string, unknown>,
      );

      return unwrap(
        await db
          .from('bollettini')
          .update(patch)
          .eq('id', bollettinoId)
          .eq('condominio_id', condominioId)
          .select('*')
          .single(),
      );
    },

    /**
     * Esegue la rettifica per sostituzione di un bollettino già emesso (RC-E4, T11):
     * 1. Annulla il bollettino originale (es. N. 12 da 250,00 €);
     * 2. Crea il nuovo bollettino collegato (`sostituisce_id` = ID originale, es. N. 13 da 230,00 €);
     * 3. Trascina automaticamente gli incassi parziali già registrati (es. 100,00 €) e ricalcola il saldo residuo (es. 130,00 €);
     * 4. Registra l'operazione in `audit_logs` mantenendo lo storico completo delle versioni.
     */
    async rettificaBollettinoEmesso(
      input: RettificaBollettinoEmessoServiceInput,
    ): Promise<RettificaBollettinoEmessoServiceOutput> {
      const caricato = await this.getBollettinoConRighe(
        input.bollettinoOriginaleId,
        input.condominioId,
      );
      if (!caricato) {
        throw new Error(`Bollettino originale "${input.bollettinoOriginaleId}" non trovato.`);
      }

      const nuovoNumeroProgressivo =
        input.nuovoNumeroProgressivo ??
        (await prossimoProgressivoBollettino(input.condominioId, caricato.bollettino.anno));

      const nuoveRigheControllo: RigaControlloBollettinoInput[] | undefined = input.nuoveRighe
        ? input.nuoveRighe.map((r) => ({
            unitaId: r.unitaId,
            rataDettaglioId: r.rataDettaglioId ?? null,
            gestioneId: r.gestioneId ?? null,
            descrizione: r.descrizione,
            importoCent: normalizzaCentesimi(r.importoCent),
            dataScadenza: r.dataScadenza ?? input.nuovaDataScadenza ?? caricato.bollettino.data_scadenza,
          }))
        : undefined;

      const esitoRettifica = rettificaBollettinoEmessoLogic({
        bollettinoOriginale: caricato.bollettino,
        nuovoNumeroProgressivo,
        nuovoTotaleCent: input.nuovoTotaleCent,
        nuoveRighe: nuoveRigheControllo,
        motivoRettifica: input.motivoRettifica,
        incassiGiaRegistrati: input.incassiGiaRegistrati,
        importoGiaIncassatoCent: input.importoGiaIncassatoCent,
        statoOriginalePostRettifica: input.statoOriginalePostRettifica,
        nuovaDataScadenza: input.nuovaDataScadenza,
        dataEmissioneNuovo: input.dataEmissioneNuovo,
        autoreId: input.autoreId,
      });

      // 1. Inserisce il nuovo bollettino sostitutivo con sostituisce_id e incassi trascinati
      const nuovoBollettino = unwrap(
        await db
          .from('bollettini')
          .insert({
            condominio_id: esitoRettifica.nuovoBollettino.condominio_id,
            esercizio_id: esitoRettifica.nuovoBollettino.esercizio_id,
            anno: esitoRettifica.nuovoBollettino.anno,
            numero_progressivo: esitoRettifica.nuovoBollettino.numero_progressivo,
            destinatario_utente_id: esitoRettifica.nuovoBollettino.destinatario_utente_id ?? null,
            destinatario_soggetto_id: esitoRettifica.nuovoBollettino.destinatario_soggetto_id ?? null,
            intestazione_destinatario: esitoRettifica.nuovoBollettino.intestazione_destinatario,
            totale_centesimi: esitoRettifica.nuovoBollettino.totale_centesimi,
            importo_pagato_centesimi: esitoRettifica.nuovoBollettino.importo_pagato_centesimi,
            data_emissione: esitoRettifica.nuovoBollettino.data_emissione,
            data_scadenza: esitoRettifica.nuovoBollettino.data_scadenza,
            stato: esitoRettifica.nuovoBollettino.stato,
            sostituisce_id: caricato.bollettino.id,
            sostituito_da_id: null,
            motivo_rettifica_annullamento: esitoRettifica.nuovoBollettino.motivo_rettifica_annullamento,
            anomalie_rilevate: [] as unknown as Json,
            confermato_da: esitoRettifica.nuovoBollettino.confermato_da,
            confermato_at: esitoRettifica.nuovoBollettino.confermato_at,
            iban_accredito: esitoRettifica.nuovoBollettino.iban_accredito ?? null,
            causale_versamento: esitoRettifica.nuovoBollettino.causale_versamento,
            versione: esitoRettifica.nuovoBollettino.versione,
            versione_lock: 1,
            versione_motore_calcolo: esitoRettifica.nuovoBollettino.versione_motore_calcolo,
            autore_id: esitoRettifica.nuovoBollettino.autore_id,
          })
          .select('*')
          .single(),
      );

      // 2. Inserisce le righe del nuovo bollettino (ripartendo proporzionalmente su tutte le righe se multi-riga)
      const righeSorgente: RigaControlloBollettinoInput[] = (() => {
        if (esitoRettifica.nuoveRighe.length > 0) {
          return esitoRettifica.nuoveRighe;
        }
        if (caricato.righe.length === 0) return [];
        const righeRipartite = ripartisciTotaleSuRigheBollettino(
          caricato.righe.map((r) => ({
            r,
            importoCent: r.importo_centesimi,
          })),
          esitoRettifica.nuovoBollettino.totale_centesimi,
        );
        return righeRipartite.map(({ r, importoCent }) => ({
          unitaId: r.unita_id,
          rataDettaglioId: r.rata_dettaglio_id,
          gestioneId: r.gestione_id,
          descrizione: r.descrizione,
          importoCent,
          dataScadenza: esitoRettifica.nuovoBollettino.data_scadenza,
        }));
      })();

      let nuoveRigheInserite: IBollettinoRiga[] = [];
      if (righeSorgente.length > 0) {
        const righePayload: TablesInsert<'bollettini_righe'>[] = righeSorgente.map((r) => ({
          condominio_id: input.condominioId,
          bollettino_id: nuovoBollettino.id,
          rata_dettaglio_id: r.rataDettaglioId ?? null,
          unita_id: r.unitaId,
          gestione_id: r.gestioneId ?? null,
          descrizione: r.descrizione ?? 'Quota rata rettificata',
          importo_centesimi: normalizzaCentesimi(r.importoCent),
          data_scadenza: r.dataScadenza ?? nuovoBollettino.data_scadenza,
        }));
        nuoveRigheInserite = unwrap(
          await db.from('bollettini_righe').insert(righePayload).select('*'),
        );
      }

      // 2b. Riallinea le rate_dettaglio collegate al nuovo bollettino e ai nuovi importi dovuti (B-11)
      const rateIdsDaRiallineare = nuoveRigheInserite
        .map((r) => r.rata_dettaglio_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0);

      if (rateIdsDaRiallineare.length > 0) {
        const { data: rateCorrenti } = await db
          .from('rate_dettaglio')
          .select('*')
          .in('id', rateIdsDaRiallineare);
        const mappaRate = new Map((rateCorrenti ?? []).map((rd) => [rd.id, rd]));

        for (const riga of nuoveRigheInserite) {
          if (!riga.rata_dettaglio_id) continue;
          const rataCurr = mappaRate.get(riga.rata_dettaglio_id);
          const nuovoDovutoCent = normalizzaCentesimi(riga.importo_centesimi);
          const pagatoCent = normalizzaCentesimi(
            rataCurr?.importo_pagato_centesimi ?? Math.round(Number(rataCurr?.importo_pagato ?? 0) * 100),
          );
          const nuovoStatoLegacy: 'PAGATO' | 'DA_PAGARE' =
            pagatoCent >= nuovoDovutoCent && nuovoDovutoCent > 0 ? 'PAGATO' : 'DA_PAGARE';
          const nuovoStatoModello: 'PAGATA' | 'PARZIALMENTE_PAGATA' | 'EMESSA' =
            pagatoCent >= nuovoDovutoCent && nuovoDovutoCent > 0
              ? 'PAGATA'
              : pagatoCent > 0
                ? 'PARZIALMENTE_PAGATA'
                : 'EMESSA';

          await db
            .from('rate_dettaglio')
            .update({
              bollettino_id: nuovoBollettino.id,
              importo_dovuto_centesimi: nuovoDovutoCent,
              importo_dovuto: centsToEuro(nuovoDovutoCent),
              data_esigibilita: nuovoBollettino.data_scadenza,
              stato: nuovoStatoLegacy,
              stato_rata_modello: nuovoStatoModello,
            })
            .eq('id', riga.rata_dettaglio_id);
        }

        try {
          await db
            .from('riconciliazioni_log')
            .update({ bollettino_id: nuovoBollettino.id })
            .eq('bollettino_id', caricato.bollettino.id)
            .eq('condominio_id', input.condominioId);
        } catch {
          // Best effort sul log riconciliazioni in ambienti di test parziali
        }
      }

      // 3. Aggiorna il bollettino originale con stato ANNULLATO/RETTIFICATO e puntatore sostituito_da_id
      const bollettinoOriginaleAnnullato = unwrap(
        await db
          .from('bollettini')
          .update({
            stato: esitoRettifica.bollettinoOriginaleAnnullato.stato,
            sostituito_da_id: nuovoBollettino.id,
            motivo_rettifica_annullamento:
              esitoRettifica.bollettinoOriginaleAnnullato.motivo_rettifica_annullamento,
            importo_pagato_centesimi:
              esitoRettifica.bollettinoOriginaleAnnullato.importo_pagato_centesimi,
            versione_lock: esitoRettifica.bollettinoOriginaleAnnullato.versione_lock,
          })
          .eq('id', caricato.bollettino.id)
          .eq('condominio_id', input.condominioId)
          .select('*')
          .single(),
      );

      // 4. Registra l'evento di rettifica in audit_logs
      const auditLog = await registraEventoAudit({
        ...esitoRettifica.eventoAudit,
        recordId: nuovoBollettino.id,
        valoreDopo: {
          ...(esitoRettifica.eventoAudit.valoreDopo ?? {}),
          nuovo_bollettino_id: nuovoBollettino.id,
        },
      });

      return {
        bollettinoOriginaleAnnullato,
        nuovoBollettino,
        nuoveRighe: nuoveRigheInserite,
        esitoRettifica,
        auditLog,
      };
    },

    // =========================================================================
    // 8. AUDIT LOG DELLE AZIONI CONTABILI CRITICHE (RC-D4, RC-M1)
    // =========================================================================

    /**
     * Registra esplicitamente un evento nel registro di audit contabile (`audit_logs`).
     */
    async registraAuditLogContabile(evento: EventoAuditContabile): Promise<IAuditLog | null> {
      return registraEventoAudit(evento);
    },

    /**
     * Restituisce gli eventi di audit registrati per un condominio (filtrabili per tabella o azione).
     */
    async listAuditLogsContabilita(
      condominioId: string,
      filtri: { tabella?: string; azione?: string; recordId?: string } = {},
    ): Promise<IAuditLog[]> {
      let query = db
        .from('audit_logs')
        .select('*')
        .eq('condominio_id', condominioId);

      if (filtri.tabella) query = query.eq('tabella', filtri.tabella);
      if (filtri.azione) query = query.eq('azione', filtri.azione);
      if (filtri.recordId) query = query.eq('record_id', filtri.recordId);

      return unwrap(await query.order('timestamp', { ascending: false }));
    },

    /**
     * Verifica in pura logica (e registra in `audit_logs` se presente un override)
     * se l'emissione di rate per un preventivo è consentita (RC-D4, T16).
     */
    async verificaEAuditEmissioneRatePreventivo(input: {
      preventivo: IPreventivo;
      tipoGestione?: TipoGestioneEsercizio;
      override?: OverridePreventivoNonApprovatoInput | null;
      importoLavoriStraordinariCent?: CentesimiInput | null;
      fondoSpecialeCostituito?: boolean;
      importoFondoSpecialeCent?: CentesimiInput | null;
      autoreId?: string | null;
    }): Promise<{
      esito: ReturnType<typeof assertEmissioneRateConsentita>;
      auditLog: IAuditLog | null;
    }> {
      const esito = assertEmissioneRateConsentita({
        statoPreventivo: input.preventivo.stato,
        preventivoId: input.preventivo.id,
        condominioId: input.preventivo.condominio_id,
        esercizioId: input.preventivo.esercizio_id,
        gestioneId: input.preventivo.gestione_id,
        tipoGestione: input.tipoGestione,
        override: input.override,
        importoLavoriStraordinariCent: input.importoLavoriStraordinariCent,
        fondoSpecialeCostituito: input.fondoSpecialeCostituito,
        importoFondoSpecialeCent: input.importoFondoSpecialeCent,
        autoreId: input.autoreId ?? input.preventivo.autore_id,
      });

      let auditLog: IAuditLog | null = null;
      if (esito.eventoAudit) {
        auditLog = await registraEventoAudit(esito.eventoAudit);
      }

      return { esito, auditLog };
    },

    // =========================================================================
    // 9. INCASSI CON IMPUTAZIONE CONFIGURABILE E STORNO PER INSOLUTO (RC-F1..F4)
    // =========================================================================

    /**
     * Registra un incasso manuale con data valuta, importo, conto, pagatore e riferimento CRO (RC-F1),
     * imputandolo secondo l'ordine configurato (default FIFO sul debito più vecchio, `PIU_VECCHIO`,
     * oppure `PIU_RECENTE` o `MANUALE`, RC-F2), gestendo incasso parziale, eccedenza a credito del
     * soggetto e pagamento eseguito da un terzo (es. inquilino per il proprietario, RC-F3).
     */
    async registraEImputaIncasso(
      input: RegistraEImputaIncassoServiceInput,
    ): Promise<RegistraEImputaIncassoServiceOutput> {
      let ordineConfig = input.ordineImputazione;
      if (!ordineConfig && (!input.imputazioniManuali || input.imputazioniManuali.length === 0)) {
        const { data: cfg } = await db
          .from('configurazioni_condominio')
          .select('ordine_imputazione_incassi')
          .eq('condominio_id', input.condominioId)
          .maybeSingle();
        if (cfg?.ordine_imputazione_incassi) {
          ordineConfig = cfg.ordine_imputazione_incassi;
        }
      }

      let debitiInMemoria: DebitoImputabileInput[] = input.debiti ? [...input.debiti] : [];
      if (!input.debiti) {
        let saldiQuery = db
          .from('saldi_pregressi')
          .select('*')
          .eq('condominio_id', input.condominioId);
        if (input.unitaId) saldiQuery = saldiQuery.eq('unita_id', input.unitaId);
        else if (input.debitoreSoggettoId) {
          saldiQuery = saldiQuery.eq('soggetto_id', input.debitoreSoggettoId);
        } else if (input.debitoreUtenteId) {
          saldiQuery = saldiQuery.eq('utente_id', input.debitoreUtenteId);
        }
        const saldiRows = unwrap(await saldiQuery);

        let rateQuery = db
          .from('rate_dettaglio')
          .select('*')
          .eq('condominio_id', input.condominioId);
        if (input.unitaId) rateQuery = rateQuery.eq('unita_id', input.unitaId);
        else if (input.debitoreSoggettoId) {
          rateQuery = rateQuery.eq('soggetto_id', input.debitoreSoggettoId);
        } else if (input.debitoreUtenteId) {
          rateQuery = rateQuery.eq('utente_id', input.debitoreUtenteId);
        }
        const rateRows = unwrap(await rateQuery);

        for (const sp of saldiRows) {
          const dovutoCent = sp.importo_centesimi ?? Math.round(sp.importo * 100);
          const pagatoCent = sp.importo_pagato_centesimi ?? 0;
          if (dovutoCent > pagatoCent) {
            debitiInMemoria.push({
              id: sp.id,
              tipoDebito: 'SALDO_PREGRESSO',
              unitaId: sp.unita_id,
              esercizioId: sp.esercizio_id,
              gestioneId: sp.gestione_id ?? null,
              annoCompetenza: sp.anno_competenza ?? null,
              utenteId: sp.utente_id,
              soggettoId: sp.soggetto_id ?? null,
              obbligatoInSolidoUtenteId: sp.obbligato_in_solido_utente_id ?? null,
              descrizione: sp.note,
              dataScadenza: sp.data_esigibilita ?? sp.created_at.slice(0, 10),
              dataEsigibilita: sp.data_esigibilita ?? sp.created_at.slice(0, 10),
              importoDovutoCent: dovutoCent,
              importoPagatoCent: pagatoCent,
            });
          }
        }

        for (const rd of rateRows) {
          const dovutoCent =
            rd.importo_dovuto_centesimi ?? Math.round(rd.importo_dovuto * 100);
          const pagatoCent =
            rd.importo_pagato_centesimi ?? Math.round(rd.importo_pagato * 100);
          if (dovutoCent > pagatoCent) {
            debitiInMemoria.push({
              id: rd.id,
              tipoDebito: 'RATA',
              unitaId: rd.unita_id,
              rataTestataId: rd.rata_testata_id,
              bollettinoId: rd.bollettino_id ?? null,
              utenteId: rd.utente_id,
              soggettoId: rd.soggetto_id ?? null,
              obbligatoInSolidoUtenteId: rd.obbligato_in_solido_utente_id ?? null,
              dataScadenza: rd.data_esigibilita ?? rd.created_at.slice(0, 10),
              dataEsigibilita: rd.data_esigibilita ?? rd.created_at.slice(0, 10),
              importoDovutoCent: dovutoCent,
              importoPagatoCent: pagatoCent,
            });
          }
        }
      }

      const esitoImputazione = imputaIncassoLogic({
        condominioId: input.condominioId,
        dataValuta: input.dataValuta,
        importoIncassoCent: input.importoIncassoCent,
        contoAccredito: input.contoAccredito,
        riferimentoCro: input.riferimentoCro,
        causale: input.causale,
        metodo: input.metodo,
        debitoreUtenteId: input.debitoreUtenteId,
        debitoreSoggettoId: input.debitoreSoggettoId,
        debitoreNome: input.debitoreNome,
        pagatoreNome: input.pagatoreNome,
        pagatoreUtenteId: input.pagatoreUtenteId,
        pagatoreSoggettoId: input.pagatoreSoggettoId,
        pagatoreRelazione: input.pagatoreRelazione,
        isPagamentoDaTerzo: input.isPagamentoDaTerzo,
        ordineImputazione: ordineConfig,
        debiti: debitiInMemoria,
        imputazioniManuali: input.imputazioniManuali,
        completaEccedenzaManualeConFifo: input.completaEccedenzaManualeConFifo,
        autoreId: input.autoreId,
      });

      // 1. Inserisce la transazione bancaria sul conto del condominio (RC-F1)
      const transazioneBancaria = unwrap(
        await db
          .from('transazioni_bancarie')
          .insert({
            condominio_id: input.condominioId,
            data_valuta: esitoImputazione.dataValuta,
            importo: esitoImputazione.importoIncassoEuro,
            importo_centesimi: esitoImputazione.importoIncassoCent,
            causale:
              esitoImputazione.causale ??
              `Incasso da ${esitoImputazione.pagatore.nome}${esitoImputazione.pagatore.isPagamentoDaTerzo ? ' (per conto terzi)' : ''}`,
            origine: 'MANUALE',
            stato_riconciliazione: esitoImputazione.statoRiconciliazioneTransazione,
            pagatore_nome: esitoImputazione.pagatore.nome,
            riferimento_cro: esitoImputazione.riferimentoCro,
            autore_id: input.autoreId ?? null,
          })
          .select('*')
          .single(),
      );

      const pagamentiRate: IPagamentoRata[] = [];
      const riconciliazioniLog: IRiconciliazioneLog[] = [];
      const rateAggiornate: IRataDettaglio[] = [];
      const saldiPregressiAggiornati: ISaldoPregresso[] = [];

      // 2. Aggiorna i debiti imputati e registra pagamenti_rate + riconciliazioni_log
      for (const imp of esitoImputazione.imputazioni) {
        if (imp.tipoDebito === 'RATA') {
          const rataAgg = unwrap(
            await db
              .from('rate_dettaglio')
              .update({
                importo_pagato_centesimi: imp.nuovoImportoPagatoCent,
                importo_pagato: centsToEuro(imp.nuovoImportoPagatoCent),
                stato: imp.nuovoStatoRataLegacy,
                stato_rata_modello: imp.nuovoStatoRataModello,
                data_pagamento: imp.saldatoIntegralmente ? esitoImputazione.dataValuta : null,
              })
              .eq('id', imp.debitoId)
              .eq('condominio_id', input.condominioId)
              .select('*')
              .single(),
          );
          rateAggiornate.push(rataAgg);

          const pagRata = unwrap(
            await db
              .from('pagamenti_rate')
              .insert({
                condominio_id: input.condominioId,
                rata_dettaglio_id: imp.debitoId,
                utente_id: esitoImputazione.debitore.utenteId,
                importo: imp.importoImputatoEuro,
                importo_centesimi: imp.importoImputatoCent,
                metodo: esitoImputazione.metodo,
                provider: 'MANUALE',
                provider_ref: esitoImputazione.riferimentoCro,
                stato: 'COMPLETATO',
                completed_at: new Date().toISOString(),
                pagatore_nome: esitoImputazione.pagatore.nome,
                pagatore_utente_id: esitoImputazione.pagatore.utenteId,
                riferimento_cro: esitoImputazione.riferimentoCro,
                data_valuta: esitoImputazione.dataValuta,
                autore_id: input.autoreId ?? null,
              })
              .select('*')
              .single(),
          );
          pagamentiRate.push(pagRata);

          const ricRow = unwrap(
            await db
              .from('riconciliazioni_log')
              .insert({
                condominio_id: input.condominioId,
                transazione_id: transazioneBancaria.id,
                rata_dettaglio_id: imp.debitoId,
                bollettino_id: imp.bollettinoId,
                importo_assegnato: imp.importoImputatoEuro,
                importo_assegnato_centesimi: imp.importoImputatoCent,
                metodo: imp.metodoMatching,
                autore_id: input.autoreId ?? null,
              })
              .select('*')
              .single(),
          );
          riconciliazioniLog.push(ricRow);
        } else if (imp.tipoDebito === 'SALDO_PREGRESSO') {
          const saldoAgg = unwrap(
            await db
              .from('saldi_pregressi')
              .update({
                importo_pagato_centesimi: imp.nuovoImportoPagatoCent,
              })
              .eq('id', imp.debitoId)
              .eq('condominio_id', input.condominioId)
              .select('*')
              .single(),
          );
          saldiPregressiAggiornati.push(saldoAgg);
        }
      }

      const bollettiniAggiornati = await aggiornaBollettiniCollegatiARate(
        input.condominioId,
        rateAggiornate.map((r) => r.id),
        esitoImputazione.imputazioni
          .filter((imp) => imp.tipoDebito === 'RATA')
          .map((imp) => imp.bollettinoId),
      );

      const auditLog = await registraEventoAudit({
        ...esitoImputazione.eventoAudit,
        recordId: transazioneBancaria.id,
      });

      return {
        transazioneBancaria,
        pagamentiRate,
        riconciliazioniLog,
        rateAggiornate,
        bollettiniAggiornati,
        saldiPregressiAggiornati,
        esitoImputazione,
        auditLog,
      };
    },

    /**
     * Storna un incasso per assegno scoperto o bonifico respinto (RC-F4):
     * crea la scrittura contraria collegata (`storno_di_id`), aggiorna i pagamenti a `RIMBORSATO`,
     * riapre il debito sulle rate / saldi pregressi e registra l'evento in `audit_logs`.
     */
    async stornaIncassoRespinto(
      input: StornaIncassoRespintoServiceInput,
    ): Promise<StornaIncassoRespintoServiceOutput> {
      let importoOriginaleCent = input.importoOriginaleCent;
      let dataValutaOriginale = input.dataValutaOriginale;
      let pagatoreNome = input.pagatoreNome;
      let riferimentoCroOriginale = input.riferimentoCroOriginale;

      if (importoOriginaleCent === undefined || !dataValutaOriginale) {
        const txOrig = unwrap(
          await db
            .from('transazioni_bancarie')
            .select('*')
            .eq('id', input.incassoOriginaleId)
            .eq('condominio_id', input.condominioId)
            .single(),
        );
        importoOriginaleCent =
          importoOriginaleCent ??
          txOrig.importo_centesimi ??
          Math.round(txOrig.importo * 100);
        dataValutaOriginale = dataValutaOriginale ?? txOrig.data_valuta;
        pagatoreNome = pagatoreNome ?? txOrig.pagatore_nome;
        riferimentoCroOriginale = riferimentoCroOriginale ?? txOrig.riferimento_cro;
      }

      const esitoStorno = stornaIncassoRespintoLogic({
        incassoOriginaleId: input.incassoOriginaleId,
        condominioId: input.condominioId,
        importoOriginaleCent: importoOriginaleCent!,
        dataValutaOriginale: dataValutaOriginale!,
        dataStorno: input.dataStorno ?? dataOggiIso(),
        motivoStorno: input.motivoStorno,
        pagatoreNome,
        riferimentoCroOriginale,
        giustificazioniImputazione: input.giustificazioniImputazione ?? [],
        autoreId: input.autoreId,
      });

      const transazioneStorno = unwrap(
        await db
          .from('transazioni_bancarie')
          .insert(esitoStorno.scritturaStornoTransazione)
          .select('*')
          .single(),
      );

      const rateRiaperte: IRataDettaglio[] = [];
      const saldiPregressiRiaperti: ISaldoPregresso[] = [];

      for (const deb of esitoStorno.debitiRiaperti) {
        if (deb.tipoDebito === 'RATA') {
          const rataRiaperta = unwrap(
            await db
              .from('rate_dettaglio')
              .update({
                importo_pagato_centesimi: deb.nuovoImportoPagatoCent,
                importo_pagato: centsToEuro(deb.nuovoImportoPagatoCent),
                stato: deb.nuovoStatoRataLegacy,
                stato_rata_modello: deb.nuovoStatoRataModello,
                data_pagamento: null,
              })
              .eq('id', deb.debitoId)
              .eq('condominio_id', input.condominioId)
              .select('*')
              .single(),
          );
          rateRiaperte.push(rataRiaperta);
        } else if (deb.tipoDebito === 'SALDO_PREGRESSO') {
          const saldoRiaperto = unwrap(
            await db
              .from('saldi_pregressi')
              .update({
                importo_pagato_centesimi: deb.nuovoImportoPagatoCent,
              })
              .eq('id', deb.debitoId)
              .eq('condominio_id', input.condominioId)
              .select('*')
              .single(),
          );
          saldiPregressiRiaperti.push(saldoRiaperto);
        }
      }

      const bollettiniAggiornati = await aggiornaBollettiniCollegatiARate(
        input.condominioId,
        rateRiaperte.map((r) => r.id),
        rateRiaperte.map((r) => r.bollettino_id),
      );

      const auditLog = await registraEventoAudit({
        ...esitoStorno.eventoAudit,
        recordId: transazioneStorno.id,
      });

      return {
        transazioneStorno,
        rateRiaperte,
        bollettiniAggiornati,
        saldiPregressiRiaperti,
        esitoStorno,
        auditLog,
      };
    },

    // =========================================================================
    // 10. MOROSITA', SCADENZIARIO RECUPERO CREDITI 6 MESI E ART. 63 (RC-G1..G5, T12)
    // =========================================================================

    /**
     * Analizza la posizione di morosità e l'anzianità dei crediti esigibili del condominio
     * per soggetto, unità immobiliare e anno/esercizio (RC-G1, RC-G2).
     */
    async analizzaMorositaCondominio(
      input: AnalizzaMorositaServiceInput,
    ): Promise<AnalisiMorositaCondominioOutput> {
      let criterioRate = input.criterioEsigibilitaRatePreventivo;
      if (!criterioRate) {
        const { data: cfg } = await db
          .from('configurazioni_condominio')
          .select('esigibilita_rate_preventivo')
          .eq('condominio_id', input.condominioId)
          .maybeSingle();
        if (cfg?.esigibilita_rate_preventivo) {
          criterioRate = cfg.esigibilita_rate_preventivo;
        }
      }

      let crediti: CreditoMorositaInput[] = input.crediti ? [...input.crediti] : [];
      if (!input.crediti) {
        let saldiQuery = db
          .from('saldi_pregressi')
          .select('*')
          .eq('condominio_id', input.condominioId);
        if (input.esercizioId) saldiQuery = saldiQuery.eq('esercizio_id', input.esercizioId);
        const saldiRows = unwrap(await saldiQuery);

        const rateRows = unwrap(
          await db
            .from('rate_dettaglio')
            .select('*')
            .eq('condominio_id', input.condominioId),
        );

        // Risoluzione nominativi anagrafici dei soggetti debitori e fallback titolari unità (RC-G1, RC-G4)
        const mappaNomiSoggetti = new Map<string, string>();
        const soggettiRows = unwrap(
          await db
            .from('soggetti_contabili')
            .select('id, utente_id, nome_denominazione')
            .eq('condominio_id', input.condominioId),
        );
        for (const s of soggettiRows ?? []) {
          if (s.id && s.nome_denominazione) mappaNomiSoggetti.set(`SOGG:${s.id}`, s.nome_denominazione);
          if (s.utente_id && s.nome_denominazione) mappaNomiSoggetti.set(`UTENTE:${s.utente_id}`, s.nome_denominazione);
        }

        const unitaIdsSet = new Set<string>();
        for (const sp of saldiRows) {
          if (sp.unita_id) unitaIdsSet.add(sp.unita_id);
        }
        for (const rd of rateRows) {
          if (rd.unita_id) unitaIdsSet.add(rd.unita_id);
        }
        const unitaIds = Array.from(unitaIdsSet);

        const mappaTitolarePerUnita = new Map<
          string,
          { utenteId: string | null; soggettoId: string | null }
        >();
        const mappaInternoUnita = new Map<string, string>();
        const mappaEtichettaUnita = new Map<string, string>();

        if (unitaIds.length > 0) {
          const [anagRes, ruoliUnitaRes, unitaRes, palazziRes] = await Promise.all([
            db
              .from('anagrafiche_unita')
              .select('unita_id, utente_id, soggetto_id, is_referente_bollettino, tipo_possesso, data_fine')
              .in('unita_id', unitaIds),
            db
              .from('utente_entita_ruolo')
              .select('unita_id, utente_id')
              .eq('condominio_id', input.condominioId)
              .in('unita_id', unitaIds),
            db.from('unita_immobiliari').select('id, interno, palazzo_id').in('id', unitaIds),
            db.from('palazzi').select('id, nome_identificativo').eq('condominio_id', input.condominioId),
          ]);

          const mappaPalazzi = new Map<string, string>();
          for (const p of palazziRes.data ?? []) {
            if (p.id && p.nome_identificativo) mappaPalazzi.set(p.id, p.nome_identificativo);
          }
          for (const u of unitaRes.data ?? []) {
            if (!u.id) continue;
            const interno = u.interno?.trim() ?? '';
            if (interno) mappaInternoUnita.set(u.id, interno);
            const pal = u.palazzo_id ? mappaPalazzi.get(u.palazzo_id) : null;
            const label =
              pal && interno ? `${pal} · Int. ${interno}` : interno ? `Int. ${interno}` : null;
            if (label) mappaEtichettaUnita.set(u.id, label);
          }

          type AnagMini = {
            unita_id: string;
            utente_id: string | null;
            soggetto_id: string | null;
            is_referente_bollettino: boolean | null;
            tipo_possesso: string | null;
            data_fine: string | null;
          };
          const anagPerUnita = new Map<string, AnagMini[]>();
          for (const a of (anagRes.data ?? []) as AnagMini[]) {
            if (!a.unita_id) continue;
            const lista = anagPerUnita.get(a.unita_id) ?? [];
            lista.push(a);
            anagPerUnita.set(a.unita_id, lista);
          }
          const ruoliPerUnita = new Map<string, string>();
          for (const r of ruoliUnitaRes.data ?? []) {
            if (r.unita_id && r.utente_id && !ruoliPerUnita.has(r.unita_id)) {
              ruoliPerUnita.set(r.unita_id, r.utente_id);
            }
          }

          for (const uid of unitaIds) {
            const listaAnag = anagPerUnita.get(uid) ?? [];
            const attive = listaAnag.filter((a) => !a.data_fine && (a.utente_id || a.soggetto_id));
            const sceltaAttiva =
              attive.find((a) => a.is_referente_bollettino) ??
              attive.find((a) => a.tipo_possesso === 'PROPRIETARIO') ??
              attive[0];
            if (sceltaAttiva) {
              mappaTitolarePerUnita.set(uid, {
                utenteId: sceltaAttiva.utente_id ?? null,
                soggettoId: sceltaAttiva.soggetto_id ?? null,
              });
              continue;
            }
            const daRuolo = ruoliPerUnita.get(uid);
            if (daRuolo) {
              mappaTitolarePerUnita.set(uid, { utenteId: daRuolo, soggettoId: null });
              continue;
            }
            const storica = [...listaAnag]
              .reverse()
              .find((a) => Boolean(a.utente_id || a.soggetto_id));
            if (storica) {
              mappaTitolarePerUnita.set(uid, {
                utenteId: storica.utente_id ?? null,
                soggettoId: storica.soggetto_id ?? null,
              });
            }
          }
        }

        const utenteIdsMancanti = new Set<string>();
        for (const sp of saldiRows) {
          if (sp.utente_id && !mappaNomiSoggetti.has(`UTENTE:${sp.utente_id}`)) utenteIdsMancanti.add(sp.utente_id);
          if (sp.obbligato_in_solido_utente_id && !mappaNomiSoggetti.has(`UTENTE:${sp.obbligato_in_solido_utente_id}`)) {
            utenteIdsMancanti.add(sp.obbligato_in_solido_utente_id);
          }
        }
        for (const rd of rateRows) {
          if (rd.utente_id && !mappaNomiSoggetti.has(`UTENTE:${rd.utente_id}`)) utenteIdsMancanti.add(rd.utente_id);
          if (rd.obbligato_in_solido_utente_id && !mappaNomiSoggetti.has(`UTENTE:${rd.obbligato_in_solido_utente_id}`)) {
            utenteIdsMancanti.add(rd.obbligato_in_solido_utente_id);
          }
        }
        for (const titolare of mappaTitolarePerUnita.values()) {
          if (titolare.utenteId && !mappaNomiSoggetti.has(`UTENTE:${titolare.utenteId}`)) {
            utenteIdsMancanti.add(titolare.utenteId);
          }
        }

        if (utenteIdsMancanti.size > 0) {
          const { data: utentiRows } = await db
            .from('utenti')
            .select('id, nome_cognome, email')
            .in('id', Array.from(utenteIdsMancanti));
          for (const u of utentiRows ?? []) {
            const labelUtente = u.nome_cognome?.trim() || u.email?.trim() || null;
            if (u.id && labelUtente) mappaNomiSoggetti.set(`UTENTE:${u.id}`, labelUtente);
          }
        }

        const risolviPosizioneTitolare = (
          unitaId: string,
          rawUtenteId: string | null | undefined,
          rawSoggettoId: string | null | undefined,
        ): {
          utenteId: string | null;
          soggettoId: string | null;
          nomeSoggetto: string;
          unitaInterno: string | null;
        } => {
          const fallbackUnita = mappaTitolarePerUnita.get(unitaId);
          const soggettoIdEff = rawSoggettoId ?? fallbackUnita?.soggettoId ?? null;
          const utenteIdEff = rawUtenteId ?? fallbackUnita?.utenteId ?? null;
          const nomeDaAnagrafica =
            (soggettoIdEff ? mappaNomiSoggetti.get(`SOGG:${soggettoIdEff}`) : null) ??
            (utenteIdEff ? mappaNomiSoggetti.get(`UTENTE:${utenteIdEff}`) : null) ??
            null;
          const etichettaUnita = mappaEtichettaUnita.get(unitaId);
          const nomeSoggetto =
            nomeDaAnagrafica ??
            (etichettaUnita ? `Unità senza titolare (${etichettaUnita})` : 'Unità senza titolare');
          return {
            utenteId: utenteIdEff,
            soggettoId: soggettoIdEff,
            nomeSoggetto,
            unitaInterno: mappaInternoUnita.get(unitaId) ?? null,
          };
        };

        const annoFallback = Number((input.dataRiferimento ?? dataOggiIso()).slice(0, 4));

        for (const sp of saldiRows) {
          const titolare = risolviPosizioneTitolare(sp.unita_id, sp.utente_id, sp.soggetto_id);
          const nomeObbligato = sp.obbligato_in_solido_utente_id
            ? mappaNomiSoggetti.get(`UTENTE:${sp.obbligato_in_solido_utente_id}`) ?? null
            : null;
          crediti.push({
            id: sp.id,
            tipoCredito: 'SALDO_PREGRESSO',
            unitaId: sp.unita_id,
            unitaInterno: titolare.unitaInterno,
            esercizioId: sp.esercizio_id,
            annoCompetenza: sp.anno_competenza ?? annoFallback,
            gestioneId: sp.gestione_id ?? null,
            utenteId: titolare.utenteId,
            soggettoId: titolare.soggettoId,
            nomeSoggetto: titolare.nomeSoggetto,
            obbligatoInSolidoUtenteId: sp.obbligato_in_solido_utente_id ?? null,
            nomeObbligatoInSolido: nomeObbligato,
            importoDovutoCent: sp.importo_centesimi ?? Math.round(sp.importo * 100),
            importoPagatoCent: sp.importo_pagato_centesimi ?? 0,
            dataEsigibilita: sp.data_esigibilita ?? sp.created_at.slice(0, 10),
            descrizione: sp.note,
          });
        }

        for (const rd of rateRows) {
          const titolare = risolviPosizioneTitolare(rd.unita_id, rd.utente_id, rd.soggetto_id);
          const nomeObbligato = rd.obbligato_in_solido_utente_id
            ? mappaNomiSoggetti.get(`UTENTE:${rd.obbligato_in_solido_utente_id}`) ?? null
            : null;
          crediti.push({
            id: rd.id,
            tipoCredito: 'RATA',
            unitaId: rd.unita_id,
            unitaInterno: titolare.unitaInterno,
            esercizioId: input.esercizioId ?? 'esercizio-default',
            annoCompetenza: rd.data_esigibilita
              ? Number(rd.data_esigibilita.slice(0, 4))
              : annoFallback,
            utenteId: titolare.utenteId,
            soggettoId: titolare.soggettoId,
            nomeSoggetto: titolare.nomeSoggetto,
            obbligatoInSolidoUtenteId: rd.obbligato_in_solido_utente_id ?? null,
            nomeObbligatoInSolido: nomeObbligato,
            importoDovutoCent:
              rd.importo_dovuto_centesimi ?? Math.round(rd.importo_dovuto * 100),
            importoPagatoCent:
              rd.importo_pagato_centesimi ?? Math.round(rd.importo_pagato * 100),
            dataScadenza: rd.data_esigibilita ?? rd.created_at.slice(0, 10),
            dataEsigibilita: rd.data_esigibilita,
          });
        }
      }

      return analizzaMorositaCondominioLogic({
        crediti,
        dataRiferimento: input.dataRiferimento ?? dataOggiIso(),
        criterioEsigibilitaRatePreventivo: criterioRate,
      });
    },

    /**
     * Elenca le voci dello scadenziario di recupero crediti ex art. 1129 c. 9 c.c. (RC-G3, T12)
     * con la valutazione degli alert a 90, 30 e 7 giorni.
     */
    async listScadenziarioRecuperoCrediti(
      condominioId: string,
      filtri: {
        esercizioId?: string;
        unitaId?: string;
        stato?: StatoRecuperoCreditoInput;
        dataValutazione?: string;
      } = {},
    ): Promise<Array<{ record: IScadenziarioRecuperoCredito; valutazione: VoceScadenziarioRecuperoValutata }>> {
      let query = db
        .from('scadenziario_recupero_crediti')
        .select('*')
        .eq('condominio_id', condominioId);

      if (filtri.esercizioId) query = query.eq('esercizio_id', filtri.esercizioId);
      if (filtri.unitaId) query = query.eq('unita_id', filtri.unitaId);

      const rows = unwrap(await query.order('data_limite_azione', { ascending: true }));
      const dataVal = filtri.dataValutazione ?? dataOggiIso();

      return rows.map((row) => ({
        record: row,
        valutazione: creaVoceScadenziarioRecuperoLogic(
          {
            id: row.id,
            condominioId: row.condominio_id,
            esercizioId: row.esercizio_id,
            unitaId: row.unita_id,
            utenteId: row.utente_id,
            soggettoId: row.soggetto_id,
            rataDettaglioId: row.rata_dettaglio_id,
            saldoPregressoId: row.saldo_pregresso_id,
            importoEsigibileCent: row.importo_esigibile_centesimi,
            dataEsigibilita: row.data_esigibilita,
            dataChiusuraEsercizio: row.data_decorrenza_semestre,
            statoIniziale: row.stato,
            dataAvvioAzione: row.data_avvio_azione,
            dataDispensa: row.data_dispensa,
            deliberaDispensa: row.delibera_dispensa,
            dataChiusura: row.data_chiusura,
            note: row.note,
            autoreId: row.autore_id,
          },
          dataVal,
        ),
      }));
    },

    /**
     * Crea una nuova posizione nello scadenziario di recupero crediti ex art. 1129 c. 9 c.c. (RC-G3, T12),
     * calcolando il termine perentorio di 6 mesi e le date di alert a 90, 30 e 7 giorni.
     */
    async creaVoceScadenziarioRecuperoCredito(
      input: CreaVoceScadenziarioRecuperoServiceInput,
    ): Promise<CreaVoceScadenziarioRecuperoServiceOutput> {
      const valutazione = creaVoceScadenziarioRecuperoLogic(
        input,
        input.dataValutazione ?? dataOggiIso(),
      );

      const record = unwrap(
        await db
          .from('scadenziario_recupero_crediti')
          .insert({
            condominio_id: valutazione.condominio_id,
            esercizio_id: valutazione.esercizio_id,
            unita_id: valutazione.unita_id,
            utente_id: valutazione.utente_id,
            soggetto_id: valutazione.soggetto_id,
            rata_dettaglio_id: valutazione.rata_dettaglio_id,
            saldo_pregresso_id: valutazione.saldo_pregresso_id,
            importo_esigibile_centesimi: valutazione.importo_esigibile_centesimi,
            data_esigibilita: valutazione.data_esigibilita,
            data_decorrenza_semestre: valutazione.data_decorrenza_semestre,
            data_limite_azione: valutazione.data_limite_azione,
            alert_90gg_at: valutazione.alert_90gg_at,
            alert_30gg_at: valutazione.alert_30gg_at,
            alert_7gg_at: valutazione.alert_7gg_at,
            stato: valutazione.stato,
            data_avvio_azione: valutazione.data_avvio_azione,
            data_dispensa: valutazione.data_dispensa,
            delibera_dispensa: valutazione.delibera_dispensa,
            data_chiusura: valutazione.data_chiusura,
            note: valutazione.note,
            autore_id: valutazione.autore_id,
          })
          .select('*')
          .single(),
      );

      return {
        record,
        valutazione: {
          ...valutazione,
          id: record.id,
        },
      };
    },

    /**
     * Aggiorna lo stato di una pratica nello scadenziario di recupero crediti (`da avviare -> avviata`,
     * `da avviare -> dispensata` con delibera e data e azzeramento alert, `avviata -> chiusa`, RC-G3, T12).
     */
    async aggiornaStatoScadenziarioRecuperoCredito(
      input: AggiornaStatoScadenziarioRecuperoServiceInput,
    ): Promise<AggiornaStatoScadenziarioRecuperoServiceOutput> {
      const esistente = unwrap(
        await db
          .from('scadenziario_recupero_crediti')
          .select('*')
          .eq('id', input.scadenziarioId)
          .eq('condominio_id', input.condominioId)
          .single(),
      );

      const voceCorrente = creaVoceScadenziarioRecuperoLogic(
        {
          id: esistente.id,
          condominioId: esistente.condominio_id,
          esercizioId: esistente.esercizio_id,
          unitaId: esistente.unita_id,
          utenteId: esistente.utente_id,
          soggettoId: esistente.soggetto_id,
          rataDettaglioId: esistente.rata_dettaglio_id,
          saldoPregressoId: esistente.saldo_pregresso_id,
          importoEsigibileCent: esistente.importo_esigibile_centesimi,
          dataEsigibilita: esistente.data_esigibilita,
          dataChiusuraEsercizio: esistente.data_decorrenza_semestre,
          statoIniziale: esistente.stato,
          dataAvvioAzione: esistente.data_avvio_azione,
          dataDispensa: esistente.data_dispensa,
          deliberaDispensa: esistente.delibera_dispensa,
          dataChiusura: esistente.data_chiusura,
          note: esistente.note,
          autoreId: esistente.autore_id,
        },
        input.dataValutazione ?? dataOggiIso(),
      );

      const esito = transitaStatoRecuperoCreditoLogic({
        voceCorrente,
        nuovoStato: input.nuovoStato,
        dataAvvioAzione: input.dataAvvioAzione,
        dataDispensa: input.dataDispensa,
        deliberaDispensa: input.deliberaDispensa,
        dataChiusura: input.dataChiusura,
        note: input.note,
        dataValutazione: input.dataValutazione,
        autoreId: input.autoreId,
      });

      const record = unwrap(
        await db
          .from('scadenziario_recupero_crediti')
          .update({
            stato: esito.voceAggiornata.stato,
            data_avvio_azione: esito.voceAggiornata.data_avvio_azione,
            data_dispensa: esito.voceAggiornata.data_dispensa,
            delibera_dispensa: esito.voceAggiornata.delibera_dispensa,
            data_chiusura: esito.voceAggiornata.data_chiusura,
            note: esito.voceAggiornata.note,
            autore_id: esito.voceAggiornata.autore_id,
          })
          .eq('id', input.scadenziarioId)
          .eq('condominio_id', input.condominioId)
          .select('*')
          .single(),
      );

      const auditLog = await registraEventoAudit(esito.eventoAudit);

      return {
        record,
        valutazione: esito.voceAggiornata,
        auditLog,
      };
    },

    /**
     * Genera l'elenco nominativo dei condòmini morosi per i creditori non soddisfatti che lo richiedano
     * ai sensi dell'art. 63, c. 1, disp. att. c.c. (RC-G4), registrando richiesta e risposta in `audit_logs`.
     */
    async generaElencoMorosiArt63(
      input: GeneraElencoMorosiArt63ServiceInput,
    ): Promise<GeneraElencoMorosiArt63ServiceOutput> {
      let anagrafiche = input.anagraficheSoggetti ? [...input.anagraficheSoggetti] : [];
      if (!input.anagraficheSoggetti) {
        const soggettiRows: ISoggettoContabile[] = unwrap(
          await db
            .from('soggetti_contabili')
            .select('*')
            .eq('condominio_id', input.condominioId),
        );
        anagrafiche = soggettiRows.map((s) => ({
          soggettoId: s.id,
          utenteId: s.utente_id,
          nomeDenominazione: s.nome_denominazione,
          codiceFiscale: s.codice_fiscale,
          indirizzoAnagrafe: s.indirizzo,
          citta: s.citta,
          cap: s.cap,
          provincia: s.provincia,
          pec: s.pec,
          email: s.email,
        }));
      }

      let crediti = input.crediti ? [...input.crediti] : undefined;
      if (!crediti) {
        const analisi = await this.analizzaMorositaCondominio({
          condominioId: input.condominioId,
          dataRiferimento: input.dataRiferimento ?? dataOggiIso(),
          criterioEsigibilitaRatePreventivo: input.criterioEsigibilitaRatePreventivo,
        });
        crediti = analisi.posizioniDettaglio.map((p) => ({
          id: p.id,
          tipoCredito: p.tipoCredito,
          unitaId: p.unitaId,
          unitaInterno: p.unitaInterno,
          esercizioId: p.esercizioId,
          annoCompetenza: p.annoCompetenza,
          gestioneId: p.gestioneId,
          utenteId: p.utenteId,
          soggettoId: p.soggettoId,
          nomeSoggetto: p.nomeSoggetto,
          obbligatoInSolidoUtenteId: p.obbligatoInSolidoUtenteId,
          importoDovutoCent: p.importoDovutoCent,
          importoPagatoCent: p.importoPagatoCent,
          dataEsigibilita: p.dataEsigibilita,
        }));
      }

      const elenco = generaElencoMorosiPerCreditoriLogic({
        condominioId: input.condominioId,
        dataRiferimento: input.dataRiferimento ?? dataOggiIso(),
        crediti,
        anagraficheSoggetti: anagrafiche,
        creditoreRichiedente: input.creditoreRichiedente,
        criterioEsigibilitaRatePreventivo: input.criterioEsigibilitaRatePreventivo,
        autoreId: input.autoreId,
      });

      const auditLog = await registraEventoAudit(elenco.eventoAudit);

      return {
        elenco,
        auditLog,
      };
    },

    /**
     * Calcola i conguagli garantendo che i condòmini in regola non coprano i morosi (RC-G5, RC-L4)
     * e proponendo l'eventuale copertura di liquidità dal Fondo Cassa disponibile.
     */
    calcolaConguagliSenzaRedistribuzioneMorosi(input: {
      unita: readonly PosizioneUnitaPerConguaglioNoMorositaInput[];
      gestioneId?: string;
      saldoFondoCassaDisponibileCent?: CentesimiInput;
      tentativoSpalmaturaMorosiCent?: CentesimiInput;
    }): RisultatoConguaglioSenzaRedistribuzioneMorosi {
      return calcolaConguagliSenzaRedistribuzioneMorosiLogic(input);
    },

    // =========================================================================
    // 11. SUBENTRI PER COMPRAVENDITA E VINCOLO DI SOLIDARIETA' BIENNALE (RC-H1..H4, T6)
    // =========================================================================

    /**
     * Registra un subentro per compravendita (RC-H1, RC-H2, RC-H3, RC-H4, T6):
     * 1. Chiude la titolarità del venditore e apre quella dell'acquirente in `anagrafiche_unita`;
     * 2. Applica il vincolo di solidarietà biennale ex art. 63 c. 4 disp. att. c.c. sui saldi pregressi
     *    dell'anno in corso e di quello precedente, lasciando al solo venditore i debiti oltre il biennio;
     * 3. Mantiene al venditore le rate già emesse senza riemetterle e instrada all'acquirente le rate successive;
     * 4. Registra l'operazione in `audit_logs`.
     */
    async registraSubentroCompravendita(
      input: RegistraSubentroCompravenditaServiceInput,
    ): Promise<RegistraSubentroCompravenditaServiceOutput> {
      let debitiPregressi: DebitoSubentroInput[] = input.debitiPregressi
        ? [...input.debitiPregressi]
        : [];
      let rateUnita: RataSubentroInput[] = input.rateUnita ? [...input.rateUnita] : [];

      if (!input.debitiPregressi) {
        const saldiRows = unwrap(
          await db
            .from('saldi_pregressi')
            .select('*')
            .eq('condominio_id', input.condominioId)
            .eq('unita_id', input.unitaId),
        );
        debitiPregressi = saldiRows.map((sp) => ({
          id: sp.id,
          tipoDebito: 'SALDO_PREGRESSO',
          unitaId: sp.unita_id,
          esercizioId: sp.esercizio_id,
          annoCompetenza: sp.anno_competenza ?? Number(input.dataAtto.slice(0, 4)),
          descrizione: sp.note,
          dataEsigibilita: sp.data_esigibilita,
          importoDovutoCent: sp.importo_centesimi ?? Math.round(sp.importo * 100),
          importoPagatoCent: sp.importo_pagato_centesimi ?? 0,
          debitoreOriginarioUtenteId: sp.utente_id,
          debitoreOriginarioSoggettoId: sp.soggetto_id,
        }));
      }

      if (!input.rateUnita) {
        const rateRows = unwrap(
          await db
            .from('rate_dettaglio')
            .select('*')
            .eq('condominio_id', input.condominioId)
            .eq('unita_id', input.unitaId),
        );
        rateUnita = rateRows.map((rd) => ({
          id: rd.id,
          rataTestataId: rd.rata_testata_id,
          unitaId: rd.unita_id,
          annoCompetenza: rd.data_esigibilita
            ? Number(rd.data_esigibilita.slice(0, 4))
            : Number(input.dataAtto.slice(0, 4)),
          dataScadenza: rd.data_esigibilita ?? rd.created_at.slice(0, 10),
          bollettinoId: rd.bollettino_id,
          statoRataModello: rd.stato_rata_modello ?? 'EMESSA',
          importoDovutoCent:
            rd.importo_dovuto_centesimi ?? Math.round(rd.importo_dovuto * 100),
          importoPagatoCent:
            rd.importo_pagato_centesimi ?? Math.round(rd.importo_pagato * 100),
          utenteId: rd.utente_id,
          soggettoId: rd.soggetto_id,
        }));
      }

      const esitoSubentro = registraSubentroCompravenditaLogic({
        ...input,
        debitiPregressi,
        rateUnita,
      });

      // 1. Chiude la titolarità del venditore in anagrafiche_unita (RC-H1)
      let anagraficaVenditoreChiusa: IAnagraficaUnita | null = null;
      if (esitoSubentro.titolaritaVenditoreChiusa.id) {
        anagraficaVenditoreChiusa = unwrap(
          await db
            .from('anagrafiche_unita')
            .update({
              data_fine: esitoSubentro.titolaritaVenditoreChiusa.data_fine,
            })
            .eq('id', esitoSubentro.titolaritaVenditoreChiusa.id)
            .select('*')
            .single(),
        );
      }

      // 2. Apre la titolarità dell'acquirente in anagrafiche_unita (RC-H1, RC-H3)
      const anagraficaAcquirenteAperta = unwrap(
        await db
          .from('anagrafiche_unita')
          .insert({
            condominio_id: esitoSubentro.titolaritaAcquirenteAperta.condominio_id,
            unita_id: esitoSubentro.titolaritaAcquirenteAperta.unita_id,
            utente_id:
              esitoSubentro.titolaritaAcquirenteAperta.utente_id ??
              esitoSubentro.titolaritaVenditoreChiusa.utente_id ??
              '00000000-0000-0000-0000-000000000000',
            soggetto_id: esitoSubentro.titolaritaAcquirenteAperta.soggetto_id,
            data_inizio: esitoSubentro.titolaritaAcquirenteAperta.data_inizio,
            data_fine: null,
            tipo_possesso: 'PROPRIETARIO',
            ruolo_titolarita: esitoSubentro.titolaritaAcquirenteAperta.ruolo_titolarita,
            quota_possesso: esitoSubentro.titolaritaAcquirenteAperta.quota_possesso,
            is_referente_bollettino:
              esitoSubentro.titolaritaAcquirenteAperta.is_referente_bollettino,
            data_atto_subentro: esitoSubentro.titolaritaAcquirenteAperta.data_atto_subentro,
            dante_causa_utente_id:
              esitoSubentro.titolaritaAcquirenteAperta.dante_causa_utente_id,
            note_patto_straordinarie:
              esitoSubentro.titolaritaAcquirenteAperta.note_patto_straordinarie,
            autore_id: esitoSubentro.titolaritaAcquirenteAperta.autore_id,
          })
          .select('*')
          .single(),
      );

      // 3. Aggiorna i saldi pregressi secondo il vincolo di solidarietà biennale ex art. 63 c. 4 (RC-H2, T6)
      const saldiPregressiAggiornati: ISaldoPregresso[] = [];
      for (const debVal of esitoSubentro.solidarietaBiennale.debitiValutati) {
        if (debVal.tipoDebito === 'SALDO_PREGRESSO') {
          const spAgg = unwrap(
            await db
              .from('saldi_pregressi')
              .update({
                obbligato_in_solido_utente_id: debVal.obbligato_in_solido_utente_id,
              })
              .eq('id', debVal.id)
              .eq('condominio_id', input.condominioId)
              .select('*')
              .single(),
          );
          saldiPregressiAggiornati.push(spAgg);
        }
      }

      // 4. Aggiorna le rate: mantiene al venditore le rate già emesse e instrada all'acquirente quelle future (RC-H4)
      const rateDettaglioAggiornate: IRataDettaglio[] = [];
      for (const rElab of esitoSubentro.instradamentoRate.rateElaborate) {
        const rdAgg = unwrap(
          await db
            .from('rate_dettaglio')
            .update({
              utente_id: rElab.intestatarioUtenteId,
              soggetto_id: rElab.intestatarioSoggettoId,
              obbligato_in_solido_utente_id: rElab.obbligatoInSolidoUtenteId,
            })
            .eq('id', rElab.id)
            .eq('condominio_id', input.condominioId)
            .select('*')
            .single(),
        );
        rateDettaglioAggiornate.push(rdAgg);
      }

      const auditLog = await registraEventoAudit(esitoSubentro.eventoAudit);

      return {
        esitoSubentro,
        anagraficaVenditoreChiusa,
        anagraficaAcquirenteAperta,
        saldiPregressiAggiornati,
        rateDettaglioAggiornate,
        auditLog,
      };
    },

    // =========================================================================
    // 12. PROSPETTO INQUILINI, ONERI ACCESSORI E USUFRUTTO (RC-I1..I7, T10)
    // =========================================================================

    /**
     * Calcola la ripartizione di una singola voce tra locatore e conduttore
     * ai sensi dell'art. 9 L. 392/1978 e della tabella DM 16/01/2017 (RC-I2, RC-I4, T10).
     */
    calcolaRipartoLocatoreConduttoreVoce(
      input: CalcolaRipartoLocatoreConduttoreVoceInput,
    ): RisultatoRipartoLocatoreConduttoreVoce {
      return calcolaRipartoLocatoreConduttoreVoceLogic(input);
    },

    /**
     * Calcola la ripartizione tra usufruttuario e nudo proprietario ex artt. 1004-1005 c.c. (RC-I5).
     */
    calcolaRipartoUsufruttuarioNudoProprietarioVoce(
      input: CalcolaRipartoUsufruttoInput,
    ): RisultatoRipartoUsufrutto {
      return calcolaRipartoUsufruttuarioNudoProprietarioVoceLogic(input);
    },

    /**
     * Calcola il riparto per giorni/consumi in caso di subentro inquilino a metà periodo (RC-I7, RC-H5, RC-H6).
     */
    calcolaSubentroInquilinoVoce(
      voce: SubentroInquilinoVoceInput,
      conduttori: readonly PeriodoConduttoreInput[],
    ): RisultatoSubentroInquilinoVoce {
      return calcolaSubentroInquilinoVoceLogic(voce, conduttori);
    },

    /**
     * Calcola la scadenza di pagamento a 2 mesi dalla richiesta ex art. 9 c. 3 L. 392/1978 (RC-I6).
     */
    calcolaScadenzaPagamentoInquilino(dataRichiesta: string): string {
      return calcolaScadenzaPagamentoInquilinoLogic(dataRichiesta);
    },

    /**
     * Genera il prospetto completo degli oneri accessori per l'inquilino (e/o usufruttuario) di un'unità,
     * caricando automaticamente da `riparti_spese`, `movimenti_contabili`, `voci_spesa_catalogo` e
     * `anagrafiche_unita` i dati se non passati in memoria (RC-I1..I7, T10).
     */
    async generaProspettoInquilino(
      input: GeneraProspettoInquilinoServiceInput,
    ): Promise<ProspettoInquilinoOutput> {
      let vociSpesa: VoceSpesaPerProspettoInquilinoInput[] = input.vociSpesa
        ? [...input.vociSpesa]
        : [];

      let proprietario = input.proprietario;
      let conduttori: PeriodoConduttoreInput[] | undefined = input.conduttori
        ? [...input.conduttori]
        : input.conduttore
          ? [input.conduttore]
          : undefined;
      let usufruttuario = input.usufruttuario;
      let pattoContrarioOneri = input.pattoContrarioOneri;
      let tabellaOneriCustom = input.tabellaOneriCustom;

      if (!proprietario || !conduttori || pattoContrarioOneri === undefined) {
        const anagraficheRows = unwrap(
          await db
            .from('anagrafiche_unita')
            .select('*')
            .eq('unita_id', input.unitaId)
            .order('data_inizio', { ascending: true }),
        );

        const conduttoriDaDb: PeriodoConduttoreInput[] = [];
        for (const a of anagraficheRows) {
          const ruolo =
            a.ruolo_titolarita ??
            (a.tipo_possesso === 'INQUILINO' ? 'CONDUTTORE' : 'PROPRIETARIO');
          if (ruolo === 'CONDUTTORE' || a.tipo_possesso === 'INQUILINO') {
            conduttoriDaDb.push({
              conduttoreId: a.soggetto_id ?? a.utente_id,
              nomeConduttore: `Conduttore (${a.soggetto_id ?? a.utente_id})`,
              contrattoInizio: a.contratto_inizio ?? a.data_inizio,
              contrattoFine: a.contratto_fine ?? a.data_fine,
            });
            if (pattoContrarioOneri === undefined && a.patto_contrario_oneri !== undefined) {
              pattoContrarioOneri = Boolean(a.patto_contrario_oneri);
            }
            if (
              !tabellaOneriCustom &&
              a.tabella_oneri_custom &&
              typeof a.tabella_oneri_custom === 'object' &&
              !Array.isArray(a.tabella_oneri_custom)
            ) {
              tabellaOneriCustom = a.tabella_oneri_custom as unknown as TabellaOneriCustomMap;
            }
          } else if (ruolo === 'USUFRUTTUARIO' && usufruttuario === undefined) {
            usufruttuario = {
              utenteId: a.utente_id,
              soggettoId: a.soggetto_id ?? null,
              nomeDenominazione: `Usufruttuario (${a.soggetto_id ?? a.utente_id})`,
              regolaUsufruttoCustom:
                a.regola_usufrutto_custom &&
                typeof a.regola_usufrutto_custom === 'object' &&
                !Array.isArray(a.regola_usufrutto_custom)
                  ? (a.regola_usufrutto_custom as unknown as RegolaUsufruttoCustomUnita)
                  : null,
            };
          } else if (!proprietario) {
            proprietario = {
              utenteId: a.utente_id,
              soggettoId: a.soggetto_id ?? null,
              nomeDenominazione: `Proprietario (${a.soggetto_id ?? a.utente_id})`,
            };
          }
        }

        if (!conduttori && conduttoriDaDb.length > 0) {
          conduttori = conduttoriDaDb;
        }
      }

      if (!input.vociSpesa) {
        const ripartiRows = unwrap(
          await db
            .from('riparti_spese')
            .select('*')
            .eq('condominio_id', input.condominioId)
            .eq('unita_id', input.unitaId),
        );

        if (ripartiRows.length > 0) {
          const movimentoIds = Array.from(new Set(ripartiRows.map((r) => r.movimento_id)));
          let movQuery = db
            .from('movimenti_contabili')
            .select('*')
            .eq('condominio_id', input.condominioId)
            .in('id', movimentoIds);
          if (input.esercizioId) {
            movQuery = movQuery.eq('esercizio_id', input.esercizioId);
          }
          const movRows = unwrap(await movQuery);
          const movMap = new Map(movRows.map((m) => [m.id, m]));

          const catalogoRows = await this.listVociCatalogo(input.condominioId, false);
          const catMap = new Map(catalogoRows.map((c) => [c.id, c]));

          for (const rip of ripartiRows) {
            const mov = movMap.get(rip.movimento_id);
            if (!mov || mov.stato_spesa === 'STORNATA') continue;
            const voceCat = mov.voce_spesa_id ? catMap.get(mov.voce_spesa_id) : undefined;
            vociSpesa.push({
              spesaId: mov.id,
              codiceVoce: voceCat?.codice ?? 'GENERICA',
              nomeVoce: voceCat?.nome ?? null,
              descrizione: mov.descrizione ?? voceCat?.nome ?? 'Spesa condominiale',
              tagSpesa: mov.tag_spesa ?? voceCat?.tag_default ?? 'ORDINARIA',
              quotaInquilinoCatalogoPerc: voceCat
                ? Number(voceCat.quota_inquilino_default_perc)
                : undefined,
              isCompensoAdmin: voceCat?.is_compenso_admin ?? false,
              competenzaDa: mov.competenza_da ?? input.periodoDa,
              competenzaA: mov.competenza_a ?? input.periodoA,
              importoSpesaTotaleCondominioCent:
                mov.importo_centesimi ?? Math.round(mov.importo * 100),
              quotaUnitaCent: rip.importo_quota_centesimi,
              docAllegatoId: mov.doc_allegato_id,
              numeroFattura: mov.numero_fattura ?? null,
            });
          }
        }
      }

      const payloadProspetto: GeneraProspettoInquilinoInput = {
        condominioId: input.condominioId,
        nomeCondominio: input.nomeCondominio,
        unitaId: input.unitaId,
        internoUnita: input.internoUnita,
        esercizioId: input.esercizioId,
        periodoDa: input.periodoDa,
        periodoA: input.periodoA,
        dataRichiesta: input.dataRichiesta,
        proprietario: proprietario ?? {
          utenteId: null,
          soggettoId: null,
          nomeDenominazione: 'Proprietario',
        },
        conduttori,
        usufruttuario: usufruttuario ?? null,
        pattoContrarioOneri,
        tabellaOneriCustom,
        accontiVersatiConduttoreCent: input.accontiVersatiConduttoreCent,
        vociSpesa,
      };

      return generaProspettoInquilinoLogic(payloadProspetto);
    },

    // =========================================================================
    // 13. FONDI CONDOMINIALI, MOVIMENTI E BLOCCO LEGALE ART. 1135 (RC-J1..J5, T7)
    // =========================================================================

    /**
     * Elenca i fondi del condominio (`SPECIALE`, `CASSA`, `MOROSITA`) con i relativi movimenti
     * e il calcolo analitico di saldo e copertura obiettivo (RC-J1).
     */
    async listFondi(
      condominioId: string,
      filtri: { tipo?: TipoFondo; stato?: StatoFondo; esercizioId?: string } = {},
    ): Promise<FondoConSaldoEMovimentiView[]> {
      let query = db.from('fondi').select('*').eq('condominio_id', condominioId);
      if (filtri.tipo) query = query.eq('tipo', filtri.tipo);
      if (filtri.stato) query = query.eq('stato', filtri.stato);
      if (filtri.esercizioId) query = query.eq('esercizio_id', filtri.esercizioId);

      const fondiRows = unwrap(await query.order('created_at', { ascending: true }));
      if (fondiRows.length === 0) return [];

      const movRows = unwrap(
        await db
          .from('movimenti_fondo')
          .select('*')
          .eq('condominio_id', condominioId)
          .order('data', { ascending: true }),
      );

      return fondiRows.map((f) => {
        const movFondo = movRows.filter((m) => m.fondo_id === f.id);
        const riepilogoSaldo = calcolaSaldoEMovimentiFondoLogic(f, movFondo);
        return {
          fondo: f,
          movimenti: movFondo,
          riepilogoSaldo,
        };
      });
    },

    /**
     * Crea un nuovo fondo condominiale (`SPECIALE`, `CASSA` o `MOROSITA`, RC-J1, RC-J2, RC-J3, T7),
     * verificando per i fondi speciali che sia presente la delibera e che l'importo obiettivo copra
     * l'intero importo dei lavori straordinari deliberati (art. 1135 c. 1 n. 4 c.c.).
     */
    async creaFondoCondominiale(input: CreaFondoInput): Promise<CreaFondoServiceOutput> {
      const esito = creaFondoLogic(input);

      const fondo = unwrap(
        await db.from('fondi').insert(esito.fondo).select('*').single(),
      );

      const auditLog = await registraEventoAudit({
        ...esito.eventoAudit,
        recordId: fondo.id,
      });

      return {
        fondo,
        auditLog,
      };
    },

    /**
     * Registra un movimento su un fondo condominiale (`+` accantonamento o `-` utilizzo/giroconto, RC-J1, RC-J4):
     * - Impedisce in modo assoluto qualsiasi utilizzo per pagare il compenso dell'amministratore (RC-J4);
     * - Richiede override motivato e delibera assembleare se le somme vengono spostate ad altra destinazione,
     *   tracciando l'evento in `audit_logs` (RC-J4, RC-M1);
     * - Aggiorna `saldo_attuale_centesimi` sul record di `fondi`.
     */
    async registraMovimentoFondo(
      input: RegistraMovimentoFondoServiceInput,
    ): Promise<RegistraMovimentoFondoServiceOutput> {
      const fondoCorrente = unwrap(
        await db
          .from('fondi')
          .select('*')
          .eq('id', input.fondoId)
          .eq('condominio_id', input.condominioId)
          .single(),
      );

      const esito = validaERegistraMovimentoFondoLogic({
        fondo: fondoCorrente,
        movimentoContabileId: input.movimentoContabileId,
        data: input.data ?? dataOggiIso(),
        importoCent: input.importoCent,
        segno: input.segno,
        causale: input.causale,
        codiceVoceSpesa: input.codiceVoceSpesa,
        descrizioneSpesa: input.descrizioneSpesa,
        isCompensoAdmin: input.isCompensoAdmin,
        destinazioneConformeAlVincolo: input.destinazioneConformeAlVincolo,
        isOverrideVincolo: input.isOverrideVincolo,
        motivoOverride: input.motivoOverride,
        deliberaOverride: input.deliberaOverride,
        autoreId: input.autoreId,
      });

      const movimentoFondo = unwrap(
        await db
          .from('movimenti_fondo')
          .insert(esito.movimentoFondo)
          .select('*')
          .single(),
      );

      const fondoAggiornato = unwrap(
        await db
          .from('fondi')
          .update({
            saldo_attuale_centesimi: esito.nuovoSaldoFondoCent,
          })
          .eq('id', fondoCorrente.id)
          .eq('condominio_id', input.condominioId)
          .select('*')
          .single(),
      );

      let auditLogOverride: IAuditLog | null = null;
      if (esito.eventoAudit) {
        auditLogOverride = await registraEventoAudit({
          ...esito.eventoAudit,
          recordId: movimentoFondo.id,
        });
      }

      return {
        movimentoFondo,
        fondoAggiornato,
        auditLogOverride,
      };
    },

    /**
     * Verifica se per una gestione straordinaria il Fondo Speciale ex art. 1135 c. 1 n. 4 c.c.
     * è regolarmente costituito per l'intero importo dei lavori deliberati (RC-J2, RC-J3, T7).
     */
    async validaFondoSpecialePerRateStraordinarie(input: {
      condominioId: string;
      gestioneId?: string | null;
      fondoSpecialeId?: string | null;
      importoLavoriDeliberatiCent?: CentesimiInput | null;
      scaglioniSal?: readonly ScaglioneSalFondoInput[];
      finoAlSalNumero?: number;
    }): Promise<RisultatoValidazioneFondoSpecialeRate> {
      let importoLavori = input.importoLavoriDeliberatiCent;
      let fondoId = input.fondoSpecialeId ?? null;
      let tipoGestione: 'ORDINARIA' | 'STRAORDINARIA' | 'RISCALDAMENTO' = 'STRAORDINARIA';

      if (input.gestioneId) {
        const gest: IGestioneEsercizio = unwrap(
          await db
            .from('gestioni_esercizio')
            .select('*')
            .eq('id', input.gestioneId)
            .eq('condominio_id', input.condominioId)
            .single(),
        );
        tipoGestione = gest.tipo;
        if (importoLavori === undefined || importoLavori === null) {
          importoLavori = gest.importo_lavori_centesimi;
        }
        if (!fondoId) {
          fondoId = gest.fondo_speciale_id;
        }
      }

      let fondoRecord: IFondo | null = null;
      if (fondoId) {
        const { data } = await db
          .from('fondi')
          .select('*')
          .eq('id', fondoId)
          .eq('condominio_id', input.condominioId)
          .maybeSingle();
        fondoRecord = data ?? null;
      }

      return validaFondoSpecialePerEmissioneRateStraordinarieLogic({
        tipoGestione,
        importoLavoriDeliberatiCent: importoLavori,
        fondoSpeciale: fondoRecord
          ? {
              id: fondoRecord.id,
              tipo: fondoRecord.tipo,
              stato: fondoRecord.stato,
              deliberaCostituzione: fondoRecord.delibera_costituzione,
              importoLavoriCent: fondoRecord.importo_lavori_centesimi,
              importoObiettivoCent: fondoRecord.importo_obiettivo_centesimi,
              saldoAttualeCent: fondoRecord.saldo_attuale_centesimi,
              isProgressivoSal: fondoRecord.is_progressivo_sal,
              contrattoAppaltoRef: fondoRecord.contratto_appalto_ref,
            }
          : null,
        scaglioniSal: input.scaglioniSal,
        finoAlSalNumero: input.finoAlSalNumero,
      });
    },

    /**
     * Riconcilia i fondi contabili del condominio con l'unico conto corrente condominiale (RC-J5).
     */
    async riconciliaFondiConContoCorrente(input: {
      condominioId: string;
      saldoContoCorrenteCent: CentesimiInput;
      ibanContoUnico?: string;
    }): Promise<RisultatoRiconciliazioneFondiContoUnico> {
      let iban = input.ibanContoUnico;
      if (!iban) {
        const cond = unwrap(
          await db
            .from('condomini')
            .select('iban_principale')
            .eq('id', input.condominioId)
            .single(),
        );
        iban = cond.iban_principale ?? 'IT00X0000000000000000000000';
      }

      const fondi = unwrap(
        await db
          .from('fondi')
          .select('*')
          .eq('condominio_id', input.condominioId),
      );

      return riconciliaFondiConContoUnicoLogic({
        condominioId: input.condominioId,
        ibanContoUnico: iban,
        saldoContoCorrenteCent: input.saldoContoCorrenteCent,
        fondi,
      });
    },

    // ========================================================================
    // RENDICONTO ANNUALE TRIPARTITO E CONGUAGLIO (Sezione 8: RC-K1..K8, RC-L1..L6; T5, T15)
    // ========================================================================

    /**
     * Chiude l'esercizio contabile e calcola la scadenza dei 180 giorni per l'approvazione (RC-K8).
     */
    async chiudiEsercizio(input: ChiudiEsercizioServiceInput): Promise<IEsercizioContabile> {
      const esercizio = await caricaEsercizio(input.condominioId, input.esercizioId);
      const chiusura: ChiusuraEsercizioPreparata = preparaChiusuraEsercizioLogic({
        dataFineEsercizio: esercizio.data_fine,
        statoModello: esercizio.stato_modello ?? 'APERTO',
        dataChiusuraEffettiva: input.dataChiusuraEffettiva,
      });
      const aggiornato = await aggiornaEsercizioConLock(esercizio, {
        stato: 'CHIUSO',
        stato_modello: chiusura.statoModello,
        data_chiusura_effettiva: chiusura.dataChiusuraEffettiva,
        scadenza_approvazione_180gg: chiusura.scadenzaApprovazione180gg,
        stato_rendiconto: chiusura.statoRendiconto,
        autore_id: input.autoreId ?? esercizio.autore_id ?? null,
      });
      await registraEventoAudit({
        azione: 'CHIUSURA_ESERCIZIO',
        tabella: 'esercizi_contabili',
        recordId: esercizio.id,
        condominioId: input.condominioId,
        autoreId: input.autoreId ?? null,
        timestampIso: new Date().toISOString(),
        motivo: `Chiusura esercizio ${esercizio.anno}: approvazione rendiconto entro il ${chiusura.scadenzaApprovazione180gg} (art. 1130 n. 10 c.c.)`,
        valorePrima: { stato_modello: esercizio.stato_modello ?? 'APERTO' },
        valoreDopo: {
          stato_modello: chiusura.statoModello,
          data_chiusura_effettiva: chiusura.dataChiusuraEffettiva,
          scadenza_approvazione_180gg: chiusura.scadenzaApprovazione180gg,
        },
      });
      return aggiornato;
    },

    /**
     * Redige il rendiconto unitario nei tre documenti (RC-K1..K5): ricostruisce riepilogo finanziario,
     * riconciliazione cassa-competenza e nota sintetica, verifica il registro e porta lo stato a `COMPLETO`
     * solo se tutti e tre i documenti sono presenti (T15). Non modifica un rendiconto approvato (RC-K7).
     */
    async redigiRendiconto(input: RedigiRendicontoServiceInput): Promise<RedigiRendicontoServiceOutput> {
      const esercizio = await caricaEsercizio(input.condominioId, input.esercizioId);
      assertRendicontoModificabile(esercizio.stato_rendiconto ?? null, 'redazione rendiconto');

      const movimenti = unwrap(
        await db
          .from('movimenti_contabili')
          .select('*')
          .eq('condominio_id', input.condominioId)
          .eq('esercizio_id', input.esercizioId),
      ).filter((m) => (m.stato_spesa ?? 'REGISTRATA') === 'REGISTRATA' && !m.storno_di_id);

      // Data di cassa: la data del movimento, salvo fatture fornitore con scadenza oltre la fine esercizio (debito)
      const movimentiCC: MovimentoCassaCompetenzaInput[] = movimenti.map((m) => ({
        id: m.id,
        importoCent: centesimiMovimento(m),
        segno: m.segno,
        dataCassa:
          m.segno === '-' && m.fornitore_id && m.data_scadenza_fattura && m.data_scadenza_fattura > esercizio.data_fine
            ? null
            : m.data,
        competenzaDa: m.competenza_da ?? m.data,
        competenzaA: m.competenza_a ?? m.competenza_da ?? m.data,
      }));
      const riconciliazione = riconciliaCassaCompetenzaLogic({
        inizioEsercizio: esercizio.data_inizio,
        fineEsercizio: esercizio.data_fine,
        movimenti: movimentiCC,
      });

      const mappaMovimenti = new Map(movimenti.map((m) => [m.id, m]));
      const debiti = riconciliazione.voci
        .filter((v) => (v.tipo === 'DEBITO' || v.tipo === 'RATEO_PASSIVO') && v.segno === '-')
        .map((v) => ({ fornitoreId: mappaMovimenti.get(v.movimentoId)?.fornitore_id ?? null, importoCent: v.importoCent }));

      const movimentiCassa = movimenti.filter((m) => {
        const cc = movimentiCC.find((x) => x.id === m.id);
        return !!cc?.dataCassa && cc.dataCassa >= esercizio.data_inizio && cc.dataCassa <= esercizio.data_fine;
      });

      const crediti = await caricaCreditiVersoCondomini(input.esercizioId);
      const testateEsercizio = unwrap(
        await db
          .from('rate_testata')
          .select('id')
          .eq('esercizio_id', input.esercizioId),
      );
      let incassiRateCent = 0;
      if (testateEsercizio.length > 0) {
        const dettagliIncassati = unwrap(
          await db
            .from('rate_dettaglio')
            .select('importo_pagato_centesimi, importo_pagato')
            .in('rata_testata_id', testateEsercizio.map((t) => t.id)),
        );
        for (const d of dettagliIncassati) {
          incassiRateCent = normalizzaCentesimi(
            incassiRateCent +
              (d.importo_pagato_centesimi ?? Math.round(Number(d.importo_pagato ?? 0) * 100)),
          );
        }
      }

      const fondi = unwrap(await db.from('fondi').select('*').eq('condominio_id', input.condominioId)).filter(
        (f) => f.stato !== 'CHIUSO' && (!f.esercizio_id || f.esercizio_id === input.esercizioId),
      );

      const movimentiRiepilogo: Array<{ importoCent: number; segno: '+' | '-'; mezzo: 'CONTO' | 'CASSA' }> =
        movimentiCassa.map((m) => ({
          importoCent: centesimiMovimento(m),
          segno: m.segno,
          mezzo: m.eccezione_conto_corrente ? 'CASSA' : 'CONTO',
        }));
      if (incassiRateCent > 0) {
        movimentiRiepilogo.push({
          importoCent: incassiRateCent,
          segno: '+',
          mezzo: 'CONTO',
        });
      }

      const riepilogo = costruisciRiepilogoFinanziarioLogic({
        saldoInizialeContoCent: input.saldoInizialeContoCent ?? esercizio.saldo_iniziale_conto_centesimi ?? 0,
        saldoInizialeCassaCent: input.saldoInizialeCassaCent ?? esercizio.saldo_iniziale_cassa_centesimi ?? 0,
        movimenti: movimentiRiepilogo,
        saldoFinaleContoDichiaratoCent: input.saldoFinaleContoDichiaratoCent,
        saldoFinaleCassaDichiaratoCent: input.saldoFinaleCassaDichiaratoCent,
        creditiVersoCondomini: crediti,
        debitiVersoFornitori: debiti,
        fondi: fondi.map((f) => ({
          id: f.id,
          nome: f.nome,
          tipo: f.tipo,
          saldoCent: f.saldo_attuale_centesimi,
        })),
      });

      const fornitoriMovimentati = new Set(movimenti.map((m) => m.fornitore_id).filter((x): x is string => !!x));
      const notaPrecompilata = precompilaNotaSinteticaLogic({
        anno: esercizio.anno,
        riepilogo,
        numeroFornitori: fornitoriMovimentati.size,
      });

      const registroCompleto = await aggiornaStatoCompletezzaRegistroEsercizio(
        input.condominioId,
        input.esercizioId,
      );
      const notaAmministratore =
        input.notaSintetica !== undefined ? input.notaSintetica : (esercizio.nota_sintetica_esplicativa ?? null);
      const notaDaSalvare =
        notaAmministratore && notaAmministratore.trim().length > 0 ? notaAmministratore : null;

      const completezza = validaCompletezzaRendicontoLogic({
        registroContabilitaCompleto: registroCompleto,
        riepilogoFinanziario: riepilogo,
        notaSintetica: notaDaSalvare,
      });

      const aggiornato = await aggiornaEsercizioConLock(esercizio, {
        riepilogo_finanziario_json: riepilogo as unknown as Json,
        nota_sintetica_esplicativa: notaDaSalvare,
        saldo_iniziale_conto_centesimi: riepilogo.saldoInizialeContoCent,
        saldo_iniziale_cassa_centesimi: riepilogo.saldoInizialeCassaCent,
        saldo_finale_conto_centesimi: riepilogo.saldoFinaleContoCent,
        saldo_finale_cassa_centesimi: riepilogo.saldoFinaleCassaCent,
        registro_contabilita_completo: registroCompleto,
        stato_rendiconto: completezza.statoProposto as StatoRendiconto,
        autore_id: input.autoreId ?? esercizio.autore_id ?? null,
      });

      return { esercizio: aggiornato, riepilogo, riconciliazione, completezza, notaPrecompilata };
    },

    /**
     * Registra l'approvazione del rendiconto in assemblea (RC-K7): richiede stato `COMPLETO` (o `RETTIFICATO`),
     * data assemblea e delibera. Segnala l'eventuale ritardo oltre i 180 giorni (RC-K8).
     */
    async approvaRendiconto(input: ApprovaRendicontoServiceInput): Promise<ApprovaRendicontoServiceOutput> {
      const esercizio = await caricaEsercizio(input.condominioId, input.esercizioId);
      const riepilogo = (esercizio.riepilogo_finanziario_json ?? null) as { quadra?: boolean } | null;
      const approvazione = preparaApprovazioneRendicontoLogic({
        statoRendiconto: esercizio.stato_rendiconto ?? 'IN_PREPARAZIONE',
        completezza: {
          registroContabilitaCompleto: esercizio.registro_contabilita_completo ?? false,
          riepilogoFinanziario: riepilogo ? { quadra: riepilogo.quadra === true } : null,
          notaSintetica: esercizio.nota_sintetica_esplicativa,
        },
        dataAssemblea: input.dataAssemblea,
        deliberaApprovazione: input.deliberaApprovazione,
        dataChiusuraEsercizio: esercizio.data_fine,
        esercizioId: esercizio.id,
        condominioId: input.condominioId,
        autoreId: input.autoreId ?? null,
      });

      const aggiornato = await aggiornaEsercizioConLock(esercizio, {
        stato: 'CHIUSO',
        stato_modello: approvazione.statoModello,
        stato_rendiconto: approvazione.statoRendiconto,
        data_approvazione_rendiconto: approvazione.dataApprovazione,
        delibera_approvazione: approvazione.deliberaApprovazione,
        scadenza_approvazione_180gg: esercizio.scadenza_approvazione_180gg ?? calcolaScadenzaApprovazioneRendiconto(esercizio.data_fine),
        autore_id: input.autoreId ?? esercizio.autore_id ?? null,
      });
      const auditLog = await registraEventoAudit(approvazione.eventoAudit);
      return { esercizio: aggiornato, tardiva: approvazione.tardiva, giorniRitardo: approvazione.giorniRitardo, auditLog };
    },

    /**
     * Avvia la rettifica di un rendiconto approvato (RC-K7, RC-L6): lo riporta a `RETTIFICATO`,
     * modificabile solo fino alla nuova approvazione.
     */
    async avviaRettificaRendiconto(input: RettificaRendicontoServiceInput): Promise<IEsercizioContabile> {
      const esercizio = await caricaEsercizio(input.condominioId, input.esercizioId);
      const rettifica = preparaRettificaRendicontoLogic({
        statoRendiconto: esercizio.stato_rendiconto ?? 'IN_PREPARAZIONE',
        motivo: input.motivo,
        esercizioId: esercizio.id,
        condominioId: input.condominioId,
        autoreId: input.autoreId ?? null,
      });
      const aggiornato = await aggiornaEsercizioConLock(esercizio, {
        stato_rendiconto: rettifica.statoRendiconto,
        stato_modello: 'CHIUSO',
        autore_id: input.autoreId ?? esercizio.autore_id ?? null,
      });
      await registraEventoAudit(rettifica.eventoAudit);
      return aggiornato;
    },

    /**
     * Promemoria sull'obbligo di convocare l'assemblea di approvazione entro 180 giorni dalla chiusura
     * (RC-K8): alert a 60, 30 e 7 giorni, per ogni esercizio non ancora approvato.
     */
    async elencaPromemoriaApprovazioneRendiconto(
      condominioId: string,
      oggi: string = dataOggiIso(),
    ): Promise<PromemoriaApprovazioneEsercizioView[]> {
      const esercizi = unwrap(await db.from('esercizi_contabili').select('*').eq('condominio_id', condominioId));
      return esercizi
        .filter((e) => (e.stato_rendiconto ?? 'IN_PREPARAZIONE') !== 'APPROVATO' && e.data_fine <= oggi)
        .map((e) => ({
          esercizioId: e.id,
          anno: e.anno,
          promemoria: valutaPromemoriaApprovazioneRendicontoLogic({
            dataChiusuraEsercizio: e.data_fine,
            oggi,
            statoRendiconto: e.stato_rendiconto ?? null,
          }),
        }))
        .filter((x) => x.promemoria.attivo && (x.promemoria.soglia !== null || x.promemoria.scaduto));
    },

    /**
     * Elenca i conguagli già calcolati per un esercizio contabile.
     */
    async listConguagliEsercizio(
      condominioId: string,
      esercizioId: string,
    ): Promise<IConguaglioUnita[]> {
      return unwrap(
        await db
          .from('conguagli_unita')
          .select('*')
          .eq('condominio_id', condominioId)
          .eq('esercizio_id', esercizioId)
          .order('created_at', { ascending: true }),
      );
    },

    /**
     * Calcola e salva i conguagli per unità e gestione dell'esercizio: `quota consuntivo − rate versate`
     * (RC-L1, RC-L2, T5). I conguagli già regolati non vengono toccati.
     */
    async calcolaConguagliEsercizio(input: CalcolaConguagliServiceInput): Promise<CalcolaConguagliServiceOutput> {
      const esercizio = await caricaEsercizio(input.condominioId, input.esercizioId);
      assertRendicontoModificabile(esercizio.stato_rendiconto ?? null, 'calcolo conguagli');

      const movimenti = unwrap(
        await db
          .from('movimenti_contabili')
          .select('id, gestione_id, segno, stato_spesa, storno_di_id')
          .eq('condominio_id', input.condominioId)
          .eq('esercizio_id', input.esercizioId),
      ).filter((m) => m.segno === '-' && (m.stato_spesa ?? 'REGISTRATA') === 'REGISTRATA' && !m.storno_di_id);
      const gestionePerMovimento = new Map(movimenti.map((m) => [m.id, m.gestione_id ?? null]));

      const riparti: IRipartoSpesa[] = movimenti.length
        ? unwrap(
            await db
              .from('riparti_spese')
              .select('*')
              .eq('condominio_id', input.condominioId)
              .in('movimento_id', movimenti.map((m) => m.id)),
          )
        : [];

      interface Accumulatore {
        unitaId: string;
        gestioneId: string | null;
        soggettoId: string | null;
        utenteId: string | null;
        quota: number;
        rate: number;
      }
      const righe = new Map<string, Accumulatore>();
      const chiave = (u: string, g: string | null, s: string | null): string => `${u}|${g ?? ''}|${s ?? ''}`;
      for (const r of riparti) {
        const g = gestionePerMovimento.get(r.movimento_id) ?? null;
        const k = chiave(r.unita_id, g, r.soggetto_id);
        const acc = righe.get(k) ?? {
          unitaId: r.unita_id,
          gestioneId: g,
          soggettoId: r.soggetto_id,
          utenteId: r.utente_id,
          quota: 0,
          rate: 0,
        };
        acc.quota += r.importo_quota_centesimi;
        righe.set(k, acc);
      }

      const testate = unwrap(
        await db.from('rate_testata').select('*').eq('esercizio_id', input.esercizioId),
      );
      const gestionePerTestata = new Map(testate.map((t) => [t.id, t.gestione_id ?? null]));
      const dettagli: IRataDettaglio[] = testate.length
        ? unwrap(
            await db
              .from('rate_dettaglio')
              .select('*')
              .in('rata_testata_id', testate.map((t) => t.id)),
          )
        : [];
      for (const d of dettagli) {
        const versato = d.importo_pagato_centesimi ?? Math.round(d.importo_pagato * 100);
        if (versato <= 0) continue;
        const g = gestionePerTestata.get(d.rata_testata_id) ?? null;
        let k = chiave(d.unita_id, g, d.soggetto_id ?? null);
        if (!righe.has(k)) {
          // Rate senza soggetto: si attribuiscono alla prima riga di riparto della stessa unità e gestione
          const prefisso = `${d.unita_id}|${g ?? ''}|`;
          const esistente = [...righe.keys()].find((x) => x.startsWith(prefisso));
          if (esistente) k = esistente;
        }
        const acc = righe.get(k) ?? {
          unitaId: d.unita_id,
          gestioneId: g,
          soggettoId: d.soggetto_id ?? null,
          utenteId: d.utente_id,
          quota: 0,
          rate: 0,
        };
        acc.rate += versato;
        righe.set(k, acc);
      }

      const risultato = calcolaConguagliEsercizioLogic(
        [...righe.values()].map((a) => ({
          unitaId: a.unitaId,
          soggettoId: a.soggettoId,
          utenteId: a.utenteId,
          gestioneId: a.gestioneId,
          periodoDa: esercizio.data_inizio,
          periodoA: esercizio.data_fine,
          quotaConsuntivoCent: a.quota,
          rateVersateCent: a.rate,
        })),
      );

      const esistenti = unwrap(
        await db
          .from('conguagli_unita')
          .select('*')
          .eq('condominio_id', input.condominioId)
          .eq('esercizio_id', input.esercizioId),
      );
      const conguagli: IConguaglioUnita[] = [];
      for (const c of risultato.perUnita) {
        const presente = esistenti.find(
          (e) =>
            e.unita_id === c.unitaId &&
            (e.gestione_id ?? null) === c.gestioneId &&
            (e.soggetto_id ?? null) === c.soggettoId &&
            e.periodo_da === esercizio.data_inizio &&
            e.periodo_a === esercizio.data_fine,
        );
        const valori = {
          quota_consuntivo_centesimi: c.quotaConsuntivoCent,
          rate_versate_centesimi: c.rateVersateCent,
          saldo_conguaglio_centesimi: c.conguaglioCent,
          autore_id: input.autoreId ?? null,
        };
        if (presente) {
          if (presente.modalita_regolazione && presente.modalita_regolazione !== 'DA_REGOLARE') {
            conguagli.push(presente);
            continue;
          }
          conguagli.push(
            unwrap(
              await db
                .from('conguagli_unita')
                .update(valori)
                .eq('id', presente.id)
                .eq('condominio_id', input.condominioId)
                .select('*')
                .single(),
            ),
          );
        } else {
          conguagli.push(
            unwrap(
              await db
                .from('conguagli_unita')
                .insert({
                  condominio_id: input.condominioId,
                  esercizio_id: input.esercizioId,
                  gestione_id: c.gestioneId,
                  unita_id: c.unitaId,
                  utente_id: c.utenteId,
                  soggetto_id: c.soggettoId,
                  periodo_da: esercizio.data_inizio,
                  periodo_a: esercizio.data_fine,
                  modalita_regolazione: 'DA_REGOLARE',
                  ...valori,
                })
                .select('*')
                .single(),
            ),
          );
        }
      }
      return { conguagli, risultato };
    },

    /**
     * Regola un credito di conguaglio: compensazione sulla prima rata dell'esercizio successivo oppure
     * rimborso, a scelta dell'amministratore, con tracciamento in audit (RC-L5).
     */
    async regolaConguaglio(input: RegolaConguaglioServiceInput): Promise<RegolaConguaglioServiceOutput> {
      const conguaglio = unwrap(
        await db
          .from('conguagli_unita')
          .select('*')
          .eq('id', input.conguaglioId)
          .eq('condominio_id', input.condominioId)
          .single(),
      );
      if (conguaglio.modalita_regolazione && conguaglio.modalita_regolazione !== 'DA_REGOLARE') {
        throw new Error(`Il conguaglio è già stato regolato (${conguaglio.modalita_regolazione}).`);
      }

      let rata: IRataDettaglio | null = null;
      if (input.scelta === 'COMPENSAZIONE_PRIMA_RATA' && input.primaRataSuccessivaId) {
        rata = unwrap(
          await db.from('rate_dettaglio').select('*').eq('id', input.primaRataSuccessivaId).single(),
        );
      }

      const regolazione = pianificaRegolazioneConguaglioLogic({
        conguaglioCent: conguaglio.saldo_conguaglio_centesimi,
        scelta: input.scelta,
        primaRataSuccessiva: rata
          ? {
              id: rata.id,
              importoDovutoCent: rata.importo_dovuto_centesimi ?? Math.round(rata.importo_dovuto * 100),
            }
          : null,
        conguaglioId: conguaglio.id,
        condominioId: input.condominioId,
        autoreId: input.autoreId ?? null,
      });

      if (rata && regolazione.nuovoImportoPrimaRataCent !== null) {
        assertOk(
          await db
            .from('rate_dettaglio')
            .update({
              importo_dovuto: centsToEuro(regolazione.nuovoImportoPrimaRataCent),
              importo_dovuto_centesimi: regolazione.nuovoImportoPrimaRataCent,
            })
            .eq('id', rata.id),
        );

        // Se la prima rata ha già una riga su un bollettino ancora in bozza/verificato, aggiorna importo riga e totale bollettino
        const { data: righeBoll } = await db
          .from('bollettini_righe')
          .select('*')
          .eq('condominio_id', input.condominioId)
          .eq('rata_dettaglio_id', rata.id);
        for (const rb of righeBoll ?? []) {
          const { data: boll } = await db
            .from('bollettini')
            .select('*')
            .eq('id', rb.bollettino_id)
            .eq('condominio_id', input.condominioId)
            .maybeSingle();
          if (!boll || (boll.stato !== 'BOZZA' && boll.stato !== 'VERIFICATO')) continue;
          const deltaCent = regolazione.nuovoImportoPrimaRataCent - rb.importo_centesimi;
          await db
            .from('bollettini_righe')
            .update({ importo_centesimi: regolazione.nuovoImportoPrimaRataCent })
            .eq('id', rb.id)
            .eq('condominio_id', input.condominioId);
          await db
            .from('bollettini')
            .update({
              totale_centesimi: Math.max(0, normalizzaCentesimi(boll.totale_centesimi + deltaCent)),
              versione_lock: (boll.versione_lock ?? 1) + 1,
            })
            .eq('id', boll.id)
            .eq('condominio_id', input.condominioId);
        }
      }

      const aggiornato = unwrap(
        await db
          .from('conguagli_unita')
          .update({
            modalita_regolazione: regolazione.modalitaRegolazione,
            rata_compensazione_id: regolazione.rataCompensazioneId,
            autore_id: input.autoreId ?? conguaglio.autore_id ?? null,
          })
          .eq('id', conguaglio.id)
          .eq('condominio_id', input.condominioId)
          .select('*')
          .single(),
      );
      const auditLog = await registraEventoAudit(regolazione.eventoAudit);
      return { conguaglio: aggiornato, regolazione, auditLog };
    },

    /**
     * Genera i bollettini di conguaglio a parte per le sole unità con saldo a DEBITO ancora da regolare,
     * creando una rata dedicata (`Conguaglio Esercizio YYYY`) e aggiornando lo stato dei conguagli.
     */
    async generaBollettiniConguaglio(
      input: GeneraBollettiniConguaglioServiceInput,
    ): Promise<GeneraBollettiniConguaglioServiceOutput> {
      const esercizio = await caricaEsercizio(input.condominioId, input.esercizioId);
      const tuttiConguagli = await this.listConguagliEsercizio(input.condominioId, input.esercizioId);
      const filtroIds = input.conguaglioIds && input.conguaglioIds.length > 0 ? new Set(input.conguaglioIds) : null;

      const candidati = tuttiConguagli.filter(
        (c) =>
          c.saldo_conguaglio_centesimi > 0 &&
          (!c.modalita_regolazione || c.modalita_regolazione === 'DA_REGOLARE') &&
          (!filtroIds || filtroIds.has(c.id)),
      );

      if (candidati.length === 0) {
        throw new Error(
          'Nessun conguaglio a debito ancora da regolare per generare i bollettini.',
        );
      }

      const unitaRiparto = await caricaUnitaCondominioPerRiparto(input.condominioId);
      const unitaMap = new Map(unitaRiparto.map((u) => [u.id, u]));

      const annoBollettini = Number(input.dataScadenza.trim().slice(0, 4)) || esercizio.anno;
      const primoProgressivo = await prossimoProgressivoBollettino(
        input.condominioId,
        annoBollettini,
      );

      const piano = preparaBollettiniConguaglio({
        annoEsercizio: esercizio.anno,
        dataScadenza: input.dataScadenza,
        titolo: input.titolo,
        numeroProgressivoIniziale: primoProgressivo,
        annoBollettini,
        conguagliDebito: candidati.map((c) => {
          const u = unitaMap.get(c.unita_id);
          return {
            conguaglioId: c.id,
            unitaId: c.unita_id,
            interno: u?.interno ?? c.unita_id.slice(0, 8),
            utenteId: c.utente_id ?? u?.utenteId ?? null,
            soggettoId: c.soggetto_id ?? u?.soggettoId ?? null,
            intestazioneDestinatario:
              u?.intestazioneDestinatario ?? `Unità ${u?.interno ?? c.unita_id.slice(0, 8)}`,
            saldoDebitoCent: c.saldo_conguaglio_centesimi,
          };
        }),
      });

      const rateTestata = unwrap(
        await db
          .from('rate_testata')
          .insert({
            condominio_id: input.condominioId,
            esercizio_id: input.esercizioId,
            gestione_id: null,
            preventivo_id: null,
            versione_preventivo: 1,
            stato_preventivo: 'APPROVATO',
            numero_rata: null,
            data_scadenza: piano.dataScadenza,
            descrizione: piano.descrizioneRata,
            pubblicata: Boolean(input.pubblicaSubitoRate),
            autore_id: input.autoreId ?? null,
          })
          .select('*')
          .single(),
      );

      const dettagliPayload: TablesInsert<'rate_dettaglio'>[] = piano.dettagliPerUnita.map((d) => ({
        condominio_id: input.condominioId,
        rata_testata_id: rateTestata.id,
        unita_id: d.unitaId,
        utente_id: d.utenteId,
        soggetto_id: d.soggettoId,
        obbligato_in_solido_utente_id: null,
        importo_dovuto: centsToEuro(d.importoDovutoCent),
        importo_pagato: 0,
        importo_dovuto_centesimi: d.importoDovutoCent,
        importo_pagato_centesimi: 0,
        stato: 'DA_PAGARE',
        stato_rata_modello: 'PIANIFICATA',
        data_esigibilita: piano.dataScadenza,
        versione_motore_calcolo: VERSIONE_MOTORE_CALCOLO,
        autore_id: input.autoreId ?? null,
      }));

      const rateDettaglio = unwrap(
        await db.from('rate_dettaglio').insert(dettagliPayload).select('*'),
      );
      const mappaRataDettaglioByUnita = new Map<string, string>(
        rateDettaglio.map((d) => [d.unita_id, d.id]),
      );

      const bollettiniBozza: Array<{ bollettino: IBollettino; righe: IBollettinoRiga[] }> = [];
      for (const bollGen of piano.bollettiniProposti) {
        const bollettinoRow = unwrap(
          await db
            .from('bollettini')
            .insert({
              condominio_id: input.condominioId,
              esercizio_id: input.esercizioId,
              anno: bollGen.anno,
              numero_progressivo: bollGen.numeroProgressivo,
              destinatario_utente_id: bollGen.destinatarioUtenteId,
              destinatario_soggetto_id: bollGen.destinatarioSoggettoId,
              intestazione_destinatario: bollGen.intestazioneDestinatario,
              totale_centesimi: bollGen.totaleCent,
              importo_pagato_centesimi: 0,
              data_emissione: null,
              data_scadenza: bollGen.dataScadenza,
              stato: 'BOZZA',
              iban_accredito: input.ibanAccredito ?? null,
              causale_versamento: `${piano.descrizioneRata} — Avviso n. ${bollGen.numeroProgressivo}/${bollGen.anno}`,
              versione: 1,
              versione_lock: 1,
              versione_motore_calcolo: bollGen.versioneMotoreCalcolo,
              autore_id: input.autoreId ?? null,
            })
            .select('*')
            .single(),
        );

        const righePayload: TablesInsert<'bollettini_righe'>[] = bollGen.righe.map((r) => ({
          condominio_id: input.condominioId,
          bollettino_id: bollettinoRow.id,
          rata_dettaglio_id: mappaRataDettaglioByUnita.get(r.unitaId) ?? null,
          unita_id: r.unitaId,
          gestione_id: null,
          descrizione: r.descrizione,
          importo_centesimi: r.importoCent,
          data_scadenza: r.dataScadenza,
        }));

        const righeRows = unwrap(
          await db.from('bollettini_righe').insert(righePayload).select('*'),
        );

        bollettiniBozza.push({ bollettino: bollettinoRow, righe: righeRows });
      }

      const conguagliAggiornati: IConguaglioUnita[] = [];
      for (const c of candidati) {
        const rataDettId = mappaRataDettaglioByUnita.get(c.unita_id) ?? null;
        const aggiornato = unwrap(
          await db
            .from('conguagli_unita')
            .update({
              modalita_regolazione: 'COMPENSATO_RATA',
              rata_compensazione_id: rataDettId,
              autore_id: input.autoreId ?? c.autore_id ?? null,
            })
            .eq('id', c.id)
            .eq('condominio_id', input.condominioId)
            .select('*')
            .single(),
        );
        conguagliAggiornati.push(aggiornato);
      }

      return {
        rateTestata,
        rateDettaglio,
        bollettiniBozza,
        conguagliAggiornati,
      };
    },

    /**
     * Riporta un saldo di conguaglio (debito o credito) sul nuovo esercizio contabile come saldo pregresso
     * e aggiorna `conguagli_unita.modalita_regolazione = 'RIPORTATO_NUOVO_ESERCIZIO'`.
     */
    async riportaConguaglioNuovoEsercizio(
      input: RiportaConguaglioNuovoEsercizioServiceInput,
    ): Promise<RiportaConguaglioNuovoEsercizioServiceOutput> {
      const conguaglio = unwrap(
        await db
          .from('conguagli_unita')
          .select('*')
          .eq('id', input.conguaglioId)
          .eq('condominio_id', input.condominioId)
          .single(),
      );
      if (conguaglio.modalita_regolazione && conguaglio.modalita_regolazione !== 'DA_REGOLARE') {
        throw new Error(`Il conguaglio è già stato regolato (${conguaglio.modalita_regolazione}).`);
      }
      const saldoCent = normalizzaCentesimi(conguaglio.saldo_conguaglio_centesimi);
      if (saldoCent === 0) {
        throw new Error('Un conguaglio in pareggio non richiede riporto al nuovo esercizio.');
      }

      let saldoPregresso: ISaldoPregresso | null = null;
      if (input.esercizioDestinazioneId) {
        const esercizioOrig = await caricaEsercizio(input.condominioId, conguaglio.esercizio_id);
        const { data: esistente } = await db
          .from('saldi_pregressi')
          .select('*')
          .eq('esercizio_id', input.esercizioDestinazioneId)
          .eq('unita_id', conguaglio.unita_id)
          .maybeSingle();

        if (esistente) {
          const precedenteCent =
            esistente.importo_centesimi ?? Math.round(Number(esistente.importo ?? 0) * 100);
          const nuovoCent = normalizzaCentesimi(precedenteCent + saldoCent);
          saldoPregresso = unwrap(
            await db
              .from('saldi_pregressi')
              .update({
                importo: centsToEuro(nuovoCent),
                importo_centesimi: nuovoCent,
                note: [
                  esistente.note,
                  `Riporto conguaglio esercizio ${esercizioOrig.anno}`,
                ]
                  .filter(Boolean)
                  .join(' · '),
                autore_id: input.autoreId ?? esistente.autore_id ?? null,
              })
              .eq('id', esistente.id)
              .select('*')
              .single(),
          );
        } else {
          saldoPregresso = unwrap(
            await db
              .from('saldi_pregressi')
              .insert({
                condominio_id: input.condominioId,
                esercizio_id: input.esercizioDestinazioneId,
                gestione_id: conguaglio.gestione_id,
                unita_id: conguaglio.unita_id,
                utente_id: conguaglio.utente_id,
                soggetto_id: conguaglio.soggetto_id,
                anno_competenza: esercizioOrig.anno,
                importo: centsToEuro(saldoCent),
                importo_centesimi: saldoCent,
                importo_pagato_centesimi: 0,
                note: `Riporto conguaglio esercizio ${esercizioOrig.anno}`,
                autore_id: input.autoreId ?? null,
              })
              .select('*')
              .single(),
          );
        }
      }

      const aggiornato = unwrap(
        await db
          .from('conguagli_unita')
          .update({
            modalita_regolazione: 'RIPORTATO_NUOVO_ESERCIZIO',
            autore_id: input.autoreId ?? conguaglio.autore_id ?? null,
          })
          .eq('id', conguaglio.id)
          .eq('condominio_id', input.condominioId)
          .select('*')
          .single(),
      );

      return { conguaglio: aggiornato, saldoPregresso };
    },

    /**
     * Apre/crea un nuovo esercizio contabile per il condominio e predispone la gestione ordinaria predefinita (B-05).
     */
    async creaEsercizioContabile(
      input: CreaEsercizioContabileServiceInput,
    ): Promise<IEsercizioContabile> {
      const anno = Math.trunc(input.anno);
      if (!Number.isFinite(anno) || anno < 1990 || anno > 2100) {
        throw new RangeError('L’anno dell’esercizio deve essere compreso tra 1990 e 2100.');
      }
      const dataInizio = input.dataInizio.trim().slice(0, 10);
      const dataFine = input.dataFine.trim().slice(0, 10);
      if (!dataInizio || !dataFine || dataFine <= dataInizio) {
        throw new Error('La data di fine esercizio deve essere successiva alla data di inizio.');
      }

      const saldoConto = normalizzaCentesimi(input.saldoInizialeContoCent ?? 0);
      const saldoCassa = normalizzaCentesimi(input.saldoInizialeCassaCent ?? 0);
      if (saldoConto < 0 || saldoCassa < 0) {
        throw new RangeError('I saldi iniziali non possono essere negativi.');
      }

      const fineDate = new Date(`${dataFine}T12:00:00Z`);
      fineDate.setUTCDate(fineDate.getUTCDate() + 180);
      const scadenza180 = fineDate.toISOString().slice(0, 10);

      const esercizio = unwrap(
        await db
          .from('esercizi_contabili')
          .insert({
            condominio_id: input.condominioId,
            anno,
            data_inizio: dataInizio,
            data_fine: dataFine,
            stato: 'PREVENTIVO',
            stato_modello: 'APERTO',
            stato_rendiconto: 'IN_PREPARAZIONE',
            saldo_iniziale_conto_centesimi: saldoConto,
            saldo_iniziale_cassa_centesimi: saldoCassa,
            scadenza_approvazione_180gg: scadenza180,
            autore_id: input.autoreId ?? null,
          })
          .select('*')
          .single(),
      );

      // Crea best-effort la gestione ordinaria predefinita
      try {
        await db.from('gestioni_esercizio').insert({
          condominio_id: input.condominioId,
          esercizio_id: esercizio.id,
          nome: `Gestione Ordinaria ${anno}`,
          tipo: 'ORDINARIA',
          stato: 'ATTIVA',
          autore_id: input.autoreId ?? null,
        });
      } catch {
        // Ignora se già presente o non necessario
      }

      return esercizio;
    },

    /**
     * Verifica ed emette in blocco tutti i bollettini indicati (BOZZA -> VERIFICATO -> EMESSO) (B-12).
     */
    async emettiBollettiniInBlocco(
      input: EmettiBollettiniInBloccoServiceInput,
    ): Promise<EmettiBollettiniInBloccoServiceOutput> {
      const emessi: IBollettino[] = [];
      const falliti: Array<{ bollettinoId: string; errore: string }> = [];

      for (const bollettinoId of input.bollettinoIds) {
        try {
          const caricato = await this.getBollettinoConRighe(bollettinoId, input.condominioId);
          if (!caricato) {
            falliti.push({ bollettinoId, errore: 'Bollettino non trovato.' });
            continue;
          }
          if (caricato.bollettino.stato === 'BOZZA') {
            await this.verificaBollettino({
              bollettinoId,
              condominioId: input.condominioId,
            });
          }
          const esito = await this.emettiBollettino({
            bollettinoId,
            condominioId: input.condominioId,
            confermaEsplicitaAdmin: true,
            confermatoDa: input.confermatoDa,
            dataEmissione: input.dataEmissione,
          });
          emessi.push(esito.bollettino);
        } catch (err) {
          falliti.push({
            bollettinoId,
            errore: err instanceof Error ? err.message : 'Errore durante l’emissione.',
          });
        }
      }

      return { emessi, falliti };
    },

    /**
     * Registra un sollecito formale di pagamento e invia una notifica in-app al condòmino (B-18).
     */
    async inviaSollecitoMorosita(
      input: InviaSollecitoMorositaServiceInput,
    ): Promise<InviaSollecitoMorositaServiceOutput> {
      const livello = input.livelloGravita ?? 1;
      const sollecito = unwrap(
        await db
          .from('solleciti_morosita')
          .insert({
            unita_id: input.unitaId,
            utente_id: input.utenteId ?? null,
            rata_dettaglio_id: input.rataDettaglioId ?? null,
            livello_gravita: livello,
          })
          .select('id')
          .single(),
      );

      let notificaInviata = false;
      if (input.utenteId) {
        const importo = `${(normalizzaCentesimi(input.importoScadutoCent) / 100).toFixed(2).replace('.', ',')} €`;
        const contesto = input.nomeCondominio ? ` (${input.nomeCondominio})` : '';
        try {
          const { error } = await db.from('notifiche').insert({
            utente_id: input.utenteId,
            condominio_id: input.condominioId,
            titolo: `Promemoria pagamento quota condominiale${contesto}`,
            corpo: `Risulta un importo scaduto di ${importo}. Ti invitiamo a regolarizzare il versamento appena possibile.`,
            tipo: 'SOLLECITO_PAGAMENTO',
            riferimento_tabella: 'solleciti_morosita',
            riferimento_id: sollecito.id,
            letta: false,
          });
          if (!error) notificaInviata = true;
        } catch {
          // Best-effort notifica in-app
        }
      }

      return {
        sollecitoId: sollecito.id,
        notificaInviata,
      };
    },

    // =========================================================================
    // 10. ESPORTAZIONE E CONSEGNA RISERVATA PDF CONTABILITÀ (GENERALE & SINGOLO)
    // =========================================================================

    /**
     * Carica in sola lettura tutti i dati reali necessari per comporre il Fascicolo
     * del Rendiconto Condominiale Generale (6 fogli A4 ex art. 1130-bis c.c.).
     */
    async caricaDatiRendicontoGeneralePdf(
      condominioId: string,
      esercizioId: string,
    ): Promise<RendicontoGeneralePdfInput> {
      const [condRes, esercizio] = await Promise.all([
        db.from('condomini').select('*').eq('id', condominioId).single(),
        caricaEsercizio(condominioId, esercizioId),
      ]);
      const condominioRow = unwrap(condRes);

      const [
        adminRes,
        movimentiRaw,
        vociCat,
        pianoConti,
        sottoconti,
        fornitoriRes,
        preventiviRes,
        testateRes,
        fondiRes,
        conguagliRes,
        palazziRes,
        tabelleRes,
      ] = await Promise.all([
        condominioRow.admin_id
          ? db.from('utenti').select('id, nome_cognome, email').eq('id', condominioRow.admin_id).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        db.from('movimenti_contabili').select('*').eq('condominio_id', condominioId).eq('esercizio_id', esercizioId),
        db.from('voci_spesa_catalogo').select('id, codice, nome').eq('condominio_id', condominioId),
        db.from('piano_dei_conti').select('id, codice, descrizione_macro').eq('condominio_id', condominioId),
        db.from('sottoconti').select('id, piano_conto_id, descrizione_micro'),
        db.from('fornitori').select('id, ragione_sociale').eq('condominio_id', condominioId),
        db.from('preventivi').select('*').eq('condominio_id', condominioId).eq('esercizio_id', esercizioId),
        db.from('rate_testata').select('*').eq('esercizio_id', esercizioId).order('data_scadenza', { ascending: true }),
        db.from('fondi').select('*').eq('condominio_id', condominioId),
        db.from('conguagli_unita').select('*').eq('condominio_id', condominioId).eq('esercizio_id', esercizioId),
        db.from('palazzi').select('id, nome_identificativo').eq('condominio_id', condominioId),
        db.from('tabelle_millesimali').select('*').eq('condominio_id', condominioId),
      ]);

      const movimenti = unwrap(movimentiRaw).filter(
        (m) => (m.stato_spesa ?? 'REGISTRATA') === 'REGISTRATA' && !m.storno_di_id,
      );
      const palazzi = unwrap(palazziRes);
      const palazzoIds = palazzi.map((p) => p.id);
      const tabelle = unwrap(tabelleRes);
      const testate = unwrap(testateRes);
      const preventivi = unwrap(preventiviRes);

      const [scaleRes, unitaRes, ripartiRes, dettagliRes, prevVociRes, quoteRes] = await Promise.all([
        palazzoIds.length > 0
          ? db.from('scale_colonne').select('id, nome').in('palazzo_id', palazzoIds)
          : Promise.resolve({ data: [], error: null }),
        palazzoIds.length > 0
          ? db.from('unita_immobiliari').select('id, palazzo_id, scala_colonna_id, interno, piano').in('palazzo_id', palazzoIds).order('interno')
          : Promise.resolve({ data: [], error: null }),
        movimenti.length > 0
          ? db.from('riparti_spese').select('*').eq('condominio_id', condominioId).in('movimento_id', movimenti.map((m) => m.id))
          : Promise.resolve({ data: [], error: null }),
        testate.length > 0
          ? db.from('rate_dettaglio').select('*').in('rata_testata_id', testate.map((t) => t.id))
          : Promise.resolve({ data: [], error: null }),
        preventivi.length > 0
          ? db.from('preventivi_voci').select('*').in('preventivo_id', preventivi.map((p) => p.id))
          : Promise.resolve({ data: [], error: null }),
        tabelle.length > 0
          ? db.from('quote_millesimali').select('*').in('tabella_id', tabelle.map((t) => t.id))
          : Promise.resolve({ data: [], error: null }),
      ]);

      const unitaList = unwrap(unitaRes);
      const unitaIds = unitaList.map((u) => u.id);
      const oggi = new Date().toISOString().slice(0, 10);
      const anagrafiche =
        unitaIds.length > 0
          ? unwrap(
              await db
                .from('anagrafiche_unita')
                .select('unita_id, utente_id, soggetto_id, is_referente_bollettino, data_fine')
                .in('unita_id', unitaIds)
                .or(`data_fine.is.null,data_fine.gte.${oggi}`),
            )
          : [];

      const utenteIds = [...new Set(anagrafiche.map((a) => a.utente_id).filter(Boolean))];
      const utentiList =
        utenteIds.length > 0
          ? unwrap(await db.from('utenti').select('id, nome_cognome, email').in('id', utenteIds))
          : [];
      const mappaUtenti = new Map(utentiList.map((u) => [u.id, u]));

      const mappaPalazzi = new Map(palazzi.map((p) => [p.id, p.nome_identificativo]));
      const mappaScale = new Map(unwrap(scaleRes).map((s) => [s.id, s.nome]));
      const mappaVociCat = new Map(unwrap(vociCat).map((v) => [v.id, v]));
      const mappaPianoConti = new Map(unwrap(pianoConti).map((p) => [p.id, p]));
      const mappaSottoconti = new Map(unwrap(sottoconti).map((s) => [s.id, s]));
      const mappaFornitori = new Map(unwrap(fornitoriRes).map((f) => [f.id, f.ragione_sociale]));
      const mappaTabelle = new Map(tabelle.map((t) => [t.id, t]));

      // Categoria descrittiva di un movimento
      const risolviCategoria = (
        voceId?: string | null,
        sottocontoId?: string | null,
        tag?: string | null,
      ): { codice: string; nome: string } => {
        if (voceId && mappaVociCat.has(voceId)) {
          const v = mappaVociCat.get(voceId)!;
          return { codice: v.codice, nome: v.nome };
        }
        if (sottocontoId && mappaSottoconti.has(sottocontoId)) {
          const sc = mappaSottoconti.get(sottocontoId)!;
          const macro = mappaPianoConti.get(sc.piano_conto_id);
          return {
            codice: macro?.codice ?? 'GEN',
            nome: macro ? `${macro.descrizione_macro} — ${sc.descrizione_micro}` : sc.descrizione_micro,
          };
        }
        return tag === 'STRAORDINARIA'
          ? { codice: 'STRA', nome: 'Spese Straordinarie' }
          : { codice: 'ORD', nome: 'Spese Ordinarie Generali' };
      };

      const movimentiOrdinati = ordinaRegistroCronologico(movimenti, 'asc');
      const dettagliRate = unwrap(dettagliRes);
      const riparti = unwrap(ripartiRes);
      const fondi = unwrap(fondiRes).filter((f) => !f.esercizio_id || f.esercizio_id === esercizioId);

      // Calcolo / recupero Riepilogo Finanziario
      const incassiRateCent = dettagliRate.reduce(
        (acc, d) => acc + (d.importo_pagato_centesimi ?? Math.round(Number(d.importo_pagato ?? 0) * 100)),
        0,
      );
      const creditiCondomini = dettagliRate
        .map((d) => {
          const dov = d.importo_dovuto_centesimi ?? Math.round(Number(d.importo_dovuto ?? 0) * 100);
          const pag = d.importo_pagato_centesimi ?? Math.round(Number(d.importo_pagato ?? 0) * 100);
          return dov > pag ? { unitaId: d.unita_id, soggettoId: d.soggetto_id ?? null, importoCent: dov - pag } : null;
        })
        .filter((x): x is { unitaId: string; soggettoId: string | null; importoCent: number } => x !== null);

      const movRiepilogo: Array<{ importoCent: number; segno: '+' | '-'; mezzo: 'CONTO' | 'CASSA' }> =
        movimentiOrdinati.map((m) => ({
          importoCent: centesimiMovimento(m),
          segno: m.segno,
          mezzo: m.eccezione_conto_corrente ? 'CASSA' : 'CONTO',
        }));
      if (incassiRateCent > 0) {
        movRiepilogo.push({ importoCent: incassiRateCent, segno: '+', mezzo: 'CONTO' });
      }

      const riepilogoFinanziario =
        (esercizio.riepilogo_finanziario_json as unknown as RiepilogoFinanziario | null) ??
        costruisciRiepilogoFinanziarioLogic({
          saldoInizialeContoCent: esercizio.saldo_iniziale_conto_centesimi ?? 0,
          saldoInizialeCassaCent: esercizio.saldo_iniziale_cassa_centesimi ?? 0,
          movimenti: movRiepilogo,
          creditiVersoCondomini: creditiCondomini,
          debitiVersoFornitori: movimentiOrdinati
            .filter((m) => m.segno === '-' && m.fornitore_id && m.data_scadenza_fattura && m.data_scadenza_fattura > esercizio.data_fine)
            .map((m) => ({ fornitoreId: m.fornitore_id, importoCent: centesimiMovimento(m) })),
          fondi: fondi.filter((f) => f.stato !== 'CHIUSO').map((f) => ({
            id: f.id,
            nome: f.nome,
            tipo: f.tipo,
            saldoCent: f.saldo_attuale_centesimi,
          })),
        });

      // Spese per categoria + confronto con preventivo approvato (o piu' recente)
      const prevScelto =
        preventivi.find((p) => p.stato === 'APPROVATO') ??
        preventivi.find((p) => p.stato === 'BOZZA') ??
        preventivi[0] ??
        null;
      const vociPrev = prevScelto
        ? unwrap(prevVociRes).filter((v) => v.preventivo_id === prevScelto.id)
        : [];

      const gruppiCat = new Map<string, CategoriaSpesaPdfGruppo>();
      for (const vp of vociPrev) {
        const cat = risolviCategoria(vp.voce_spesa_id, vp.sottoconto_id, 'ORDINARIA');
        const key = `${cat.codice}|${cat.nome}`;
        const g = gruppiCat.get(key) ?? {
          codice: cat.codice,
          categoriaNome: cat.nome,
          tabellaNome: vp.tabella_millesimale_id ? (mappaTabelle.get(vp.tabella_millesimale_id)?.nome ?? null) : null,
          importoPreventivoCent: 0,
          importoConsuntivoCent: 0,
          movimenti: [],
        };
        g.importoPreventivoCent += vp.importo_previsto_centesimi;
        gruppiCat.set(key, g);
      }

      for (const m of movimentiOrdinati) {
        if (m.segno !== '-') continue;
        const cat = risolviCategoria(m.voce_spesa_id, m.sottoconto_id, m.tag_spesa);
        const key = `${cat.codice}|${cat.nome}`;
        const tabNome = m.tabella_millesimale_id ? (mappaTabelle.get(m.tabella_millesimale_id)?.nome ?? null) : null;
        const g = gruppiCat.get(key) ?? {
          codice: cat.codice,
          categoriaNome: cat.nome,
          tabellaNome: tabNome,
          importoPreventivoCent: 0,
          importoConsuntivoCent: 0,
          movimenti: [],
        };
        const imp = centesimiMovimento(m);
        g.importoConsuntivoCent += imp;
        g.movimenti.push({
          id: m.id,
          numeroProgressivo: m.numero_progressivo ?? null,
          data: m.data,
          descrizione: m.descrizione || 'Spesa condominiale',
          fornitoreNome: m.fornitore_id ? (mappaFornitori.get(m.fornitore_id) ?? null) : null,
          tabellaNome: tabNome,
          tagSpesa: m.tag_spesa === 'STRAORDINARIA' ? 'STRAORDINARIA' : 'ORDINARIA',
          importoCent: imp,
          numeroFattura: m.numero_fattura ?? null,
        });
        gruppiCat.set(key, g);
      }

      // Registro cronologico con saldo progressivo
      let saldoProgr =
        (esercizio.saldo_iniziale_conto_centesimi ?? 0) + (esercizio.saldo_iniziale_cassa_centesimi ?? 0);
      const registroCronologico: VoceRegistroCronologicoPdf[] = movimentiOrdinati.map((m) => {
        const imp = centesimiMovimento(m);
        saldoProgr += m.segno === '+' ? imp : -imp;
        const cat = risolviCategoria(m.voce_spesa_id, m.sottoconto_id, m.tag_spesa);
        return {
          numeroProgressivo: m.numero_progressivo ?? null,
          data: m.data,
          descrizione: m.descrizione || (m.segno === '+' ? 'Entrata' : 'Spesa'),
          categoria: cat.nome,
          mezzo: m.eccezione_conto_corrente ? 'CASSA' : 'CONTO',
          segno: m.segno,
          importoCent: imp,
          saldoProgressivoCent: saldoProgr,
          allegatoPresente: Boolean(m.doc_allegato_id),
        };
      });

      // Tabellone riparto per unita'
      const tabellaGenerale =
        tabelle.find((t) => (t.tipo ?? 'PROPRIETA') === 'PROPRIETA' && !t.valida_a) ?? tabelle[0] ?? null;
      const quoteAll = unwrap(quoteRes);
      const mappaMovimenti = new Map(movimentiOrdinati.map((m) => [m.id, m]));
      const conguagliSalvati = unwrap(conguagliRes);

      const tabelloneRiparto: RigaTabelloneRipartoPdf[] = unitaList.map((u) => {
        const pal = mappaPalazzi.get(u.palazzo_id) ?? '';
        const sca = u.scala_colonna_id ? (mappaScale.get(u.scala_colonna_id) ?? '') : '';
        const unitaLabel = [pal, sca ? `Scala ${sca}` : '', `Int. ${u.interno}`].filter(Boolean).join(' · ');

        const anagUnita = anagrafiche.filter((a) => a.unita_id === u.id);
        const refAnag = anagUnita.find((a) => a.is_referente_bollettino) ?? anagUnita[0];
        const titolareNome = refAnag?.utente_id
          ? (mappaUtenti.get(refAnag.utente_id)?.nome_cognome ?? 'Condòmino')
          : 'Non assegnato';

        const qGen = tabellaGenerale
          ? quoteAll.find((q) => q.tabella_id === tabellaGenerale.id && q.unita_id === u.id)
          : undefined;
        const millesimiGenerali = qGen
          ? typeof qGen.valore_millesimi_int === 'number' && qGen.valore_millesimi_int > 0
            ? qGen.valore_millesimi_int / 1000
            : Number(qGen.valore_millesimale)
          : 0;

        let quotaOrd = 0;
        let quotaStra = 0;
        for (const rp of riparti.filter((r) => r.unita_id === u.id)) {
          const mov = mappaMovimenti.get(rp.movimento_id);
          if (mov?.tag_spesa === 'STRAORDINARIA') quotaStra += rp.importo_quota_centesimi;
          else quotaOrd += rp.importo_quota_centesimi;
        }

        const congUnita = conguagliSalvati.filter((c) => c.unita_id === u.id);
        const totConsSalvato = congUnita.reduce((s, c) => s + c.quota_consuntivo_centesimi, 0);
        const totVersSalvato = congUnita.reduce((s, c) => s + c.rate_versate_centesimi, 0);
        const totVersDettagli = dettagliRate
          .filter((d) => d.unita_id === u.id)
          .reduce((s, d) => s + (d.importo_pagato_centesimi ?? Math.round(Number(d.importo_pagato ?? 0) * 100)), 0);

        const totaleConsuntivoCent = congUnita.length > 0 ? totConsSalvato : quotaOrd + quotaStra;
        const rateVersateCent = congUnita.length > 0 ? totVersSalvato : totVersDettagli;
        const saldoConguaglioCent = totaleConsuntivoCent - rateVersateCent;

        return {
          unitaId: u.id,
          unitaLabel,
          titolareNome,
          millesimiGenerali,
          quotaOrdinariaCent: quotaOrd,
          quotaStraordinariaCent: quotaStra,
          totaleConsuntivoCent,
          rateVersateCent,
          saldoConguaglioCent,
          statoRegolazione: congUnita[0]?.modalita_regolazione ?? null,
        };
      });

      // Piano rateale
      const pianoRate: RataPianoPdfVoce[] = testate.map((t) => {
        const dets = dettagliRate.filter((d) => d.rata_testata_id === t.id);
        const emesso = dets.reduce(
          (s, d) => s + (d.importo_dovuto_centesimi ?? Math.round(Number(d.importo_dovuto ?? 0) * 100)),
          0,
        );
        const incassato = dets.reduce(
          (s, d) => s + (d.importo_pagato_centesimi ?? Math.round(Number(d.importo_pagato ?? 0) * 100)),
          0,
        );
        return {
          numeroRata: t.numero_rata ?? null,
          descrizione: t.descrizione,
          dataScadenza: t.data_scadenza,
          pubblicata: t.pubblicata,
          totaleEmessoCent: emesso,
          totaleIncassatoCent: incassato,
          residuoCent: Math.max(0, emesso - incassato),
        };
      });

      // Sintesi morosita scadute
      const morositaAnalisi = await this.analizzaMorositaCondominio({ condominioId, esercizioId });
      const posizioniScadute = morositaAnalisi.perSoggetto.filter((p) => p.totaleEsigibileCent > 0);
      const totaleScadutoCent = posizioniScadute.reduce((s, p) => s + p.totaleEsigibileCent, 0);
      const posizioniOltre180gg = posizioniScadute.filter((p) => p.anzianitaMassimaGiorni >= 180).length;

      const adminUtente = adminRes.data;
      const condominioInfo: CondominioPdfInfo = {
        id: condominioRow.id,
        nome: condominioRow.nome,
        codiceFiscale: condominioRow.codice_fiscale,
        indirizzo: condominioRow.indirizzo,
        citta: condominioRow.citta,
        cap: condominioRow.cap,
        provincia: condominioRow.provincia,
        iban: condominioRow.iban_principale,
        amministratoreNome: adminUtente?.nome_cognome ?? null,
        amministratoreEmail: adminUtente?.email ?? null,
      };

      const esercizioInfo: EsercizioPdfInfo = {
        id: esercizio.id,
        anno: esercizio.anno,
        dataInizio: esercizio.data_inizio,
        dataFine: esercizio.data_fine,
        stato: esercizio.stato,
        statoModello: esercizio.stato_modello ?? null,
        statoRendiconto: esercizio.stato_rendiconto ?? null,
        notaSintetica: esercizio.nota_sintetica_esplicativa ?? null,
        registroCompleto: Boolean(esercizio.registro_contabilita_completo),
        deliberaApprovazione: esercizio.delibera_approvazione ?? null,
        dataApprovazione: esercizio.data_approvazione_rendiconto ?? null,
      };

      return {
        condominio: condominioInfo,
        esercizio: esercizioInfo,
        riepilogoFinanziario,
        fondi: fondi.map((f) => ({
          id: f.id,
          nome: f.nome,
          tipo: f.tipo,
          stato: f.stato,
          saldoAttualeCent: f.saldo_attuale_centesimi,
          obiettivoCent: f.importo_obiettivo_centesimi,
          deliberaCostituzione: f.delibera_costituzione,
        })),
        spesePerCategoria: [...gruppiCat.values()],
        tabelloneRiparto,
        registroCronologico,
        pianoRate,
        sintesiMorosita: {
          numeroPosizioniScadute: posizioniScadute.length,
          totaleScadutoCent,
          posizioniOltre180gg,
        },
        dataGenerazione: new Date(),
      };
    },

    /**
     * Carica le unità immobiliari associate al condòmino corrente nel condominio scelto.
     */
    async caricaUnitaResidentePerEstratto(
      userId: string,
      condominioId: string,
    ): Promise<Array<{ id: string; etichetta: string; interno: string }>> {
      if (!userId || !condominioId) return [];
      const oggi = new Date().toISOString().slice(0, 10);
      const [anag, ruoli, palazzi] = await Promise.all([
        db
          .from('anagrafiche_unita')
          .select('unita_id')
          .eq('utente_id', userId)
          .or(`data_fine.is.null,data_fine.gte.${oggi}`),
        db
          .from('utente_entita_ruolo')
          .select('unita_id')
          .eq('utente_id', userId)
          .not('unita_id', 'is', null),
        db.from('palazzi').select('id, nome_identificativo').eq('condominio_id', condominioId),
      ]);

      const candidateIds = new Set<string>();
      for (const a of unwrap(anag)) if (a.unita_id) candidateIds.add(a.unita_id);
      for (const r of unwrap(ruoli)) if (r.unita_id) candidateIds.add(r.unita_id);

      const palazziList = unwrap(palazzi);
      const palazzoIds = palazziList.map((p) => p.id);
      if (candidateIds.size === 0 || palazzoIds.length === 0) return [];

      const unita = unwrap(
        await db
          .from('unita_immobiliari')
          .select('id, palazzo_id, scala_colonna_id, interno')
          .in('id', [...candidateIds])
          .in('palazzo_id', palazzoIds)
          .order('interno'),
      );
      const mappaPal = new Map(palazziList.map((p) => [p.id, p.nome_identificativo]));

      return unita.map((u) => {
        const pal = mappaPal.get(u.palazzo_id);
        return {
          id: u.id,
          interno: u.interno,
          etichetta: pal ? `${pal} · Int. ${u.interno}` : `Int. ${u.interno}`,
        };
      });
    },

    /**
     * Carica in sola lettura i dati strettamente personali di una singola unità
     * per generare l'Estratto Conto Individuale del Condòmino (3 fogli A4).
     * Se `soloPerUtenteId` è valorizzato (vista Condòmino), verifica che l'unità
     * appartenga effettivamente a quell'utente.
     */
    async caricaDatiEstrattoContoCondominoPdf(params: {
      condominioId: string;
      esercizioId: string;
      unitaId: string;
      soloPerUtenteId?: string | null;
      notaAmministratore?: string | null;
    }): Promise<EstrattoContoCondominoPdfInput> {
      const { condominioId, esercizioId, unitaId, soloPerUtenteId, notaAmministratore } = params;
      if (!unitaId) {
        throw new Error('Seleziona un’unità immobiliare valida.');
      }

      if (soloPerUtenteId) {
        const mieUnita = await this.caricaUnitaResidentePerEstratto(soloPerUtenteId, condominioId);
        if (!mieUnita.some((u) => u.id === unitaId)) {
          throw new Error('Non hai accesso all’estratto conto di questa unità immobiliare.');
        }
      }

      const [condRes, esercizio, unitaRes] = await Promise.all([
        db.from('condomini').select('*').eq('id', condominioId).single(),
        caricaEsercizio(condominioId, esercizioId),
        db
          .from('unita_immobiliari')
          .select('id, palazzo_id, scala_colonna_id, interno, piano')
          .eq('id', unitaId)
          .single(),
      ]);
      const condominioRow = unwrap(condRes);
      const unitaRow = unwrap(unitaRes);

      const palazzoRow = unwrap(
        await db
          .from('palazzi')
          .select('id, condominio_id, nome_identificativo')
          .eq('id', unitaRow.palazzo_id)
          .single(),
      );
      if (palazzoRow.condominio_id !== condominioId) {
        throw new Error('L’unità selezionata non appartiene al condominio attivo.');
      }

      const oggi = new Date().toISOString().slice(0, 10);
      const [
        adminRes,
        scalaRes,
        anagRes,
        ruoliUnitaRes,
        quoteUnitaRes,
        tabelleRes,
        ripartiUnitaRes,
        conguagliUnitaRes,
        testateRes,
        bollettiniRigheRes,
        vociCatRes,
        pianoContiRes,
        sottocontiRes,
      ] = await Promise.all([
        condominioRow.admin_id
          ? db.from('utenti').select('id, nome_cognome, email').eq('id', condominioRow.admin_id).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        unitaRow.scala_colonna_id
          ? db.from('scale_colonne').select('id, nome').eq('id', unitaRow.scala_colonna_id).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        db
          .from('anagrafiche_unita')
          .select('*')
          .eq('unita_id', unitaId)
          .or(`data_fine.is.null,data_fine.gte.${oggi}`),
        db.from('utente_entita_ruolo').select('utente_id').eq('unita_id', unitaId),
        db.from('quote_millesimali').select('*').eq('unita_id', unitaId),
        db.from('tabelle_millesimali').select('*').eq('condominio_id', condominioId),
        db.from('riparti_spese').select('*').eq('condominio_id', condominioId).eq('unita_id', unitaId),
        db
          .from('conguagli_unita')
          .select('*')
          .eq('condominio_id', condominioId)
          .eq('esercizio_id', esercizioId)
          .eq('unita_id', unitaId),
        db
          .from('rate_testata')
          .select('*')
          .eq('esercizio_id', esercizioId)
          .order('data_scadenza', { ascending: true }),
        db.from('bollettini_righe').select('*').eq('condominio_id', condominioId).eq('unita_id', unitaId),
        db.from('voci_spesa_catalogo').select('id, codice, nome').eq('condominio_id', condominioId),
        db.from('piano_dei_conti').select('id, codice, descrizione_macro').eq('condominio_id', condominioId),
        db.from('sottoconti').select('id, piano_conto_id, descrizione_micro'),
      ]);

      // Risoluzione titolare effettivo dell'unita'
      const anagList = unwrap(anagRes);
      const ruoliList = unwrap(ruoliUnitaRes);
      const refAnag = anagList.find((a) => a.is_referente_bollettino) ?? anagList[0] ?? null;
      const targetUtenteId = soloPerUtenteId ?? refAnag?.utente_id ?? ruoliList[0]?.utente_id ?? null;

      let nomeTitolare = `Condòmino Int. ${unitaRow.interno}`;
      let emailTitolare: string | null = null;
      if (targetUtenteId) {
        const { data: uRow } = await db
          .from('utenti')
          .select('nome_cognome, email')
          .eq('id', targetUtenteId)
          .maybeSingle();
        if (uRow?.nome_cognome) nomeTitolare = uRow.nome_cognome;
        if (uRow?.email) emailTitolare = uRow.email;
      }

      // Quote millesimali dell'unita'
      const tabelle = unwrap(tabelleRes);
      const mappaTab = new Map(tabelle.map((t) => [t.id, t]));
      const quoteMillesimali: QuotaMillesimaleUnitaPdf[] = unwrap(quoteUnitaRes)
        .filter((q) => mappaTab.has(q.tabella_id))
        .map((q) => {
          const tab = mappaTab.get(q.tabella_id)!;
          const mill =
            typeof q.valore_millesimi_int === 'number' && q.valore_millesimi_int > 0
              ? q.valore_millesimi_int / 1000
              : Number(q.valore_millesimale);
          return {
            tabellaNome: tab.nome,
            tipoTabella: tab.tipo ?? 'PROPRIETA',
            millesimi: mill,
          };
        });

      // Riparti spese dell'esercizio per questa unita'
      const ripartiUnita = unwrap(ripartiUnitaRes);
      const movIds = [...new Set(ripartiUnita.map((r) => r.movimento_id))];
      const movimentiUnita =
        movIds.length > 0
          ? unwrap(
              await db
                .from('movimenti_contabili')
                .select('*')
                .eq('condominio_id', condominioId)
                .eq('esercizio_id', esercizioId)
                .in('id', movIds),
            ).filter((m) => m.segno === '-' && (m.stato_spesa ?? 'REGISTRATA') === 'REGISTRATA' && !m.storno_di_id)
          : [];
      const mappaMov = new Map(movimentiUnita.map((m) => [m.id, m]));
      const mappaVociCat = new Map(unwrap(vociCatRes).map((v) => [v.id, v]));
      const mappaPiano = new Map(unwrap(pianoContiRes).map((p) => [p.id, p]));
      const mappaSotto = new Map(unwrap(sottocontiRes).map((s) => [s.id, s]));

      const ripartiSpese: RipartoSpesaIndividualePdf[] = ripartiUnita
        .filter((rp) => mappaMov.has(rp.movimento_id))
        .map((rp) => {
          const m = mappaMov.get(rp.movimento_id)!;
          let categoria = m.tag_spesa === 'STRAORDINARIA' ? 'Spese Straordinarie' : 'Spese Ordinarie';
          if (m.voce_spesa_id && mappaVociCat.has(m.voce_spesa_id)) {
            categoria = mappaVociCat.get(m.voce_spesa_id)!.nome;
          } else if (m.sottoconto_id && mappaSotto.has(m.sottoconto_id)) {
            const sc = mappaSotto.get(m.sottoconto_id)!;
            const macro = mappaPiano.get(sc.piano_conto_id);
            categoria = macro ? `${macro.descrizione_macro} — ${sc.descrizione_micro}` : sc.descrizione_micro;
          }
          const tabNome = rp.tabella_millesimale_id
            ? (mappaTab.get(rp.tabella_millesimale_id)?.nome ?? 'Tabella generale')
            : 'Tabella generale';
          const tagSpesa: 'ORDINARIA' | 'STRAORDINARIA' =
            m.tag_spesa === 'STRAORDINARIA' ? 'STRAORDINARIA' : 'ORDINARIA';
          return {
            movimentoId: rp.movimento_id,
            unitaId,
            utenteId: rp.utente_id,
            data: m.data,
            categoria,
            descrizione: m.descrizione || 'Spesa condominiale',
            tagSpesa,
            tabellaNome: tabNome,
            totaleSpesaCondominioCent: centesimiMovimento(m),
            valoreMillesimale: Number(rp.valore_unitario ?? 0),
            sommaMillesimiPartecipanti: Number(rp.somma_valori_partecipanti ?? 1000),
            quotaPersonaleCent: rp.importo_quota_centesimi,
          };
        })
        .sort((a, b) => a.data.localeCompare(b.data));

      // Rate e bollettini strettamente personali di questa unita'
      const testate = unwrap(testateRes).filter((t) => !soloPerUtenteId || t.pubblicata);
      const mappaTestate = new Map(testate.map((t) => [t.id, t]));
      const rateDettaglio =
        testate.length > 0
          ? unwrap(
              await db
                .from('rate_dettaglio')
                .select('*')
                .eq('unita_id', unitaId)
                .in('rata_testata_id', testate.map((t) => t.id)),
            )
          : [];

      const bollettiniRighe = unwrap(bollettiniRigheRes);
      const bollIds = [...new Set(bollettiniRighe.map((b) => b.bollettino_id))];
      const bollettiniTestata =
        bollIds.length > 0
          ? unwrap(
              await db
                .from('bollettini')
                .select('*')
                .eq('condominio_id', condominioId)
                .eq('esercizio_id', esercizioId)
                .in('id', bollIds),
            ).filter((b) => b.stato !== 'BOZZA' && b.stato !== 'ANNULLATO' && b.stato !== 'RETTIFICATO')
          : [];

      const bollettiniERate: BollettinoRataIndividualePdf[] = [];

      for (const b of bollettiniTestata) {
        const righeUnita = bollettiniRighe.filter((rb) => rb.bollettino_id === b.id && rb.unita_id === unitaId);
        const dovuto = righeUnita.reduce((s, rb) => s + rb.importo_centesimi, 0);
        // Se il bollettino riguarda solo questa unita', usa il pagato esatto del bollettino; altrimenti proporzionale
        const pagato =
          b.totale_centesimi > 0 && dovuto === b.totale_centesimi
            ? b.importo_pagato_centesimi
            : Math.min(dovuto, b.importo_pagato_centesimi);
        bollettiniERate.push({
          id: b.id,
          unitaId,
          tipo: 'BOLLETTINO',
          descrizione: `Bollettino n. ${b.numero_progressivo}/${b.anno}${b.causale_versamento ? ` — ${b.causale_versamento}` : ''}`,
          dataScadenza: b.data_scadenza,
          dataPagamento: null,
          importoDovutoCent: dovuto,
          importoVersatoCent: pagato,
          residuoCent: Math.max(0, dovuto - pagato),
          stato: b.stato,
        });
      }

      if (bollettiniERate.length === 0) {
        for (const rd of rateDettaglio) {
          const testata = mappaTestate.get(rd.rata_testata_id);
          if (!testata) continue;
          const dovuto = rd.importo_dovuto_centesimi ?? Math.round(Number(rd.importo_dovuto ?? 0) * 100);
          const pagato = rd.importo_pagato_centesimi ?? Math.round(Number(rd.importo_pagato ?? 0) * 100);
          bollettiniERate.push({
            id: rd.id,
            unitaId,
            tipo: 'RATA',
            descrizione: testata.descrizione,
            dataScadenza: testata.data_scadenza,
            dataPagamento: rd.data_pagamento ?? null,
            importoDovutoCent: dovuto,
            importoVersatoCent: pagato,
            residuoCent: Math.max(0, dovuto - pagato),
            stato: rd.stato_rata_modello ?? rd.stato,
          });
        }
      }

      // Conguaglio dell'unita'
      const conguagliUnita = unwrap(conguagliUnitaRes);
      const quotaConsSalvata = conguagliUnita.reduce((s, c) => s + c.quota_consuntivo_centesimi, 0);
      const rateVersateSalvate = conguagliUnita.reduce((s, c) => s + c.rate_versate_centesimi, 0);
      const totRipartiCalc = ripartiSpese.reduce((s, r) => s + r.quotaPersonaleCent, 0);
      const totRateVersateCalc = rateDettaglio.reduce(
        (s, d) => s + (d.importo_pagato_centesimi ?? Math.round(Number(d.importo_pagato ?? 0) * 100)),
        0,
      );

      const quotaConsuntivoCent = conguagliUnita.length > 0 ? quotaConsSalvata : totRipartiCalc;
      const rateVersateCent = conguagliUnita.length > 0 ? rateVersateSalvate : totRateVersateCalc;
      const saldoConguaglioCent = quotaConsuntivoCent - rateVersateCent;

      const scalaNome = scalaRes.data?.nome ?? null;
      const etichettaUnita = [
        palazzoRow.nome_identificativo,
        scalaNome ? `Scala ${scalaNome}` : null,
        `Int. ${unitaRow.interno}`,
      ]
        .filter(Boolean)
        .join(' · ');

      const risultato: EstrattoContoCondominoPdfInput = {
        condominio: {
          id: condominioRow.id,
          nome: condominioRow.nome,
          codiceFiscale: condominioRow.codice_fiscale,
          indirizzo: condominioRow.indirizzo,
          citta: condominioRow.citta,
          cap: condominioRow.cap,
          provincia: condominioRow.provincia,
          iban: condominioRow.iban_principale,
          amministratoreNome: adminRes.data?.nome_cognome ?? null,
          amministratoreEmail: adminRes.data?.email ?? null,
        },
        esercizio: {
          id: esercizio.id,
          anno: esercizio.anno,
          dataInizio: esercizio.data_inizio,
          dataFine: esercizio.data_fine,
          stato: esercizio.stato,
          statoModello: esercizio.stato_modello ?? null,
          statoRendiconto: esercizio.stato_rendiconto ?? null,
          notaSintetica: esercizio.nota_sintetica_esplicativa ?? null,
          registroCompleto: Boolean(esercizio.registro_contabilita_completo),
          deliberaApprovazione: esercizio.delibera_approvazione ?? null,
          dataApprovazione: esercizio.data_approvazione_rendiconto ?? null,
        },
        unita: {
          id: unitaId,
          palazzoNome: palazzoRow.nome_identificativo,
          scalaNome,
          interno: unitaRow.interno,
          piano: unitaRow.piano,
          etichetta: etichettaUnita,
        },
        titolare: {
          utenteId: targetUtenteId,
          soggettoId: refAnag?.soggetto_id ?? null,
          nome: nomeTitolare,
          email: emailTitolare,
          periodoDa: conguagliUnita[0]?.periodo_da ?? esercizio.data_inizio,
          periodoA: conguagliUnita[0]?.periodo_a ?? esercizio.data_fine,
        },
        quoteMillesimali,
        conguaglio: {
          quotaConsuntivoCent,
          rateVersateCent,
          saldoConguaglioCent,
          modalitaRegolazione: conguagliUnita[0]?.modalita_regolazione ?? 'DA_REGOLARE',
        },
        ripartiSpese,
        bollettiniERate,
        notaAmministratore: notaAmministratore ?? null,
        dataGenerazione: new Date(),
      };

      return filtraEstrattoContoPerUnita(risultato);
    },

    /**
     * Genera e archivia il PDF Generale del Rendiconto nella cartella "Rendiconti e Estratti Conto"
     * con visibilità condominiale (`unita_id = null`).
     */
    async pubblicaRendicontoGeneralePdfInDocumenti(params: {
      condominioId: string;
      esercizioId: string;
    }): Promise<{ ok: boolean; documentoId?: string; nomeFile?: string; errore?: string }> {
      try {
        const dati = await this.caricaDatiRendicontoGeneralePdf(params.condominioId, params.esercizioId);
        const bytes = generaPdfBinarioRendicontoGenerale(dati);
        const nomeFile = nomeFileRendicontoGenerale({
          condominioNome: dati.condominio.nome,
          anno: dati.esercizio.anno,
        });

        const { data: cartelle } = await db
          .from('cartelle_documenti')
          .select('id, nome_cartella')
          .eq('condominio_id', params.condominioId);
        const esistente = (cartelle ?? []).find(
          (c) => c.nome_cartella.trim().toLowerCase() === 'rendiconti e estratti conto',
        );
        let cartellaId = esistente?.id;
        if (!cartellaId) {
          const nuova = unwrap(
            await db
              .from('cartelle_documenti')
              .insert({
                condominio_id: params.condominioId,
                nome_cartella: 'Rendiconti e Estratti Conto',
              })
              .select('id')
              .single(),
          );
          cartellaId = nuova.id;
        }

        const storagePath = `${params.condominioId}/${cartellaId}/${Date.now()}_${nomeFile}`;
        const payloadUpload =
          typeof Blob !== 'undefined' ? new Blob([bytes as BlobPart], { type: 'application/pdf' }) : bytes;
        const { error: uploadError } = await db.storage
          .from(BUCKET_DOCUMENTI_CONDOMINIO)
          .upload(storagePath, payloadUpload as any, {
            contentType: 'application/pdf',
            upsert: false,
          });
        if (uploadError) {
          return { ok: false, errore: uploadError.message };
        }

        const documentoId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now()}-0000-4000-8000-${Math.random().toString(16).slice(2, 14).padEnd(12, '0')}`;

        const { error: insertError } = await db.from('documenti_metadata').insert({
          id: documentoId,
          cartella_id: cartellaId,
          unita_id: null,
          url_storage: storagePath,
          nome_file: nomeFile,
          tipo_mime: 'application/pdf',
        });
        if (insertError) {
          return { ok: false, errore: insertError.message };
        }

        return { ok: true, documentoId, nomeFile };
      } catch (err) {
        return {
          ok: false,
          errore: err instanceof Error ? err.message : 'Errore nella pubblicazione del rendiconto PDF.',
        };
      }
    },

    /**
     * Genera e invia in modo STRETTAMENTE RISERVATO il PDF individuale dell'estratto conto
     * esclusivamente al titolare dell'unità indicata (`documenti_metadata.unita_id = unitaId`, mai null),
     * garantendo tramite RLS `can_read_documento` e controllo server-side che nessun altro condòmino
     * possa visualizzarlo né riceverlo.
     */
    async inviaEstrattoContoPdfSoloAlCondomino(params: {
      condominioId: string;
      esercizioId: string;
      unitaId: string;
      notaAmministratore?: string | null;
      inviaAncheEmail?: boolean;
      autoreId?: string | null;
    }): Promise<{
      ok: boolean;
      documentoId?: string;
      nomeFile?: string;
      destinatarioNome: string;
      destinatarioEmail: string | null;
      emailAccodata: boolean;
      emailAvviso?: string | null;
      errore?: string;
    }> {
      if (!params.unitaId) {
        return {
          ok: false,
          destinatarioNome: '',
          destinatarioEmail: null,
          emailAccodata: false,
          errore: 'Unità immobiliare obbligatoria per l’invio riservato al singolo condòmino.',
        };
      }

      try {
        const dati = await this.caricaDatiEstrattoContoCondominoPdf({
          condominioId: params.condominioId,
          esercizioId: params.esercizioId,
          unitaId: params.unitaId,
          notaAmministratore: params.notaAmministratore,
        });

        const bytes = generaPdfBinarioEstrattoContoCondomino(dati);
        const nomeFile = nomeFileEstrattoContoCondomino({
          condominioNome: dati.condominio.nome,
          anno: dati.esercizio.anno,
          interno: dati.unita.interno,
          nominativo: dati.titolare.nome,
        });

        const { data: cartelle } = await db
          .from('cartelle_documenti')
          .select('id, nome_cartella')
          .eq('condominio_id', params.condominioId);
        const esistente = (cartelle ?? []).find(
          (c) => c.nome_cartella.trim().toLowerCase() === 'rendiconti e estratti conto',
        );
        let cartellaId = esistente?.id;
        if (!cartellaId) {
          const nuova = unwrap(
            await db
              .from('cartelle_documenti')
              .insert({
                condominio_id: params.condominioId,
                nome_cartella: 'Rendiconti e Estratti Conto',
              })
              .select('id')
              .single(),
          );
          cartellaId = nuova.id;
        }

        const storagePath = `${params.condominioId}/${cartellaId}/privato_${params.unitaId}_${Date.now()}_${nomeFile}`;
        const payloadUpload =
          typeof Blob !== 'undefined' ? new Blob([bytes as BlobPart], { type: 'application/pdf' }) : bytes;
        const { error: uploadError } = await db.storage
          .from(BUCKET_DOCUMENTI_CONDOMINIO)
          .upload(storagePath, payloadUpload as any, {
            contentType: 'application/pdf',
            upsert: false,
          });
        if (uploadError) {
          return {
            ok: false,
            destinatarioNome: dati.titolare.nome,
            destinatarioEmail: dati.titolare.email ?? null,
            emailAccodata: false,
            errore: uploadError.message,
          };
        }

        const documentoId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now()}-0000-4000-8000-${Math.random().toString(16).slice(2, 14).padEnd(12, '0')}`;

        // RISERVATO: `unita_id` è obbligatoriamente valorizzato su quella singola unità
        const { error: insertError } = await db.from('documenti_metadata').insert({
          id: documentoId,
          cartella_id: cartellaId,
          unita_id: params.unitaId,
          url_storage: storagePath,
          nome_file: nomeFile,
          tipo_mime: 'application/pdf',
        });
        if (insertError) {
          return {
            ok: false,
            destinatarioNome: dati.titolare.nome,
            destinatarioEmail: dati.titolare.email ?? null,
            emailAccodata: false,
            errore: insertError.message,
          };
        }

        // Notifica in-app strettamente privata ai soli residenti/titolari dell'unità (se non già creata dal trigger)
        const oggi = new Date().toISOString().slice(0, 10);
        const [anagDest, ruoliDest] = await Promise.all([
          db
            .from('anagrafiche_unita')
            .select('utente_id')
            .eq('unita_id', params.unitaId)
            .or(`data_fine.is.null,data_fine.gte.${oggi}`),
          db.from('utente_entita_ruolo').select('utente_id').eq('unita_id', params.unitaId),
        ]);
        const destinatariIds = new Set<string>();
        for (const r of anagDest.data ?? []) if (r.utente_id) destinatariIds.add(r.utente_id);
        for (const r of ruoliDest.data ?? []) if (r.utente_id) destinatariIds.add(r.utente_id);
        if (params.autoreId) destinatariIds.delete(params.autoreId);

        for (const uid of destinatariIds) {
          const { data: giaPresente } = await db
            .from('notifiche')
            .select('id')
            .eq('utente_id', uid)
            .eq('riferimento_tabella', 'documenti_metadata')
            .eq('riferimento_id', documentoId)
            .limit(1);
          if (!giaPresente || giaPresente.length === 0) {
            await db.from('notifiche').insert({
              utente_id: uid,
              condominio_id: params.condominioId,
              titolo: `Estratto conto personale ${dati.esercizio.anno} disponibile`,
              corpo: `${nomeFile} — Documento riservato alla Sua unità (${dati.unita.etichetta}).`,
              tipo: 'DOCUMENTO',
              riferimento_tabella: 'documenti_metadata',
              riferimento_id: documentoId,
              letta: false,
            });
          }
        }

        // Email privata opzionale al solo destinatario dell'unità
        let emailAccodata = false;
        let emailAvviso: string | null = null;
        if (params.inviaAncheEmail && isEmailValida(dati.titolare.email)) {
          try {
            const res = await db.functions.invoke('accoda-email', {
              body: {
                condominio_id: params.condominioId,
                tipo_evento: 'ESTRATTO_CONTO_CONDOMINO',
                riferimento_id: documentoId,
                unita_id: params.unitaId,
                esercizio_id: params.esercizioId,
              },
            });
            if (res.error) {
              emailAvviso =
                'PDF consegnato nei Documenti riservati del condòmino, ma accodamento email non riuscito (verifica migrazione 29 e Edge Function accoda-email).';
            } else {
              emailAccodata = true;
            }
          } catch {
            emailAvviso =
              'PDF consegnato nei Documenti riservati del condòmino; invio email differito non disponibile.';
          }
        }

        return {
          ok: true,
          documentoId,
          nomeFile,
          destinatarioNome: dati.titolare.nome,
          destinatarioEmail: dati.titolare.email ?? null,
          emailAccodata,
          emailAvviso,
        };
      } catch (err) {
        return {
          ok: false,
          destinatarioNome: '',
          destinatarioEmail: null,
          emailAccodata: false,
          errore: err instanceof Error ? err.message : 'Errore durante l’invio riservato al condòmino.',
        };
      }
    },
  };
}

export type ContabilitaService = ReturnType<typeof createContabilitaService>;
