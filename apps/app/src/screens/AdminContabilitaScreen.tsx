import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  DatePicker,
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  Dropdown,
  EmptyState,
  FileUpload,
  FilterChips,
  Icon,
  Input,
  LoadingState,
  Modal,
  ModalActions,
  NonAutorizzato,
  PageHeader,
  RadioGroup,
  Pagination,
  ResponsiveDataView,
  useBreakpoint,
  SearchBar,
  Select,
  Tabs,
  Textarea,
  borderWidths,
  colors,
  radii,
  space,
  tabularNumbers,
  textStyle,
  touchTarget,
  useToast,
  type BadgeStatus,
  type BreadcrumbItem,
  type DataColumn,
  type FileUploadItem,
  type FilterOption,
  type PickedFile,
  type RadioOption,
  type SelectOption,
  type TabItem,
} from '@iocondo/ui';
import type {
  IBollettino,
  IBollettinoRiga,
  IConguaglioUnita,
  IEsercizioContabile,
  IPreventivo,
  IRataDettaglio,
  IRataTestata,
  IRipartoSpesa,
  IScadenziarioRecuperoCredito,
  ITabellaMillesimale,
  IVoceSpesaCatalogo,
} from '@iocondo/shared-types';
import {
  calcolaImprontaSha256,
  calcolaKpiContabiliEsercizio,
  calcolaScadenzePianoRate,
  euroToCents,
  formattaCentsItaliano,
  formattaDataItaliana,
  generaCsvTabella,
  generaHtmlEstrattoContoCondomino,
  generaHtmlRendicontoGenerale,
  generaPdfBinarioEstrattoContoCondomino,
  generaPdfBinarioRendicontoGenerale,
  isBollettinoScaduto,
  nomeFileEstrattoContoCondomino,
  nomeFileRendicontoGenerale,
  validaCompletezzaRendiconto,
  VOCI_SPESA_CATALOGO_DEFAULT,
  type AnalisiMorositaCondominioOutput,
  type AttoDerogaTipo,
  type CadenzaScadenzeInput,
  type CriterioChiPaga,
  type FondoConSaldoEMovimentiView,
  type FornitoreAdminView,
  type MetodoPagamentoIncasso,
  type OpzioneUnitaManutenzione,
  type RiepilogoMorositaSoggetto,
  type RigaRegistroContabileView,
  type StrutturaAdminData,
  type TagSpesa,
  type VoceScadenziarioRecuperoValutata,
} from '@iocondo/data';
import { useAccessoConsentito } from '@/components/layout/GuardiaVista';
import { useProfilo } from '@/context/ProfiloContext';
import { usePaginaPiena } from '@/components/layout/AppLayout';
import { scaricaDocumentoPdfBinario, stampaDocumentoPdfHtml } from '@/lib/stampaPdf';
import { services } from '@/services';

type TabKey = 'registro' | 'preventivi' | 'bollettini' | 'morosita' | 'rendiconto';

type ModaleAttiva =
  | null
  | 'apri-esercizio'
  | 'registra-spesa'
  | 'storna-movimento'
  | 'modifica-movimento'
  | 'nuovo-preventivo'
  | 'approva-preventivo'
  | 'emetti-rate'
  | 'registra-incasso'
  | 'dettaglio-bollettino'
  | 'dettaglio-generico'
  | 'invia-estratto-condomino';

interface VoceScadenziarioRecuperoRow {
  record: IScadenziarioRecuperoCredito;
  valutazione: VoceScadenziarioRecuperoValutata;
}

interface VocePreventivoForm {
  id: string;
  voceCodice: string;
  descrizione: string;
  tabellaMillesimaleId: string;
  importoEuro: string;
}

/** Riga selezionata in una tabella: il dettaglio si apre in una modale, senza pulsanti "Azione" in tabella. */
type DettaglioSelezionato =
  | { tipo: 'movimento'; riga: RigaRegistroContabileView }
  | { tipo: 'preventivo'; preventivo: IPreventivo }
  | { tipo: 'rata'; rata: IRataTestata }
  | { tipo: 'recupero'; voce: VoceScadenziarioRecuperoRow }
  | { tipo: 'debitore'; debitore: RiepilogoMorositaSoggetto }
  | { tipo: 'conguaglio'; conguaglio: IConguaglioUnita };

const OPZIONI_FILTRO_REGISTRO: readonly FilterOption[] = [
  { value: 'USCITE', label: 'Spese (-)' },
  { value: 'ENTRATE', label: 'Entrate (+)' },
  { value: 'STRAORDINARIA', label: 'Straordinarie' },
  { value: 'INCOMPLETI', label: 'Senza allegato' },
];

const OPZIONI_FILTRO_BOLLETTINI: readonly FilterOption[] = [
  { value: 'BOZZA', label: 'Bozza / Verificati' },
  { value: 'EMESSO', label: 'Emessi' },
  { value: 'PARZIALMENTE_PAGATO', label: 'Parz. pagati' },
  { value: 'PAGATO', label: 'Pagati' },
  { value: 'SCADUTO', label: 'Scaduti' },
  { value: 'RETTIFICATO', label: 'Rettificati / Annullati' },
];

const OPZIONI_TAG_SPESA_RADIO: readonly RadioOption[] = [
  {
    value: 'ORDINARIA',
    label: 'Spesa Ordinaria',
    helperText: 'Manutenzione corrente, utenze, servizi continuativi del condominio.',
  },
  {
    value: 'STRAORDINARIA',
    label: 'Spesa Straordinaria',
    helperText: 'Opere straordinarie, innovazioni o interventi di notevole entità.',
  },
];

const OPZIONI_CHI_PAGA_SELECT: readonly SelectOption[] = [
  { value: 'TUTTI', label: 'Tutti i condòmini per millesimi (Tabella generale)' },
  { value: 'TABELLA_SPECIFICA', label: 'Tabella millesimale specifica (es. Scale / Ascensore)' },
  { value: 'PALAZZO_SCALA', label: 'Solo condòmini di specifico Palazzo / Scala' },
  { value: 'PERSONALIZZATO', label: 'Deroga personalizzata / Addebito specifico' },
];

const OPZIONI_TIPO_ATTO_DEROGA: readonly SelectOption[] = [
  { value: 'DELIBERA_ASSEMBLEA', label: 'Delibera assembleare' },
  { value: 'DELIBERA_UNANIME', label: 'Delibera unanime' },
  { value: 'REGOLAMENTO_CONTRATTUALE', label: 'Regolamento contrattuale' },
];

const OPZIONI_CADENZA_RATE: readonly SelectOption[] = [
  { value: 'AUTO', label: 'Automatica sull’anno' },
  { value: '1', label: 'Mensile (ogni mese)' },
  { value: '2', label: 'Bimestrale (ogni 2 mesi)' },
  { value: '3', label: 'Trimestrale (ogni 3 mesi)' },
  { value: '4', label: 'Quadrimestrale (ogni 4 mesi)' },
  { value: '6', label: 'Semestrale (ogni 6 mesi)' },
];

const OPZIONI_ORDINE_IMPUTAZIONE: readonly SelectOption[] = [
  { value: 'FIFO', label: 'Automatico dal debito più vecchio' },
  { value: 'LIFO', label: 'Dal debito più recente' },
];

const OPZIONI_METODO_INCASSO: readonly SelectOption[] = [
  { value: 'BONIFICO', label: 'Bonifico bancario su c/c condominiale' },
  { value: 'SDD', label: 'Addebito diretto bancario (SEPA)' },
  { value: 'CARTA', label: 'Carta di pagamento elettronico' },
  { value: 'PAY_BY_BANK', label: 'Bonifico istantaneo da banca' },
];

function oggiIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function scaricaCsvBrowser(nomeFile: string, contenutoCsv: string): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof Blob === 'undefined') {
    return false;
  }
  const blob = new Blob([contenutoCsv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeFile;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}

async function leggiBytesFile(picked: PickedFile): Promise<Uint8Array | null> {
  try {
    if (picked.file && typeof (picked.file as File).arrayBuffer === 'function') {
      const buf = await (picked.file as File).arrayBuffer();
      return new Uint8Array(buf);
    }
    if (picked.uri) {
      const res = await fetch(picked.uri);
      const buf = await res.arrayBuffer();
      return new Uint8Array(buf);
    }
  } catch {
    return null;
  }
  return null;
}

function badgeStatoEsercizio(es: IEsercizioContabile | null): { status: BadgeStatus; label: string } {
  if (!es) return { status: 'neutral', label: 'Non aperto' };
  const mod = (es.stato_modello ?? es.stato ?? 'APERTO').toUpperCase();
  if (mod === 'RENDICONTO_APPROVATO') return { status: 'completato', label: 'Approvato' };
  if (mod === 'CHIUSO') return { status: 'chiuso', label: 'Chiuso' };
  return { status: 'aperto', label: 'Aperto' };
}

function badgeStatoBollettino(
  stato: string,
  dataScadenza?: string | null,
  oggi: string = oggiIso(),
): { status: BadgeStatus; label: string } {
  if (isBollettinoScaduto({ stato, data_scadenza: dataScadenza }, oggi)) {
    return { status: 'scaduto', label: stato === 'PARZIALMENTE_PAGATO' ? 'Scaduto (parz.)' : 'Scaduto' };
  }
  switch (stato) {
    case 'PAGATO':
      return { status: 'pagato', label: 'Pagato' };
    case 'PARZIALMENTE_PAGATO':
      return { status: 'in-corso', label: 'Parz. pagato' };
    case 'EMESSO':
      return { status: 'da-pagare', label: 'Emesso' };
    case 'VERIFICATO':
      return { status: 'info', label: 'Verificato' };
    case 'RETTIFICATO':
      return { status: 'warning', label: 'Rettificato' };
    case 'ANNULLATO':
      return { status: 'annullata', label: 'Annullato' };
    default:
      return { status: 'neutral', label: 'Bozza' };
  }
}

function badgeStatoPreventivo(stato: string): { status: BadgeStatus; label: string } {
  switch (stato) {
    case 'APPROVATO':
      return { status: 'completato', label: 'Approvato' };
    case 'SUPERATO':
      return { status: 'chiuso', label: 'Superato' };
    default:
      return { status: 'in-attesa', label: 'Bozza' };
  }
}

function badgeStatoRecupero(stato: string): { status: BadgeStatus; label: string } {
  switch (stato) {
    case 'AVVIATO':
      return { status: 'in-lavorazione', label: 'Azione avviata' };
    case 'DISPENSATO':
      return { status: 'info', label: 'Dispensa assembleare' };
    case 'CHIUSO':
      return { status: 'completato', label: 'Chiuso' };
    default:
      return { status: 'warning', label: 'Da avviare' };
  }
}


// Il campo data lavora con oggetti Date (gg/mm/aaaa a video); lo stato resta in formato ISO.
const daIso = (testo: string): Date | null => {
  const t = (testo || '').trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const it = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  if (it) return new Date(Number(it[3]), Number(it[2]) - 1, Number(it[1]));
  return null;
};
const aIso = (data: Date | null): string =>
  data
    ? `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
    : '';

export function AdminContabilitaScreen() {
  const consentito = useAccessoConsentito();
  const { profilo, condominio, ruoli } = useProfilo();

  if (!consentito || !profilo || !condominio) return null;

  if (!ruoli.has('ADMIN')) {
    return (
      <View style={styles.pagina}>
        <PageHeader
          title="Contabilità e Bilanci"
          subtitle="Gestione registro cronologico, preventivi, bollettini, recupero morosità e rendiconto."
        />
        <NonAutorizzato />
      </View>
    );
  }

  return <AdminContabilitaContenuto />;
}

function AdminContabilitaContenuto() {
  const router = useRouter();
  const { profilo, condominio } = useProfilo();
  const toast = useToast();
  const params = useLocalSearchParams<{ tab?: string; dettaglioId?: string; id?: string }>();
  const targetId = params.dettaglioId || params.id;
  const targetTab = params.tab;

  // Stato caricamento e selezione esercizio
  const [caricamento, setCaricamento] = useState(true);
  const [erroreCaricamento, setErroreCaricamento] = useState<string | null>(null);
  const [esercizi, setEsercizi] = useState<IEsercizioContabile[]>([]);
  const [esercizioSelezionatoId, setEsercizioSelezionatoId] = useState<string>('');
  const [schedaAttiva, setSchedaAttiva] = useState<TabKey>('registro');
  // Vista a pagina intera del registro (pulsante "Espandi"): elenco sintetico con le azioni di riga.
  const [registroEspanso, setRegistroEspanso] = useState(false);
  // Registro espanso: menu laterale nascosto e pagina a tutta larghezza.
  usePaginaPiena(registroEspanso);

  // Dati contabili caricati dal dominio @iocondo/data
  const [vociCatalogo, setVociCatalogo] = useState<IVoceSpesaCatalogo[]>([]);
  const [tabelleMillesimali, setTabelleMillesimali] = useState<ITabellaMillesimale[]>([]);
  const [unitaCondominio, setUnitaCondominio] = useState<OpzioneUnitaManutenzione[]>([]);
  const [strutturaData, setStrutturaData] = useState<StrutturaAdminData | null>(null);
  const [fornitori, setFornitori] = useState<FornitoreAdminView[]>([]);
  const [registro, setRegistro] = useState<RigaRegistroContabileView[]>([]);
  const [preventivi, setPreventivi] = useState<IPreventivo[]>([]);
  const [rateTestate, setRateTestate] = useState<IRataTestata[]>([]);
  const [rateDettagli, setRateDettagli] = useState<IRataDettaglio[]>([]);
  const [bollettini, setBollettini] = useState<IBollettino[]>([]);
  const [analisiMorosita, setAnalisiMorosita] = useState<AnalisiMorositaCondominioOutput | null>(
    null,
  );
  const [scadenziarioRecupero, setScadenziarioRecupero] = useState<VoceScadenziarioRecuperoRow[]>(
    [],
  );
  const [fondi, setFondi] = useState<FondoConSaldoEMovimentiView[]>([]);
  const [conguagli, setConguagli] = useState<IConguaglioUnita[]>([]);

  // Filtri scheda Registro & Spese
  const [ricercaRegistro, setRicercaRegistro] = useState('');
  const [filtroChipRegistro, setFiltroChipRegistro] = useState<readonly string[]>([]);
  const [filtroDataDa, setFiltroDataDa] = useState('');
  const [filtroDataA, setFiltroDataA] = useState('');

  // Filtri scheda Bollettini
  const [ricercaBollettini, setRicercaBollettini] = useState('');
  const [filtroStatoBollettini, setFiltroStatoBollettini] = useState<readonly string[]>([]);

  // Modale attiva (una sola modale aperta alla volta come da Sez. 13 Design System)
  const [modaleAttiva, setModaleAttiva] = useState<ModaleAttiva>(null);
  const [confermaEmettiTuttiAperto, setConfermaEmettiTuttiAperto] = useState(false);
  const [operazioneInCorso, setOperazioneInCorso] = useState(false);
  const [ricalcoloInCorso, setRicalcoloInCorso] = useState(false);
  const [dettaglio, setDettaglio] = useState<DettaglioSelezionato | null>(null);
  const [dettaglioRiparti, setDettaglioRiparti] = useState<IRipartoSpesa[]>([]);
  const [dettaglioRipartiLoading, setDettaglioRipartiLoading] = useState(false);

  // Stato Form Modale 0: "Apri nuovo esercizio"
  const [apriEsAnno, setApriEsAnno] = useState<string>(String(new Date().getFullYear()));
  const [apriEsDataInizio, setApriEsDataInizio] = useState<string>(
    `${new Date().getFullYear()}-01-01`,
  );
  const [apriEsDataFine, setApriEsDataFine] = useState<string>(
    `${new Date().getFullYear()}-12-31`,
  );
  const [apriEsSaldoContoEuro, setApriEsSaldoContoEuro] = useState<string>('0,00');
  const [apriEsSaldoCassaEuro, setApriEsSaldoCassaEuro] = useState<string>('0,00');
  const [apriEsErrore, setApriEsErrore] = useState<string | null>(null);

  // Stato Form Modale 1: "Registra spesa"
  const [spesaVoceCodice, setSpesaVoceCodice] = useState<string>(
    VOCI_SPESA_CATALOGO_DEFAULT[0]?.codice ?? 'PULIZIA_SCALE',
  );
  const [spesaDescrizione, setSpesaDescrizione] = useState('');
  const [spesaImportoEuro, setSpesaImportoEuro] = useState('');
  const [spesaDataPagamento, setSpesaDataPagamento] = useState(oggiIso());
  const [spesaTag, setSpesaTag] = useState<TagSpesa>('ORDINARIA');
  const [spesaChiPaga, setSpesaChiPaga] = useState<CriterioChiPaga>('TUTTI');
  const [spesaTabellaId, setSpesaTabellaId] = useState<string>('');
  const [spesaPalazzoId, setSpesaPalazzoId] = useState<string>('');
  const [spesaScalaId, setSpesaScalaId] = useState<string>('');
  const [spesaUnitaCustomIds, setSpesaUnitaCustomIds] = useState<string[]>([]);
  const [spesaDerogaTipo, setSpesaDerogaTipo] = useState<AttoDerogaTipo>('DELIBERA_ASSEMBLEA');
  const [spesaDerogaData, setSpesaDerogaData] = useState<string>(oggiIso());
  const [spesaDerogaNumero, setSpesaDerogaNumero] = useState<string>('');
  const [spesaDerogaMotivazione, setSpesaDerogaMotivazione] = useState<string>('');
  const [spesaAllegatoFiles, setSpesaAllegatoFiles] = useState<FileUploadItem[]>([]);
  const [spesaAllegatoPicked, setSpesaAllegatoPicked] = useState<PickedFile | null>(null);
  const [spesaFornitoreId, setSpesaFornitoreId] = useState<string>('');
  const [spesaNumeroFattura, setSpesaNumeroFattura] = useState('');
  const [spesaDeliberaRif, setSpesaDeliberaRif] = useState('');
  const [spesaErroreForm, setSpesaErroreForm] = useState<string | null>(null);

  // Stato Form Modale "Storna movimento"
  const [movimentoDaStornare, setMovimentoDaStornare] = useState<RigaRegistroContabileView | null>(
    null,
  );
  const [motivoStornoInput, setMotivoStornoInput] = useState('');
  const [erroreStornoInput, setErroreStornoInput] = useState<string | undefined>(undefined);

  // Stato Form Modale 2: "Nuovo preventivo" (voci dinamiche per B-10)
  const [prevVoci, setPrevVoci] = useState<VocePreventivoForm[]>([
    {
      id: 'v-1',
      voceCodice: 'MANUT_ORDINARIA',
      descrizione: 'Manutenzione ordinaria e compenso gestione',
      tabellaMillesimaleId: '',
      importoEuro: '',
    },
    {
      id: 'v-2',
      voceCodice: 'PULIZIA_SCALE',
      descrizione: 'Servizio pulizia periodica scale e atrio',
      tabellaMillesimaleId: '',
      importoEuro: '',
    },
    {
      id: 'v-3',
      voceCodice: 'LUCE_COMUNE',
      descrizione: 'Fornitura elettrica e servizi comuni',
      tabellaMillesimaleId: '',
      importoEuro: '',
    },
  ]);
  const [prevNoteInput, setPrevNoteInput] = useState('');
  const [prevErroreForm, setPrevErroreForm] = useState<string | null>(null);

  // Stato Form Modale "Approva preventivo"
  const [preventivoDaApprovare, setPreventivoDaApprovare] = useState<IPreventivo | null>(null);
  const [dataAssembleaPrevInput, setDataAssembleaPrevInput] = useState(oggiIso());
  const [deliberaPrevInput, setDeliberaPrevInput] = useState('');
  const [erroreApprovaPrev, setErroreApprovaPrev] = useState<string | null>(null);

  // Stato Form Modale "Emetti rate"
  const [ratePreventivoId, setRatePreventivoId] = useState<string>('');
  const [rateTabellaId, setRateTabellaId] = useState<string>('');
  const [rateNumeroScadenze, setRateNumeroScadenze] = useState<string>('4');
  const [rateCadenzaMesi, setRateCadenzaMesi] = useState<CadenzaScadenzeInput>('AUTO');
  const [ratePrimaScadenza, setRatePrimaScadenza] = useState<string>(oggiIso());
  const [ratePubblicaSubito, setRatePubblicaSubito] = useState<boolean>(true);
  const [rateOverrideBozza, setRateOverrideBozza] = useState<boolean>(false);
  const [rateMotivoOverride, setRateMotivoOverride] = useState<string>('');
  const [rateDeliberaOverride, setRateDeliberaOverride] = useState<string>('');
  const [rateErroreForm, setRateErroreForm] = useState<string | null>(null);

  // Stato Form Modale 3: "Registra incasso"
  const [incassoUnitaId, setIncassoUnitaId] = useState<string>('');
  const [incassoPagatoreNome, setIncassoPagatoreNome] = useState<string>('');
  const [incassoImportoEuro, setIncassoImportoEuro] = useState<string>('');
  const [incassoDataValuta, setIncassoDataValuta] = useState<string>(oggiIso());
  const [incassoMetodo, setIncassoMetodo] = useState<MetodoPagamentoIncasso>('BONIFICO');
  const [incassoCro, setIncassoCro] = useState<string>('');
  const [incassoCausale, setIncassoCausale] = useState<string>('');
  const [incassoOrdine, setIncassoOrdine] = useState<'FIFO' | 'LIFO'>('FIFO');
  const [incassoDaTerzo, setIncassoDaTerzo] = useState<boolean>(false);
  const [incassoErroreForm, setIncassoErroreForm] = useState<string | null>(null);

  // Stato Form Modale 4: "Dettaglio bollettino/rettifica"
  const [bollettinoSelezionato, setBollettinoSelezionato] = useState<IBollettino | null>(null);
  const [righeBollettinoSelezionato, setRigheBollettinoSelezionato] = useState<IBollettinoRiga[]>(
    [],
  );
  const [rettificaNuovoTotaleEuro, setRettificaNuovoTotaleEuro] = useState<string>('');
  const [rettificaMotivo, setRettificaMotivo] = useState<string>('');
  const [rettificaErrore, setRettificaErrore] = useState<string | null>(null);

  // Stato Nota sintetica esplicativa e PDF contabilità in scheda Rendiconto
  const [notaSinteticaInput, setNotaSinteticaInput] = useState<string>('');
  const [pdfUnitaSelezionataId, setPdfUnitaSelezionataId] = useState<string>('');
  const [pdfOperazioneInCorso, setPdfOperazioneInCorso] = useState<boolean>(false);
  const [confermaPubblicaRendicontoAperto, setConfermaPubblicaRendicontoAperto] = useState<boolean>(false);
  const [estrattoNotaPersonale, setEstrattoNotaPersonale] = useState<string>('');
  const [estrattoInviaEmail, setEstrattoInviaEmail] = useState<boolean>(true);
  const [estrattoDestinatarioPreview, setEstrattoDestinatarioPreview] = useState<{
    nome: string;
    email: string | null;
    unitaEtichetta: string;
  } | null>(null);

  const esercizioSelezionatoRef = useRef<string>('');
  useEffect(() => {
    esercizioSelezionatoRef.current = esercizioSelezionatoId;
  }, [esercizioSelezionatoId]);

  const esercizioAttivo = useMemo(
    () => esercizi.find((e) => e.id === esercizioSelezionatoId) ?? esercizi[0] ?? null,
    [esercizi, esercizioSelezionatoId],
  );

  // Reset completo degli stati al cambio condominio per evitare residui (B-06)
  useEffect(() => {
    esercizioSelezionatoRef.current = '';
    setEsercizioSelezionatoId('');
    setEsercizi([]);
    setVociCatalogo([]);
    setTabelleMillesimali([]);
    setUnitaCondominio([]);
    setStrutturaData(null);
    setFornitori([]);
    setRegistro([]);
    setPreventivi([]);
    setRateTestate([]);
    setRateDettagli([]);
    setBollettini([]);
    setAnalisiMorosita(null);
    setScadenziarioRecupero([]);
    setFondi([]);
    setConguagli([]);
    setSpesaTabellaId('');
    setSpesaPalazzoId('');
    setSpesaScalaId('');
    setSpesaUnitaCustomIds([]);
    setSpesaAllegatoFiles([]);
    setSpesaAllegatoPicked(null);
    setRatePreventivoId('');
    setRateTabellaId('');
    setIncassoUnitaId('');
    setIncassoPagatoreNome('');
    setNotaSinteticaInput('');
    setPdfUnitaSelezionataId('');
    setPdfOperazioneInCorso(false);
    setConfermaPubblicaRendicontoAperto(false);
    setEstrattoNotaPersonale('');
    setEstrattoInviaEmail(true);
    setEstrattoDestinatarioPreview(null);
    setDettaglio(null);
    setDettaglioRiparti([]);
    setBollettinoSelezionato(null);
    setRigheBollettinoSelezionato([]);
    setMovimentoDaStornare(null);
    setPreventivoDaApprovare(null);
    setModaleAttiva(null);
    setConfermaEmettiTuttiAperto(false);
    setRicercaRegistro('');
    setFiltroChipRegistro([]);
    setFiltroDataDa('');
    setFiltroDataA('');
    setRicercaBollettini('');
    setFiltroStatoBollettini([]);
  }, [condominio?.id]);

  const mappaUnitaLabel = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of unitaCondominio) {
      map.set(u.id, u.label);
    }
    return map;
  }, [unitaCondominio]);

  const mappaResidentePerUnita = useMemo(() => {
    const map = new Map<string, { nome: string; utenteId: string | null }>();
    for (const u of strutturaData?.tutteUnita ?? []) {
      if (u.residenteAttivo?.nomeCognome) {
        map.set(u.id, {
          nome: u.residenteAttivo.nomeCognome,
          utenteId: u.residenteAttivo.utenteId ?? null,
        });
      }
    }
    return map;
  }, [strutturaData]);

  const mappaUnitaPerBollettino = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of rateDettagli) {
      if (d.bollettino_id) {
        map.set(d.bollettino_id, d.unita_id);
      }
    }
    return map;
  }, [rateDettagli]);

  const risolviDestinatarioBollettino = useCallback(
    (b: IBollettino): string => {
      const grezzo = (b.intestazione_destinatario ?? '').trim();
      const sembraFallbackTecnico =
        !grezzo || /^Condomino\s+[0-9a-f-]{6,}$/i.test(grezzo) || /^[0-9a-f-]{8,}$/i.test(grezzo);
      if (!sembraFallbackTecnico) return grezzo;

      const unitaId = mappaUnitaPerBollettino.get(b.id);
      const daStruttura = unitaId ? mappaResidentePerUnita.get(unitaId)?.nome : undefined;
      if (daStruttura) return daStruttura;

      const daMorosita = (analisiMorosita?.posizioniDettaglio ?? []).find(
        (p) =>
          (b.destinatario_utente_id && p.utenteId === b.destinatario_utente_id) ||
          (unitaId && p.unitaId === unitaId),
      )?.nomeSoggetto;
      if (daMorosita) return daMorosita;

      const unitaLabel = unitaId ? mappaUnitaLabel.get(unitaId) : undefined;
      return unitaLabel ? `Condomino ${unitaLabel}` : grezzo || 'Condomino';
    },
    [
      analisiMorosita?.posizioniDettaglio,
      mappaResidentePerUnita,
      mappaUnitaLabel,
      mappaUnitaPerBollettino,
    ],
  );

  // Caricamento completo dei dati contabili
  const caricaDati = useCallback(
    async (targetEsercizioId?: string, opzioni?: { silenzioso?: boolean }) => {
      if (!condominio?.id) {
        setCaricamento(false);
        return;
      }
      if (!opzioni?.silenzioso) setCaricamento(true);
      setErroreCaricamento(null);

      try {
        const [
          listaEsercizi,
          catalogo,
          tabelle,
          unitaList,
          fornitoriList,
          fondiList,
          strutturaRes,
        ] = await Promise.all([
          services.rate.listEsercizi(condominio.id),
          services.contabilita.listVociCatalogo(condominio.id, true),
          services.rate.listTabelleMillesimali(condominio.id),
          services.manutenzione.listUnita(condominio.id),
          services.manutenzione.listFornitori(),
          services.contabilita.listFondi(condominio.id),
          services.struttura.caricaStrutturaCompleta(condominio.id).catch(() => null),
        ]);

        setEsercizi(listaEsercizi);
        setVociCatalogo(catalogo);
        setTabelleMillesimali(tabelle);
        setUnitaCondominio(unitaList);
        setFornitori(fornitoriList);
        setFondi(fondiList);
        setStrutturaData(strutturaRes);

        const primaTabellaId = tabelle[0]?.id ?? '';
        if (primaTabellaId) {
          setSpesaTabellaId((prev) =>
            prev && tabelle.some((t) => t.id === prev) ? prev : primaTabellaId,
          );
          setRateTabellaId((prev) =>
            prev && tabelle.some((t) => t.id === prev) ? prev : primaTabellaId,
          );
        } else {
          setSpesaTabellaId('');
          setRateTabellaId('');
        }

        const primaUnitaId = unitaList[0]?.id ?? '';
        setIncassoUnitaId((prev) =>
          prev && unitaList.some((u) => u.id === prev) ? prev : primaUnitaId,
        );
        setPdfUnitaSelezionataId((prev) =>
          prev && unitaList.some((u) => u.id === prev) ? prev : primaUnitaId,
        );

        const palazziStruttura = strutturaRes?.palazzi ?? [];
        const primoPalazzo = palazziStruttura[0];
        if (primoPalazzo) {
          setSpesaPalazzoId((prev) =>
            prev && palazziStruttura.some((p) => p.id === prev) ? prev : primoPalazzo.id,
          );
          const primaScala = primoPalazzo.scale?.[0];
          setSpesaScalaId((prev) =>
            prev && primoPalazzo.scale.some((s) => s.id === prev) ? prev : (primaScala?.id ?? ''),
          );
        }

        const idCercato = targetEsercizioId || esercizioSelezionatoRef.current;
        const esCorrente =
          listaEsercizi.find((e) => e.id === idCercato) ??
          listaEsercizi.find((e) => e.stato_modello === 'APERTO' || e.stato !== 'CHIUSO') ??
          listaEsercizi[0] ??
          null;

        if (!esCorrente) {
          esercizioSelezionatoRef.current = '';
          setEsercizioSelezionatoId('');
          setRegistro([]);
          setPreventivi([]);
          setRateTestate([]);
          setRateDettagli([]);
          setBollettini([]);
          setAnalisiMorosita(null);
          setScadenziarioRecupero([]);
          setConguagli([]);
          setCaricamento(false);
          return;
        }

        if (esCorrente.id !== esercizioSelezionatoRef.current) {
          esercizioSelezionatoRef.current = esCorrente.id;
          setEsercizioSelezionatoId(esCorrente.id);
        }
        setNotaSinteticaInput(esCorrente.nota_sintetica_esplicativa ?? '');

        const [
          righeReg,
          prevList,
          testateList,
          bollList,
          morositaRes,
          scadenziarioList,
          conguagliList,
        ] = await Promise.all([
          services.contabilita.listRegistroContabile(condominio.id, {
            esercizioId: esCorrente.id,
          }),
          services.contabilita.listPreventivi(condominio.id, {
            esercizioId: esCorrente.id,
          }),
          services.rate.listTestate(esCorrente.id),
          services.contabilita.listBollettini(condominio.id, {
            esercizioId: esCorrente.id,
          }),
          services.contabilita.analizzaMorositaCondominio({
            condominioId: condominio.id,
            esercizioId: esCorrente.id,
          }),
          services.contabilita.listScadenziarioRecuperoCrediti(condominio.id, {
            esercizioId: esCorrente.id,
          }),
          services.contabilita.listConguagliEsercizio(condominio.id, esCorrente.id),
        ]);

        const dettagliArrays = await Promise.all(
          testateList.map((t) => services.rate.listDettaglio(t.id)),
        );
        const tuttiDettagli = dettagliArrays.flat();

        setRegistro(righeReg);
        setPreventivi(prevList);
        setRateTestate(testateList);
        setRateDettagli(tuttiDettagli);
        setBollettini(bollList);
        setAnalisiMorosita(morositaRes);
        setScadenziarioRecupero(scadenziarioList);
        setConguagli(conguagliList);

        setRatePreventivoId((prev) =>
          prev && prevList.some((p) => p.id === prev) ? prev : (prevList[0]?.id ?? ''),
        );
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Impossibile caricare i dati contabili del condominio.';
        setErroreCaricamento(msg);
        toast.show({
          tone: 'error',
          message: 'Errore nel caricamento dei dati contabili.',
        });
      } finally {
        setCaricamento(false);
      }
    },
    [condominio?.id, toast],
  );

  useEffect(() => {
    void caricaDati();
  }, [caricaDati]);

  // Seleziona la scheda richiesta se presente nei query params
  useEffect(() => {
    if (targetTab && ['registro', 'preventivi', 'bollettini', 'morosita', 'rendiconto'].includes(targetTab)) {
      setSchedaAttiva(targetTab as TabKey);
    }
  }, [targetTab]);

  // Breadcrumb istituzionali richiesti: Home / Amministrazione / Contabilità
  const breadcrumbs: readonly BreadcrumbItem[] = useMemo(
    () => [
      { label: 'Home', onPress: () => router.push('/admin/dashboard') },
      { label: 'Amministrazione', onPress: () => router.push('/admin/dashboard') },
      { label: 'Contabilità' },
    ],
    [router],
  );

  // Calcolo KPI tramite funzione pura di dominio (B-03 / B-04)
  const kpiContabili = useMemo(
    () =>
      calcolaKpiContabiliEsercizio({
        saldoInizialeContoCent: esercizioAttivo?.saldo_iniziale_conto_centesimi ?? 0,
        saldoInizialeCassaCent: esercizioAttivo?.saldo_iniziale_cassa_centesimi ?? 0,
        movimenti: registro.map((r) => r.movimento),
        rateDettagli,
        bollettini,
        morositaScadutaCent: analisiMorosita?.totaleMorositaEsigibileCent ?? 0,
        numeroMorosi: (analisiMorosita?.perSoggetto ?? []).filter((s) => s.totaleEsigibileCent > 0)
          .length,
        alertCritici180gg: scadenziarioRecupero.filter(
          (s) => s.valutazione.isTermineScaduto || s.valutazione.alertScattati.length > 0,
        ).length,
        fondi,
        oggiIso: oggiIso(),
      }),
    [analisiMorosita, bollettini, esercizioAttivo, fondi, rateDettagli, registro, scadenziarioRecupero],
  );

  // Filtro righe del Registro Contabile (supporta selezione multipla di FilterChips)
  const righeRegistroFiltrate = useMemo(() => {
    const chips = new Set(filtroChipRegistro);
    const query = ricercaRegistro.trim().toLowerCase();

    return registro.filter((item) => {
      const m = item.movimento;
      if (filtroDataDa && m.data < filtroDataDa) return false;
      if (filtroDataA && m.data > filtroDataA) return false;

      if (chips.size > 0) {
        const haUscite = chips.has('USCITE');
        const haEntrate = chips.has('ENTRATE');
        if (haUscite && !haEntrate && m.segno !== '-') return false;
        if (haEntrate && !haUscite && m.segno !== '+') return false;
        if (chips.has('STRAORDINARIA') && m.tag_spesa !== 'STRAORDINARIA') return false;
        if (chips.has('INCOMPLETI') && item.giustificativo.statoCompletezza !== 'INCOMPLETA') {
          return false;
        }
      }

      if (query) {
        const testo = [
          m.descrizione ?? '',
          m.segno === '+' ? 'entrata' : 'spesa uscita',
          m.numero_fattura ?? '',
          m.delibera_riferimento ?? '',
          String(m.numero_progressivo ?? ''),
        ]
          .join(' ')
          .toLowerCase();
        if (!testo.includes(query)) return false;
      }
      return true;
    });
  }, [filtroChipRegistro, filtroDataA, filtroDataDa, registro, ricercaRegistro]);

  // Filtro Bollettini per stato e ricerca testuale (con nomi risolti B-07/B-12)
  const bollettiniFiltrati = useMemo(() => {
    const q = ricercaBollettini.trim().toLowerCase();
    const oggi = oggiIso();
    const statiAttivi = new Set(filtroStatoBollettini);

    return bollettini.filter((b) => {
      if (statiAttivi.size > 0) {
        const scaduto = isBollettinoScaduto(b, oggi);
        const corrisponde =
          (statiAttivi.has('BOZZA') && (b.stato === 'BOZZA' || b.stato === 'VERIFICATO')) ||
          (statiAttivi.has('EMESSO') && b.stato === 'EMESSO' && !scaduto) ||
          (statiAttivi.has('PARZIALMENTE_PAGATO') &&
            b.stato === 'PARZIALMENTE_PAGATO' &&
            !scaduto) ||
          (statiAttivi.has('PAGATO') && b.stato === 'PAGATO') ||
          (statiAttivi.has('SCADUTO') && scaduto) ||
          (statiAttivi.has('RETTIFICATO') &&
            (b.stato === 'RETTIFICATO' || b.stato === 'ANNULLATO'));
        if (!corrisponde) return false;
      }

      if (!q) return true;
      const nomeRisolto = risolviDestinatarioBollettino(b);
      return [
        nomeRisolto,
        b.intestazione_destinatario,
        b.causale_versamento ?? '',
        b.stato,
        String(b.numero_progressivo),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [bollettini, filtroStatoBollettini, ricercaBollettini, risolviDestinatarioBollettino]);

  const bollettiniInBozzaOVerificati = useMemo(
    () => bollettini.filter((b) => b.stato === 'BOZZA' || b.stato === 'VERIFICATO'),
    [bollettini],
  );

  // Anteprima live delle scadenze del piano rate (B-17)
  const scadenzeRatePreview = useMemo(() => {
    const numRate = Math.max(1, Math.min(12, parseInt(rateNumeroScadenze, 10) || 4));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ratePrimaScadenza)) return null;
    try {
      const cadenzaNum =
        rateCadenzaMesi === 'AUTO' ? 'AUTO' : (Number(rateCadenzaMesi) as CadenzaScadenzeInput);
      return calcolaScadenzePianoRate({
        primaScadenzaIso: ratePrimaScadenza,
        numeroRate: numRate,
        cadenzaMesi: cadenzaNum,
        annoEsercizio: esercizioAttivo?.anno,
      });
    } catch {
      return null;
    }
  }, [esercizioAttivo?.anno, rateCadenzaMesi, rateNumeroScadenze, ratePrimaScadenza]);

  // Valutazione completezza dei 3 documenti del Rendiconto (Sez. 8: RC-K1..K5)
  const statoDocumentiRendiconto = useMemo(() => {
    const riepilogoJson = (esercizioAttivo?.riepilogo_finanziario_json ?? null) as {
      quadra?: boolean;
      differenzaContoCent?: number;
      differenzaCassaCent?: number;
    } | null;

    const tuttiGiustificativiCompleti =
      registro.length > 0 &&
      registro
        .filter((r) => r.movimento.segno === '-' && !r.movimento.storno_di_id)
        .every((r) => r.giustificativo.spesaCompleta);

    const registroCompleto =
      esercizioAttivo?.registro_contabilita_completo ?? tuttiGiustificativiCompleti;

    const completezza = validaCompletezzaRendiconto({
      registroContabilitaCompleto: registroCompleto,
      riepilogoFinanziario: riepilogoJson ? { quadra: riepilogoJson.quadra === true } : null,
      notaSintetica:
        notaSinteticaInput.trim().length > 0
          ? notaSinteticaInput
          : (esercizioAttivo?.nota_sintetica_esplicativa ?? null),
    });

    return {
      registroCompleto,
      riepilogoQuadrato: riepilogoJson?.quadra === true,
      notaPresente:
        (notaSinteticaInput.trim() || esercizioAttivo?.nota_sintetica_esplicativa?.trim() || '')
          .length > 0,
      completezza,
    };
  }, [esercizioAttivo, notaSinteticaInput, registro]);

  // Opzioni Select Voci di Spesa
  const opzioniVociSpesa: readonly SelectOption[] = useMemo(() => {
    if (vociCatalogo.length > 0) {
      return vociCatalogo.map((v) => ({
        value: v.codice,
        label: `${v.nome} (${v.tag_default === 'STRAORDINARIA' ? 'Straordinaria' : 'Ordinaria'})`,
      }));
    }
    return VOCI_SPESA_CATALOGO_DEFAULT.map((v) => ({
      value: v.codice,
      label: `${v.nome} (${v.tagDefault === 'STRAORDINARIA' ? 'Straordinaria' : 'Ordinaria'})`,
    }));
  }, [vociCatalogo]);

  const opzioniEsercizi: readonly SelectOption[] = useMemo(
    () =>
      esercizi.map((e) => {
        const badge = badgeStatoEsercizio(e);
        return {
          value: e.id,
          label: `${e.anno} · ${badge.label}`,
        };
      }),
    [esercizi],
  );

  const opzioniUnitaSelect: readonly SelectOption[] = useMemo(
    () =>
      unitaCondominio.map((u) => ({
        value: u.id,
        label: u.label,
      })),
    [unitaCondominio],
  );

  const opzioniPalazziSelect: readonly SelectOption[] = useMemo(
    () =>
      (strutturaData?.palazzi ?? []).map((p) => ({
        value: p.id,
        label: p.nome,
      })),
    [strutturaData?.palazzi],
  );

  const opzioniScaleSelect: readonly SelectOption[] = useMemo(() => {
    const palazzo = (strutturaData?.palazzi ?? []).find((p) => p.id === spesaPalazzoId);
    if (!palazzo) return [];
    return [
      { value: '', label: 'Tutte le scale del palazzo selezionato' },
      ...palazzo.scale
        .filter((s): s is typeof s & { id: string } => Boolean(s.id))
        .map((s) => ({
          value: s.id,
          label: `${s.tipo === 'COLONNA' ? 'Colonna' : 'Scala'} ${s.nome}`,
        })),
    ];
  }, [spesaPalazzoId, strutturaData?.palazzi]);

  const opzioniFornitoriSelect: readonly SelectOption[] = useMemo(
    () => [
      { value: '', label: 'Nessun fornitore associato' },
      ...fornitori.map((f) => ({
        value: f.id,
        label: f.p_iva ? `${f.ragione_sociale} (P.IVA ${f.p_iva})` : f.ragione_sociale,
      })),
    ],
    [fornitori],
  );

  const opzioniTabelleSelect: readonly SelectOption[] = useMemo(
    () =>
      tabelleMillesimali.map((t) => ({
        value: t.id,
        label: `${t.nome} (v.${t.versione ?? 1})`,
      })),
    [tabelleMillesimali],
  );

  const opzioniPreventiviSelect: readonly SelectOption[] = useMemo(
    () =>
      preventivi.map((p) => ({
        value: p.id,
        label: `Preventivo v.${p.versione} (${badgeStatoPreventivo(p.stato).label}) — ${formattaCentsItaliano(p.totale_previsto_centesimi, true)}`,
      })),
    [preventivi],
  );

  // ============================================================================
  // HANDLER AZIONI CONTABILI
  // ============================================================================

  const caricaGiustificativoAllegato = async (
    picked: PickedFile,
  ): Promise<{
    docAllegatoId: string;
    impronta: string;
    contenuto: Uint8Array | null;
    tipoMime: string | null;
  }> => {
    if (!condominio?.id) {
      throw new Error('Seleziona prima un condominio attivo.');
    }
    const cartelle = await services.documentiAdmin.listCartelle(condominio.id);
    const esistente = cartelle.find((c) =>
      c.nomeCartella.toLowerCase().includes('giustificativi'),
    );
    const cartellaId = esistente
      ? esistente.id
      : (await services.documentiAdmin.creaCartella(condominio.id, 'Giustificativi Contabilità')).id;

    const bytes = await leggiBytesFile(picked);
    const impronta = bytes
      ? `sha256:${calcolaImprontaSha256(bytes)}`
      : `sha256:${calcolaImprontaSha256(`${picked.name}:${picked.size ?? 0}:${oggiIso()}`)}`;

    const esitoDoc = await services.documentiAdmin.caricaDocumento({
      condominioId: condominio.id,
      cartellaId,
      file: picked.file ?? bytes ?? picked.uri,
      nomeFile: picked.name,
      tipoMime: picked.type ?? null,
      dimensioneBytes: picked.size ?? bytes?.byteLength ?? null,
    });
    if (!esitoDoc.ok || !esitoDoc.documentoId) {
      throw new Error(esitoDoc.errore || 'Impossibile caricare il file giustificativo.');
    }
    return {
      docAllegatoId: esitoDoc.documentoId,
      impronta,
      contenuto: bytes,
      tipoMime: picked.type ?? null,
    };
  };

  const apriModaleApriEsercizio = () => {
    const annoSucc =
      esercizi.length > 0
        ? Math.max(...esercizi.map((e) => e.anno)) + 1
        : new Date().getFullYear();
    setApriEsAnno(String(annoSucc));
    setApriEsDataInizio(`${annoSucc}-01-01`);
    setApriEsDataFine(`${annoSucc}-12-31`);
    setApriEsSaldoContoEuro('0,00');
    setApriEsSaldoCassaEuro('0,00');
    setApriEsErrore(null);
    setModaleAttiva('apri-esercizio');
  };

  const handleConfermaApriEsercizio = async () => {
    if (operazioneInCorso || !condominio?.id) return;
    const anno = parseInt(apriEsAnno, 10);
    if (!Number.isFinite(anno) || anno < 2000 || anno > 2100) {
      setApriEsErrore('Inserisci un anno valido (es. 2026).');
      return;
    }
    if (!apriEsDataInizio || !apriEsDataFine || apriEsDataFine < apriEsDataInizio) {
      setApriEsErrore('Verifica le date di inizio e fine esercizio.');
      return;
    }
    let saldoContoCent = 0;
    let saldoCassaCent = 0;
    try {
      saldoContoCent = apriEsSaldoContoEuro.trim() ? euroToCents(apriEsSaldoContoEuro) : 0;
      saldoCassaCent = apriEsSaldoCassaEuro.trim() ? euroToCents(apriEsSaldoCassaEuro) : 0;
    } catch {
      setApriEsErrore('Inserisci saldi iniziali validi in Euro (es. 1.500,00).');
      return;
    }

    setOperazioneInCorso(true);
    setApriEsErrore(null);
    try {
      const nuovo = await services.contabilita.creaEsercizioContabile({
        condominioId: condominio.id,
        anno,
        dataInizio: apriEsDataInizio,
        dataFine: apriEsDataFine,
        saldoInizialeContoCent: saldoContoCent,
        saldoInizialeCassaCent: saldoCassaCent,
        autoreId: profilo?.id ?? null,
      });
      setModaleAttiva(null);
      setEsercizioSelezionatoId(nuovo.id);
      toast.show({
        tone: 'success',
        message: `Esercizio contabile ${nuovo.anno} aperto con successo.`,
      });
      await caricaDati(nuovo.id);
    } catch (err) {
      setApriEsErrore(
        err instanceof Error ? err.message : 'Impossibile aprire il nuovo esercizio contabile.',
      );
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const apriModaleRegistraSpesa = () => {
    if (!esercizioAttivo?.id) {
      toast.show({
        tone: 'warning',
        message: 'Apri prima un esercizio contabile per poter registrare spese o preventivi.',
      });
      apriModaleApriEsercizio();
      return;
    }
    setSpesaDescrizione('');
    setSpesaImportoEuro('');
    setSpesaDataPagamento(oggiIso());
    setSpesaTag('ORDINARIA');
    setSpesaChiPaga('TUTTI');
    setSpesaUnitaCustomIds([]);
    setSpesaDerogaTipo('DELIBERA_ASSEMBLEA');
    setSpesaDerogaData(oggiIso());
    setSpesaDerogaNumero('');
    setSpesaDerogaMotivazione('');
    setSpesaAllegatoFiles([]);
    setSpesaAllegatoPicked(null);
    setSpesaNumeroFattura('');
    setSpesaDeliberaRif('');
    setSpesaErroreForm(null);
    setModaleAttiva('registra-spesa');
  };

  const handleConfermaRegistraSpesa = async () => {
    if (operazioneInCorso || !condominio?.id || !esercizioAttivo?.id) return;
    if (!spesaDescrizione.trim()) {
      setSpesaErroreForm('Inserisci una descrizione chiara della spesa.');
      return;
    }
    let importoCent = 0;
    try {
      importoCent = euroToCents(spesaImportoEuro);
    } catch {
      setSpesaErroreForm('Inserisci un importo valido in Euro (es. 1.250,50).');
      return;
    }
    if (importoCent <= 0) {
      setSpesaErroreForm('L’importo della spesa deve essere maggiore di zero.');
      return;
    }

    if (spesaChiPaga === 'PALAZZO_SCALA' && !spesaPalazzoId && !spesaScalaId) {
      setSpesaErroreForm('Seleziona almeno un palazzo o una scala per questo criterio di riparto.');
      return;
    }
    if (spesaChiPaga === 'PERSONALIZZATO') {
      if (spesaUnitaCustomIds.length === 0) {
        setSpesaErroreForm('Seleziona almeno un’unità immobiliare a cui imputare la deroga.');
        return;
      }
      if (spesaDerogaMotivazione.trim().length < 5) {
        setSpesaErroreForm(
          'Specifica la motivazione della deroga personalizzata (minimo 5 caratteri).',
        );
        return;
      }
    }

    setOperazioneInCorso(true);
    setSpesaErroreForm(null);
    try {
      let allegatoData: {
        docAllegatoId: string;
        impronta: string;
        contenuto: Uint8Array | null;
        tipoMime: string | null;
      } | null = null;
      if (spesaAllegatoPicked) {
        allegatoData = await caricaGiustificativoAllegato(spesaAllegatoPicked);
      }

      const voceScelta = vociCatalogo.find((v) => v.codice === spesaVoceCodice);
      const esito = await services.contabilita.registraSpesaConRiparto({
        condominioId: condominio.id,
        esercizioId: esercizioAttivo.id,
        dataMovimento: spesaDataPagamento,
        competenzaDa: esercizioAttivo.data_inizio,
        competenzaA: esercizioAttivo.data_fine,
        importoCent,
        voceSpesaId: voceScelta?.id ?? null,
        descrizione: spesaDescrizione.trim(),
        tagSpesa: spesaTag,
        chiPaga: spesaChiPaga,
        tabellaMillesimaleId: spesaTabellaId || null,
        palazzoId: spesaChiPaga === 'PALAZZO_SCALA' ? spesaPalazzoId || null : null,
        scalaColonnaId: spesaChiPaga === 'PALAZZO_SCALA' ? spesaScalaId || null : null,
        personalizzato:
          spesaChiPaga === 'PERSONALIZZATO'
            ? {
                attoDerogaTipo: spesaDerogaTipo,
                attoDerogaData: spesaDerogaData || oggiIso(),
                attoDerogaNumero: spesaDerogaNumero.trim() || null,
                motivazioneDeroga: spesaDerogaMotivazione.trim(),
                modalita: 'MILLESIMI',
                quote: spesaUnitaCustomIds.map((uId) => ({ unitaId: uId, millesimi: 100 })),
              }
            : null,
        fornitoreId: spesaFornitoreId || null,
        numeroFattura: spesaNumeroFattura.trim() || null,
        deliberaRiferimento: spesaDeliberaRif.trim() || null,
        docAllegatoId: allegatoData?.docAllegatoId ?? null,
        improntaFileGiustificativo: allegatoData?.impronta ?? null,
        contenutoFileGiustificativo: allegatoData?.contenuto ?? null,
        tipoMimeGiustificativo: allegatoData?.tipoMime ?? null,
        autoreId: profilo?.id ?? null,
      });

      setModaleAttiva(null);
      toast.show({
        tone: 'success',
        message:
          esito.avvisi.length > 0
            ? `Spesa registrata (${esito.avvisi[0]}).`
            : 'Spesa registrata e ripartita con successo.',
      });
      await caricaDati(esercizioAttivo.id);
    } catch (err) {
      setSpesaErroreForm(
        err instanceof Error ? err.message : 'Errore durante la registrazione della spesa.',
      );
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const apriDettaglioMovimento = async (riga: RigaRegistroContabileView) => {
    setDettaglio({ tipo: 'movimento', riga });
    setDettaglioRiparti([]);
    setModaleAttiva('dettaglio-generico');
    if (!condominio?.id) return;
    setDettaglioRipartiLoading(true);
    try {
      const res = await services.contabilita.getMovimentoConRiparti(
        riga.movimento.id,
        condominio.id,
      );
      setDettaglioRiparti(res?.riparti ?? []);
    } catch {
      setDettaglioRiparti([]);
    } finally {
      setDettaglioRipartiLoading(false);
    }
  };

  const apriGiustificativoMovimento = async (docAllegatoId: string) => {
    if (!condominio?.id) return;
    try {
      const docs = await services.documentiAdmin.listDocumenti(condominio.id);
      const doc = docs.find((d) => d.id === docAllegatoId);
      if (!doc) {
        toast.show({ tone: 'warning', message: 'Documento giustificativo non trovato.' });
        return;
      }
      const res = await services.documentiAdmin.creaLinkFirmato(doc.urlStorage);
      if (!res.ok || !res.signedUrl) {
        toast.show({
          tone: 'error',
          message: res.errore || 'Impossibile aprire il giustificativo.',
        });
        return;
      }
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(res.signedUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      toast.show({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Errore apertura giustificativo.',
      });
    }
  };

  const apriModaleStorno = (riga: RigaRegistroContabileView) => {
    setMovimentoDaStornare(riga);
    setMotivoStornoInput('');
    setErroreStornoInput(undefined);
    setModaleAttiva('storna-movimento');
  };

  // Modifica movimento: solo dati descrittivi e allegato giustificativo. Importi e date restano bloccati.
  const [movimentoInModifica, setMovimentoInModifica] = useState<RigaRegistroContabileView | null>(
    null,
  );
  const [modDescrizione, setModDescrizione] = useState('');
  const [modFattura, setModFattura] = useState('');
  const [modDelibera, setModDelibera] = useState('');
  const [modAllegatoFiles, setModAllegatoFiles] = useState<FileUploadItem[]>([]);
  const [modAllegatoPicked, setModAllegatoPicked] = useState<PickedFile | null>(null);
  const [modErrore, setModErrore] = useState<string | null>(null);

  const apriModaleModificaMovimento = (riga: RigaRegistroContabileView) => {
    setMovimentoInModifica(riga);
    setModDescrizione(riga.movimento.descrizione ?? '');
    setModFattura(riga.movimento.numero_fattura ?? '');
    setModDelibera(
      (riga.movimento as { delibera_riferimento?: string | null }).delibera_riferimento ?? '',
    );
    setModAllegatoFiles([]);
    setModAllegatoPicked(null);
    setModErrore(null);
    setModaleAttiva('modifica-movimento');
  };

  const handleConfermaModificaMovimento = async () => {
    if (operazioneInCorso || !condominio?.id || !movimentoInModifica) return;
    if (!modDescrizione.trim()) {
      setModErrore('La descrizione è obbligatoria.');
      return;
    }
    setOperazioneInCorso(true);
    setModErrore(null);
    try {
      let allegatoData: {
        docAllegatoId: string;
        impronta: string;
        contenuto: Uint8Array | null;
        tipoMime: string | null;
      } | null = null;
      if (modAllegatoPicked) {
        allegatoData = await caricaGiustificativoAllegato(modAllegatoPicked);
      }

      await services.contabilita.aggiornaMovimento(movimentoInModifica.movimento.id, condominio.id, {
        descrizione: modDescrizione.trim(),
        numeroFattura: modFattura.trim() || null,
        deliberaRiferimento: modDelibera.trim() || null,
        ...(allegatoData
          ? {
              docAllegatoId: allegatoData.docAllegatoId,
              improntaFileGiustificativo: allegatoData.impronta,
              contenutoFileGiustificativo: allegatoData.contenuto,
              tipoMimeGiustificativo: allegatoData.tipoMime,
            }
          : {}),
      });
      setModaleAttiva(null);
      setMovimentoInModifica(null);
      await caricaDati(esercizioAttivo?.id, { silenzioso: true });
      toast.show({ tone: 'success', message: 'Movimento aggiornato.' });
    } catch (err) {
      setModErrore(err instanceof Error ? err.message : 'Impossibile aggiornare il movimento.');
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const handleConfermaStorno = async () => {
    if (operazioneInCorso || !condominio?.id || !movimentoDaStornare) return;
    if (!motivoStornoInput.trim()) {
      setErroreStornoInput('Il motivo dello storno è obbligatorio per la traccia di revisione.');
      return;
    }

    setOperazioneInCorso(true);
    setErroreStornoInput(undefined);
    try {
      await services.contabilita.stornaMovimento({
        movimentoId: movimentoDaStornare.movimento.id,
        condominioId: condominio.id,
        motivoStorno: motivoStornoInput.trim(),
        dataStorno: oggiIso(),
        autoreId: profilo?.id ?? null,
      });
      setModaleAttiva(null);
      setMovimentoDaStornare(null);
      toast.show({
        tone: 'success',
        message: 'Movimento stornato con scrittura inversa nel registro cronologico.',
      });
      await caricaDati(esercizioAttivo?.id);
    } catch (err) {
      setErroreStornoInput(
        err instanceof Error ? err.message : 'Impossibile stornare il movimento selezionato.',
      );
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const apriModaleNuovoPreventivo = () => {
    if (!esercizioAttivo?.id) {
      toast.show({
        tone: 'warning',
        message: 'Apri prima un esercizio contabile per poter creare un preventivo.',
      });
      apriModaleApriEsercizio();
      return;
    }
    const tabellaDefault = spesaTabellaId || tabelleMillesimali[0]?.id || '';
    setPrevVoci([
      {
        id: 'v-1',
        voceCodice: 'MANUT_ORDINARIA',
        descrizione: 'Manutenzione ordinaria e compenso gestione',
        tabellaMillesimaleId: tabellaDefault,
        importoEuro: '',
      },
      {
        id: 'v-2',
        voceCodice: 'PULIZIA_SCALE',
        descrizione: 'Servizio pulizia periodica scale e atrio',
        tabellaMillesimaleId: tabellaDefault,
        importoEuro: '',
      },
      {
        id: 'v-3',
        voceCodice: 'LUCE_COMUNE',
        descrizione: 'Fornitura elettrica e servizi comuni',
        tabellaMillesimaleId: tabellaDefault,
        importoEuro: '',
      },
    ]);
    setPrevNoteInput('');
    setPrevErroreForm(null);
    setModaleAttiva('nuovo-preventivo');
  };

  const handleConfermaNuovoPreventivo = async () => {
    if (operazioneInCorso || !condominio?.id || !esercizioAttivo?.id) return;
    setPrevErroreForm(null);

    try {
      const vociInput: {
        codiceVoce: string;
        categoria: string;
        descrizione: string;
        importoPrevistoCent: number;
        criterioChiPaga: CriterioChiPaga;
        tabellaMillesimaleId: string | null;
      }[] = [];

      for (const riga of prevVoci) {
        const testoImp = riga.importoEuro.trim();
        if (!testoImp) continue;
        const cent = euroToCents(testoImp);
        if (cent <= 0) continue;
        const voceCat =
          vociCatalogo.find((v) => v.codice === riga.voceCodice) ??
          VOCI_SPESA_CATALOGO_DEFAULT.find((v) => v.codice === riga.voceCodice);
        vociInput.push({
          codiceVoce: riga.voceCodice,
          categoria: voceCat?.nome ?? riga.voceCodice,
          descrizione: riga.descrizione.trim() || voceCat?.nome || riga.voceCodice,
          importoPrevistoCent: cent,
          criterioChiPaga: 'TUTTI',
          tabellaMillesimaleId: riga.tabellaMillesimaleId || spesaTabellaId || null,
        });
      }

      if (vociInput.length === 0) {
        setPrevErroreForm('Inserisci almeno una voce di spesa con importo maggiore di zero.');
        return;
      }

      setOperazioneInCorso(true);
      const creato = await services.contabilita.creaPreventivo({
        condominioId: condominio.id,
        esercizioId: esercizioAttivo.id,
        note: prevNoteInput.trim() || null,
        voci: vociInput,
        autoreId: profilo?.id ?? null,
      });

      setRatePreventivoId(creato.preventivo.id);
      setModaleAttiva(null);
      toast.show({
        tone: 'success',
        message: `Preventivo v.${creato.preventivo.versione} creato in stato Bozza.`,
      });
      await caricaDati(esercizioAttivo.id);
    } catch (err) {
      setPrevErroreForm(
        err instanceof Error ? err.message : 'Errore nella creazione del preventivo.',
      );
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const apriModaleApprovaPreventivo = (prev: IPreventivo) => {
    setPreventivoDaApprovare(prev);
    setDataAssembleaPrevInput(oggiIso());
    setDeliberaPrevInput('');
    setErroreApprovaPrev(null);
    setModaleAttiva('approva-preventivo');
  };

  const handleConfermaApprovaPreventivo = async () => {
    if (operazioneInCorso || !condominio?.id || !preventivoDaApprovare) return;
    if (!deliberaPrevInput.trim()) {
      setErroreApprovaPrev('Inserisci gli estremi della delibera assembleare di approvazione.');
      return;
    }

    setOperazioneInCorso(true);
    setErroreApprovaPrev(null);
    try {
      await services.contabilita.approvaPreventivo({
        preventivoId: preventivoDaApprovare.id,
        condominioId: condominio.id,
        dataAssemblea: dataAssembleaPrevInput,
        deliberaRiferimento: deliberaPrevInput.trim(),
        autoreId: profilo?.id ?? null,
      });
      setModaleAttiva(null);
      setPreventivoDaApprovare(null);
      toast.show({
        tone: 'success',
        message: 'Preventivo approvato e registrato nel registro di audit.',
      });
      await caricaDati(esercizioAttivo?.id);
    } catch (err) {
      setErroreApprovaPrev(
        err instanceof Error ? err.message : 'Errore durante l’approvazione del preventivo.',
      );
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const apriModaleEmettiRate = () => {
    if (!esercizioAttivo?.id) {
      toast.show({
        tone: 'warning',
        message: 'Apri prima un esercizio contabile.',
      });
      apriModaleApriEsercizio();
      return;
    }
    if (preventivi.length > 0 && !ratePreventivoId) {
      setRatePreventivoId(preventivi[0]?.id ?? '');
    }
    if (tabelleMillesimali.length > 0 && !rateTabellaId) {
      setRateTabellaId(tabelleMillesimali[0]?.id ?? '');
    }
    setRateCadenzaMesi('AUTO');
    setRateOverrideBozza(false);
    setRateMotivoOverride('');
    setRateDeliberaOverride('');
    setRateErroreForm(null);
    setModaleAttiva('emetti-rate');
  };

  const handleConfermaEmettiRate = async () => {
    if (operazioneInCorso || !condominio?.id || !esercizioAttivo?.id) return;
    const prevId = ratePreventivoId || preventivi[0]?.id;
    if (!prevId) {
      setRateErroreForm('Crea almeno un preventivo prima di generare il piano rate.');
      return;
    }

    if (rateOverrideBozza) {
      if (rateMotivoOverride.trim().length < 3) {
        setRateErroreForm(
          'Specificare una motivazione di almeno 3 caratteri per l’emissione in acconto provvisorio.',
        );
        return;
      }
      if (rateDeliberaOverride.trim().length < 2) {
        setRateErroreForm(
          'Specificare gli estremi della delibera assembleare di riferimento (almeno 2 caratteri).',
        );
        return;
      }
    }

    const numRate = Math.max(1, Math.min(12, parseInt(rateNumeroScadenze, 10) || 4));
    if (!scadenzeRatePreview || scadenzeRatePreview.scadenze.length !== numRate) {
      setRateErroreForm('Inserisci una data di prima scadenza valida (gg/mm/aaaa).');
      return;
    }

    setOperazioneInCorso(true);
    setRateErroreForm(null);
    try {
      const esito = await services.contabilita.generaPianoRateEBozzeBollettini({
        condominioId: condominio.id,
        esercizioId: esercizioAttivo.id,
        preventivoId: prevId,
        tabellaMillesimaleId: rateTabellaId || spesaTabellaId || null,
        scadenzeRate: scadenzeRatePreview.scadenze,
        emessaConOverride: rateOverrideBozza,
        motivoOverride: rateOverrideBozza ? rateMotivoOverride.trim() : null,
        deliberaOverride: rateOverrideBozza ? rateDeliberaOverride.trim() : null,
        pubblicaSubitoRate: ratePubblicaSubito,
        autoreId: profilo?.id ?? null,
      });

      setModaleAttiva(null);
      toast.show({
        tone: 'success',
        message: `Generate ${esito.rateTestata.length} rate e ${esito.bollettiniBozza.length} bollettini in bozza.`,
      });
      await caricaDati(esercizioAttivo.id);
    } catch (err) {
      setRateErroreForm(
        err instanceof Error ? err.message : 'Errore nella generazione del piano rate.',
      );
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const apriModaleRegistraIncasso = (prefill?: { unitaId?: string; importoCent?: number }) => {
    const unitaScelta = prefill?.unitaId || incassoUnitaId || unitaCondominio[0]?.id || '';
    if (unitaScelta) {
      setIncassoUnitaId(unitaScelta);
    }
    const residenteDefault = unitaScelta ? (mappaResidentePerUnita.get(unitaScelta)?.nome ?? '') : '';
    setIncassoPagatoreNome(residenteDefault);
    setIncassoImportoEuro(
      prefill?.importoCent && prefill.importoCent > 0
        ? (prefill.importoCent / 100).toFixed(2).replace('.', ',')
        : '',
    );
    setIncassoDataValuta(oggiIso());
    setIncassoMetodo('BONIFICO');
    setIncassoCro('');
    setIncassoCausale('');
    setIncassoOrdine('FIFO');
    setIncassoDaTerzo(false);
    setIncassoErroreForm(null);
    setModaleAttiva('registra-incasso');
  };

  const handleConfermaRegistraIncasso = async () => {
    if (operazioneInCorso || !condominio?.id) return;
    if (!incassoPagatoreNome.trim()) {
      setIncassoErroreForm('Indica il nominativo del soggetto pagatore.');
      return;
    }
    let importoIncassoCent = 0;
    try {
      importoIncassoCent = euroToCents(incassoImportoEuro);
    } catch {
      setIncassoErroreForm('Inserisci un importo valido in Euro (es. 350,00).');
      return;
    }
    if (importoIncassoCent <= 0) {
      setIncassoErroreForm('L’importo incassato deve essere maggiore di zero.');
      return;
    }

    setOperazioneInCorso(true);
    setIncassoErroreForm(null);
    try {
      const esito = await services.contabilita.registraEImputaIncasso({
        condominioId: condominio.id,
        dataValuta: incassoDataValuta,
        importoIncassoCent,
        metodo: incassoMetodo,
        riferimentoCro: incassoCro.trim() || null,
        causale: incassoCausale.trim() || null,
        unitaId: incassoUnitaId || null,
        pagatoreNome: incassoPagatoreNome.trim(),
        isPagamentoDaTerzo: incassoDaTerzo,
        pagatoreRelazione: incassoDaTerzo ? 'TERZO' : 'PROPRIETARIO',
        ordineImputazione: incassoOrdine,
        autoreId: profilo?.id ?? null,
      });

      setModaleAttiva(null);
      toast.show({
        tone: 'success',
        message: `Incasso registrato: imputati ${formattaCentsItaliano(esito.esitoImputazione.totaleImputatoCent, true)}.`,
      });
      await caricaDati(esercizioAttivo?.id);
    } catch (err) {
      setIncassoErroreForm(
        err instanceof Error ? err.message : 'Errore nella registrazione dell’incasso.',
      );
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const apriDettaglioBollettino = async (boll: IBollettino) => {
    if (!condominio?.id) return;
    setBollettinoSelezionato(boll);
    setRettificaNuovoTotaleEuro((boll.totale_centesimi / 100).toFixed(2).replace('.', ','));
    setRettificaMotivo('');
    setRettificaErrore(null);
    setModaleAttiva('dettaglio-bollettino');

    try {
      const dett = await services.contabilita.getBollettinoConRighe(boll.id, condominio.id);
      setRigheBollettinoSelezionato(dett ? dett.righe : []);
    } catch {
      setRigheBollettinoSelezionato([]);
    }
  };

  // Apertura automatica dettaglio se richiesto da notifica
  useEffect(() => {
    if (!targetId) return;
    const b = bollettini.find((item) => item.id === targetId);
    if (b) {
      setSchedaAttiva('bollettini');
      void apriDettaglioBollettino(b);
      return;
    }
    const m = registro.find((item) => item.movimento.id === targetId);
    if (m) {
      setSchedaAttiva('registro');
      void apriDettaglioMovimento(m);
      return;
    }
    const p = preventivi.find((item) => item.id === targetId);
    if (p) {
      setSchedaAttiva('preventivi');
      setDettaglio({ tipo: 'preventivo', preventivo: p });
      setModaleAttiva('dettaglio-generico');
      return;
    }
    const r = rateTestate.find((item) => item.id === targetId);
    if (r) {
      setSchedaAttiva('preventivi');
      setDettaglio({ tipo: 'rata', rata: r });
      setModaleAttiva('dettaglio-generico');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId, bollettini, registro, preventivi, rateTestate]);

  const handleVerificaEEmettiBollettino = async () => {
    if (operazioneInCorso || !condominio?.id || !bollettinoSelezionato || !profilo?.id) return;
    setOperazioneInCorso(true);
    setRettificaErrore(null);
    try {
      if (bollettinoSelezionato.stato === 'BOZZA') {
        await services.contabilita.verificaBollettino({
          bollettinoId: bollettinoSelezionato.id,
          condominioId: condominio.id,
        });
      }
      await services.contabilita.emettiBollettino({
        bollettinoId: bollettinoSelezionato.id,
        condominioId: condominio.id,
        confermaEsplicitaAdmin: true,
        confermatoDa: profilo.id,
      });

      let notaEmail = '';
      try {
        const esitoEmail = await services.codaEmail.accodaEmail({
          condominioId: condominio.id,
          tipoEvento: 'BOLLETTINO_EMESSO',
          riferimentoId: bollettinoSelezionato.id,
        });
        if (esitoEmail.accodate > 0) {
          notaEmail = ' Email accodata per l’invio.';
        }
      } catch {
        notaEmail = ' (Invio email non accodato: verifica configurazione coda email.)';
      }

      setModaleAttiva(null);
      toast.show({
        tone: 'success',
        message: `Bollettino n. ${bollettinoSelezionato.numero_progressivo}/${bollettinoSelezionato.anno} verificato ed emesso.${notaEmail}`,
      });
      await caricaDati(esercizioAttivo?.id);
    } catch (err) {
      setRettificaErrore(
        err instanceof Error ? err.message : 'Impossibile emettere il bollettino.',
      );
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const handleConfermaEmettiTuttiInBozza = async () => {
    if (
      operazioneInCorso ||
      !condominio?.id ||
      !profilo?.id ||
      bollettiniInBozzaOVerificati.length === 0
    ) {
      setConfermaEmettiTuttiAperto(false);
      return;
    }
    setOperazioneInCorso(true);
    try {
      const esito = await services.contabilita.emettiBollettiniInBlocco({
        condominioId: condominio.id,
        bollettinoIds: bollettiniInBozzaOVerificati.map((b) => b.id),
        confermatoDa: profilo.id,
      });
      setConfermaEmettiTuttiAperto(false);
      toast.show({
        tone: esito.falliti.length > 0 ? 'warning' : 'success',
        message:
          esito.falliti.length > 0
            ? `Emessi ${esito.emessi.length} bollettini, ${esito.falliti.length} non elaborati.`
            : `Emessi in blocco ${esito.emessi.length} bollettini.`,
      });
      await caricaDati(esercizioAttivo?.id);
    } catch (err) {
      setConfermaEmettiTuttiAperto(false);
      toast.show({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Errore durante l’emissione in blocco.',
      });
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const handleRettificaBollettino = async () => {
    if (operazioneInCorso || !condominio?.id || !bollettinoSelezionato) return;
    if (rettificaMotivo.trim().length < 3) {
      setRettificaErrore(
        'Specifica una motivazione valida di almeno 3 caratteri per la rettifica.',
      );
      return;
    }
    let nuovoTotaleCent = 0;
    try {
      nuovoTotaleCent = euroToCents(rettificaNuovoTotaleEuro);
    } catch {
      setRettificaErrore('Inserisci un nuovo importo totale valido in Euro (es. 230,00).');
      return;
    }
    if (nuovoTotaleCent <= 0) {
      setRettificaErrore('L’importo totale del bollettino rettificato deve essere maggiore di zero.');
      return;
    }

    setOperazioneInCorso(true);
    setRettificaErrore(null);
    try {
      await services.contabilita.rettificaBollettinoEmesso({
        bollettinoOriginaleId: bollettinoSelezionato.id,
        condominioId: condominio.id,
        nuovoTotaleCent,
        motivoRettifica: rettificaMotivo.trim(),
        statoOriginalePostRettifica: 'RETTIFICATO',
        autoreId: profilo?.id ?? null,
      });
      setModaleAttiva(null);
      toast.show({
        tone: 'success',
        message: 'Bollettino rettificato con emissione di nuovo avviso sostitutivo.',
      });
      await caricaDati(esercizioAttivo?.id);
    } catch (err) {
      setRettificaErrore(
        err instanceof Error ? err.message : 'Errore nella rettifica del bollettino.',
      );
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const handleInviaSollecitoBollettino = async (boll: IBollettino) => {
    if (operazioneInCorso || !condominio?.id) return;
    const importoResiduo = Math.max(
      0,
      boll.totale_centesimi - (boll.importo_pagato_centesimi ?? 0),
    );
    const unitaId = righeBollettinoSelezionato[0]?.unita_id ?? mappaUnitaPerBollettino.get(boll.id);
    if (importoResiduo <= 0 || !unitaId) {
      toast.show({
        tone: 'warning',
        message: 'Impossibile associare il bollettino a una unità per il sollecito.',
      });
      return;
    }

    setOperazioneInCorso(true);
    try {
      const res = await services.contabilita.inviaSollecitoMorosita({
        condominioId: condominio.id,
        unitaId,
        utenteId: boll.destinatario_utente_id,
        importoScadutoCent: importoResiduo,
        livelloGravita: 1,
        nomeCondominio: condominio.nome,
      });
      toast.show({
        tone: 'success',
        message: res.notificaInviata
          ? `Sollecito inviato a ${risolviDestinatarioBollettino(boll)}.`
          : 'Sollecito registrato in archivio.',
      });
    } catch (err) {
      toast.show({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Impossibile inviare il sollecito.',
      });
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const handleInviaSollecitoDebitore = async (debitore: RiepilogoMorositaSoggetto) => {
    if (operazioneInCorso || !condominio?.id || !debitore.unitaIds[0]) return;
    setOperazioneInCorso(true);
    try {
      const res = await services.contabilita.inviaSollecitoMorosita({
        condominioId: condominio.id,
        unitaId: debitore.unitaIds[0],
        utenteId: debitore.utenteId,
        importoScadutoCent: debitore.totaleEsigibileCent,
        livelloGravita: debitore.anzianitaMassimaGiorni >= 180 ? 3 : 2,
        nomeCondominio: condominio.nome,
      });
      setModaleAttiva(null);
      toast.show({
        tone: 'success',
        message: res.notificaInviata
          ? `Sollecito inviato a ${debitore.nomeSoggetto}.`
          : 'Sollecito registrato nello storico.',
      });
    } catch (err) {
      toast.show({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Errore invio sollecito.',
      });
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const handleEsportaRegistroCsv = () => {
    const intestazioni = ['N.', 'Data', 'Descrizione', 'Tipo', 'Natura', 'Fattura', 'Stato', 'Importo EUR'];
    const righe = righeRegistroFiltrate.map((r) => {
      const cent = centDi(r);
      return [
        String(r.movimento.numero_progressivo ?? ''),
        formattaDataItaliana(r.movimento.data),
        r.movimento.descrizione ?? '',
        r.movimento.segno === '+' ? 'Entrata' : 'Uscita',
        r.movimento.storno_di_id
          ? 'Storno'
          : r.movimento.tag_spesa === 'STRAORDINARIA'
            ? 'Straordinaria'
            : 'Ordinaria',
        r.movimento.numero_fattura ?? '',
        r.giustificativo.spesaCompleta ? 'Completo' : 'Incompleto',
        `${r.movimento.segno === '-' ? '-' : ''}${(cent / 100).toFixed(2).replace('.', ',')}`,
      ];
    });
    const csv = generaCsvTabella(intestazioni, righe);
    const ok = scaricaCsvBrowser(
      `registro-contabile-${esercizioAttivo?.anno ?? 'export'}.csv`,
      csv,
    );
    toast.show({
      tone: ok ? 'success' : 'info',
      message: ok
        ? `Esportate ${righe.length} scritture contabili in CSV.`
        : 'Esportazione CSV disponibile dalla versione Web.',
    });
  };

  const handleEsportaBollettiniCsv = () => {
    const oggi = oggiIso();
    const intestazioni = ['Avviso', 'Scadenza', 'Destinatario', 'Causale', 'Stato', 'Totale EUR', 'Versato EUR'];
    const righe = bollettiniFiltrati.map((b) => [
      `${b.numero_progressivo}/${b.anno}`,
      formattaDataItaliana(b.data_scadenza),
      risolviDestinatarioBollettino(b),
      b.causale_versamento ?? '',
      badgeStatoBollettino(b.stato, b.data_scadenza, oggi).label,
      (b.totale_centesimi / 100).toFixed(2).replace('.', ','),
      ((b.importo_pagato_centesimi ?? 0) / 100).toFixed(2).replace('.', ','),
    ]);
    const csv = generaCsvTabella(intestazioni, righe);
    const ok = scaricaCsvBrowser(
      `bollettini-${esercizioAttivo?.anno ?? 'export'}.csv`,
      csv,
    );
    toast.show({
      tone: ok ? 'success' : 'info',
      message: ok
        ? `Esportati ${righe.length} bollettini in CSV.`
        : 'Esportazione CSV disponibile dalla versione Web.',
    });
  };

  const handleEsportaDebitoriCsv = () => {
    const debitori = (analisiMorosita?.perSoggetto ?? []).filter((s) => s.totaleEsigibileCent > 0);
    const intestazioni = ['Soggetto', 'Unità', 'Anzianità gg', 'Rate aperte', 'Morosità Esigibile EUR'];
    const righe = debitori.map((d) => [
      d.nomeSoggetto,
      d.unitaIds.map((id) => mappaUnitaLabel.get(id) ?? id).join('; '),
      String(d.anzianitaMassimaGiorni),
      String(d.numeroCreditiAperti),
      (d.totaleEsigibileCent / 100).toFixed(2).replace('.', ','),
    ]);
    const csv = generaCsvTabella(intestazioni, righe);
    const ok = scaricaCsvBrowser(
      `morosita-${esercizioAttivo?.anno ?? 'export'}.csv`,
      csv,
    );
    toast.show({
      tone: ok ? 'success' : 'info',
      message: ok
        ? `Esportate ${righe.length} posizioni debitorie in CSV.`
        : 'Esportazione CSV disponibile dalla versione Web.',
    });
  };

  const handleAggiornaStatoRecupero = async (
    voce: VoceScadenziarioRecuperoRow,
    nuovoStato: 'AVVIATO' | 'CHIUSO',
  ) => {
    if (operazioneInCorso || !condominio?.id) return;
    setOperazioneInCorso(true);
    try {
      await services.contabilita.aggiornaStatoScadenziarioRecuperoCredito({
        scadenziarioId: voce.record.id,
        condominioId: condominio.id,
        nuovoStato,
        dataAvvioAzione: nuovoStato === 'AVVIATO' ? oggiIso() : voce.record.data_avvio_azione,
        dataChiusura: nuovoStato === 'CHIUSO' ? oggiIso() : null,
        autoreId: profilo?.id ?? null,
      });
      toast.show({
        tone: 'success',
        message:
          nuovoStato === 'AVVIATO'
            ? 'Avvio azione di recupero crediti ex art. 1129 c. 9 c.c. registrato.'
            : 'Posizione nello scadenziario recupero crediti chiusa.',
      });
      await caricaDati(esercizioAttivo?.id);
    } catch (err) {
      toast.show({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Errore aggiornamento scadenziario.',
      });
    } finally {
      setOperazioneInCorso(false);
    }
  };

  const handleRedigiRendicontoEConguagli = async () => {
    if (!condominio?.id || !esercizioAttivo?.id || ricalcoloInCorso) return;
    setOperazioneInCorso(true);
    setRicalcoloInCorso(true);
    try {
      await services.contabilita.redigiRendiconto({
        condominioId: condominio.id,
        esercizioId: esercizioAttivo.id,
        notaSintetica: notaSinteticaInput.trim() || undefined,
        autoreId: profilo?.id ?? null,
      });
      await services.contabilita.calcolaConguagliEsercizio({
        condominioId: condominio.id,
        esercizioId: esercizioAttivo.id,
        autoreId: profilo?.id ?? null,
      });
      await caricaDati(esercizioAttivo.id, { silenzioso: true });
      toast.show({
        tone: 'success',
        message: 'Rendiconto tripartito e prospetto conguagli per unità ricalcolati.',
      });
    } catch (err) {
      toast.show({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Errore nella redazione del rendiconto.',
      });
    } finally {
      setOperazioneInCorso(false);
      setRicalcoloInCorso(false);
    }
  };

  const opzioniUnitaEstrattoPdf: SelectOption[] = useMemo(
    () =>
      unitaCondominio.map((u) => {
        const res = mappaResidentePerUnita.get(u.id);
        return {
          value: u.id,
          label: res?.nome ? `${u.label} — ${res.nome}` : u.label,
        };
      }),
    [mappaResidentePerUnita, unitaCondominio],
  );

  const handleEsportaPdfGenerale = async (modalita: 'stampa' | 'download') => {
    if (!condominio?.id || !esercizioAttivo?.id || pdfOperazioneInCorso) return;
    setPdfOperazioneInCorso(true);
    try {
      const dati = await services.contabilita.caricaDatiRendicontoGeneralePdf(
        condominio.id,
        esercizioAttivo.id,
      );
      if (notaSinteticaInput.trim().length > 0 && !dati.esercizio.notaSintetica) {
        dati.esercizio.notaSintetica = notaSinteticaInput.trim();
      }
      const nomeFile = nomeFileRendicontoGenerale({
        condominioNome: dati.condominio.nome,
        anno: dati.esercizio.anno,
      });
      const html = generaHtmlRendicontoGenerale(dati);

      if (modalita === 'download') {
        const bytes = generaPdfBinarioRendicontoGenerale(dati);
        await scaricaDocumentoPdfBinario({ bytes, nomeFile, htmlFallback: html });
        toast.show({
          tone: 'success',
          message: `Fascicolo PDF "${nomeFile}" scaricato (6 fogli).`,
        });
      } else {
        await stampaDocumentoPdfHtml({ html, nomeFile });
      }
    } catch (err) {
      toast.show({
        tone: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Impossibile generare il PDF generale del rendiconto.',
      });
    } finally {
      setPdfOperazioneInCorso(false);
    }
  };

  const handlePubblicaRendicontoPdfInDocumenti = async () => {
    if (!condominio?.id || !esercizioAttivo?.id || pdfOperazioneInCorso) return;
    setConfermaPubblicaRendicontoAperto(false);
    setPdfOperazioneInCorso(true);
    try {
      const esito = await services.contabilita.pubblicaRendicontoGeneralePdfInDocumenti({
        condominioId: condominio.id,
        esercizioId: esercizioAttivo.id,
      });
      if (!esito.ok) {
        toast.show({
          tone: 'error',
          message: esito.errore || 'Errore nella pubblicazione del fascicolo PDF.',
        });
        return;
      }
      toast.show({
        tone: 'success',
        message: `Fascicolo "${esito.nomeFile}" pubblicato nei Documenti condominiali.`,
      });
    } finally {
      setPdfOperazioneInCorso(false);
    }
  };

  const handleEsportaPdfCondomino = async (
    modalita: 'stampa' | 'download',
    targetUnitaId?: string,
  ) => {
    const unitaId = targetUnitaId || pdfUnitaSelezionataId;
    if (!condominio?.id || !esercizioAttivo?.id || !unitaId || pdfOperazioneInCorso) return;
    setPdfOperazioneInCorso(true);
    try {
      const dati = await services.contabilita.caricaDatiEstrattoContoCondominoPdf({
        condominioId: condominio.id,
        esercizioId: esercizioAttivo.id,
        unitaId,
      });
      const nomeFile = nomeFileEstrattoContoCondomino({
        condominioNome: dati.condominio.nome,
        anno: dati.esercizio.anno,
        interno: dati.unita.interno,
        nominativo: dati.titolare.nome,
      });
      const html = generaHtmlEstrattoContoCondomino(dati);

      if (modalita === 'download') {
        const bytes = generaPdfBinarioEstrattoContoCondomino(dati);
        await scaricaDocumentoPdfBinario({ bytes, nomeFile, htmlFallback: html });
        toast.show({
          tone: 'success',
          message: `Estratto conto PDF riservato di ${dati.titolare.nome} scaricato.`,
        });
      } else {
        await stampaDocumentoPdfHtml({ html, nomeFile });
      }
    } catch (err) {
      toast.show({
        tone: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Impossibile generare il PDF individuale del condòmino.',
      });
    } finally {
      setPdfOperazioneInCorso(false);
    }
  };

  const apriModaleInviaEstrattoCondomino = async (targetUnitaId?: string) => {
    const unitaId = targetUnitaId || pdfUnitaSelezionataId;
    if (!condominio?.id || !esercizioAttivo?.id || !unitaId) {
      toast.show({ tone: 'warning', message: 'Seleziona un’unità immobiliare.' });
      return;
    }
    setPdfUnitaSelezionataId(unitaId);
    setEstrattoNotaPersonale('');
    setPdfOperazioneInCorso(true);
    try {
      const dati = await services.contabilita.caricaDatiEstrattoContoCondominoPdf({
        condominioId: condominio.id,
        esercizioId: esercizioAttivo.id,
        unitaId,
      });
      setEstrattoDestinatarioPreview({
        nome: dati.titolare.nome,
        email: dati.titolare.email ?? null,
        unitaEtichetta: dati.unita.etichetta,
      });
      setEstrattoInviaEmail(Boolean(dati.titolare.email));
      setModaleAttiva('invia-estratto-condomino');
    } catch (err) {
      toast.show({
        tone: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Impossibile preparare l’invio riservato al condòmino.',
      });
    } finally {
      setPdfOperazioneInCorso(false);
    }
  };

  const handleConfermaInviaEstrattoSoloCondomino = async () => {
    if (!condominio?.id || !esercizioAttivo?.id || !pdfUnitaSelezionataId || pdfOperazioneInCorso) {
      return;
    }
    setPdfOperazioneInCorso(true);
    try {
      const esito = await services.contabilita.inviaEstrattoContoPdfSoloAlCondomino({
        condominioId: condominio.id,
        esercizioId: esercizioAttivo.id,
        unitaId: pdfUnitaSelezionataId,
        notaAmministratore: estrattoNotaPersonale.trim() || null,
        inviaAncheEmail: estrattoInviaEmail,
        autoreId: profilo?.id ?? null,
      });
      if (!esito.ok) {
        toast.show({
          tone: 'error',
          message: esito.errore || 'Invio riservato non riuscito.',
        });
        return;
      }
      setModaleAttiva(null);
      if (esito.emailAvviso) {
        toast.show({
          tone: 'warning',
          message: `Inviato nei Documenti riservati di ${esito.destinatarioNome}. ${esito.emailAvviso}`,
        });
      } else if (esito.emailAccodata && esito.destinatarioEmail) {
        toast.show({
          tone: 'success',
          message: `PDF riservato inviato esclusivamente a ${esito.destinatarioNome} (Documenti + email a ${esito.destinatarioEmail}).`,
        });
      } else {
        toast.show({
          tone: 'success',
          message: `PDF riservato inviato esclusivamente nei Documenti personali di ${esito.destinatarioNome}.`,
        });
      }
    } finally {
      setPdfOperazioneInCorso(false);
    }
  };

  // ============================================================================
  // DEFINIZIONE COLONNE PER RESPONSIVEDATAVIEW (5 SCHEDE)
  // ============================================================================

  // 1. Colonne Registro Cronologico & Spese
  const colonneRegistro: readonly DataColumn<RigaRegistroContabileView>[] = useMemo(
    () => [
      {
        key: 'numero',
        header: '#',
        cell: (r) => (
          <Text style={styles.testoEvidenza} numberOfLines={1}>
            #{r.movimento.numero_progressivo ?? '—'}
          </Text>
        ),
        mobile: 'title',
        minWidth: 70,
        weight: 1,
      },
      {
        key: 'data',
        header: 'Data',
        cell: (r) => (
          <View style={styles.cellaImpilata}>
            <Text style={styles.testoPrimario} numberOfLines={1}>
              {formattaDataItaliana(r.movimento.data)}
            </Text>
            {r.ritardoRegistrazione.inRitardo ? (
              <Badge
                status="warning"
                label={`${r.ritardoRegistrazione.giorniRitardo}gg`}
              />
            ) : null}
          </View>
        ),
        minWidth: 120,
        weight: 1,
      },
      {
        key: 'descrizione',
        header: 'Descrizione e Causale',
        cell: (r) => (
          <View style={styles.cellaImpilata}>
            <Text style={styles.testoPrimario}>{r.movimento.descrizione ?? '—'}</Text>
            <Text style={styles.testoSecondario}>
              {r.movimento.numero_fattura
                ? `Fatt. ${r.movimento.numero_fattura}`
                : r.movimento.segno === '+'
                  ? 'Entrata contabile'
                  : 'Spesa condominiale'}
            </Text>
          </View>
        ),
        minWidth: 220,
        weight: 3,
      },
      {
        key: 'natura',
        header: 'Natura',
        cell: (r) =>
          r.movimento.storno_di_id ? (
            <Badge status="info" label="Storno" />
          ) : r.movimento.tag_spesa === 'STRAORDINARIA' ? (
            <Badge status="warning" label="Straordinaria" />
          ) : (
            <Badge status="neutral" label="Ordinaria" />
          ),
        minWidth: 130,
        weight: 2,
      },
      {
        key: 'giustificativo',
        header: 'Giustificativo',
        cell: (r) => (
          <View style={styles.cellaImpilata}>
            <Badge
              status={r.giustificativo.spesaCompleta ? 'completato' : 'warning'}
              label={r.giustificativo.spesaCompleta ? 'Allegato OK' : 'Senza allegato'}
            />
            {r.inElencoControlloFuoriConto ? (
              <Text style={styles.testoSecondario}>Fuori c/c (cassa)</Text>
            ) : null}
          </View>
        ),
        mobile: 'status',
        minWidth: 145,
        weight: 2,
      },
      {
        key: 'importo',
        header: 'Importo',
        align: 'end',
        cell: (r) => {
          const cent =
            r.movimento.importo_centesimi ?? Math.round(Number(r.movimento.importo ?? 0) * 100);
          const isEntrata = r.movimento.segno === '+';
          const prefisso = isEntrata ? '+ ' : '- ';
          return (
            <Text
              style={[
                styles.importoCella,
                isEntrata ? styles.importoEntrata : styles.importoUscita,
              ]}
              numberOfLines={1}
            >
              {`${prefisso}${formattaCentsItaliano(cent, true)}`}
            </Text>
          );
        },
        minWidth: 130,
        weight: 2,
      },
    ],
    [],
  );

  // 2. Colonne Preventivi & Piano Rate
  const colonnePreventivi: readonly DataColumn<IPreventivo>[] = useMemo(
    () => [
      {
        key: 'versione',
        header: 'Versione',
        cell: (p) => (
          <View style={styles.cellaImpilata}>
            <Text style={styles.testoEvidenza}>Preventivo v.{p.versione}</Text>
            <Text style={styles.testoSecondario}>
              Creato il {formattaDataItaliana(p.created_at.slice(0, 10))}
            </Text>
          </View>
        ),
        mobile: 'title',
        minWidth: 150,
        weight: 2,
      },
      {
        key: 'stato',
        header: 'Stato',
        cell: (p) => {
          const st = badgeStatoPreventivo(p.stato);
          return <Badge status={st.status} label={st.label} />;
        },
        mobile: 'status',
        minWidth: 130,
        weight: 2,
      },
      {
        key: 'delibera',
        header: 'Delibera Assembleare',
        cell: (p) => (
          <View style={styles.cellaImpilata}>
            <Text style={styles.testoPrimario}>
              {p.delibera_approvazione ?? 'In attesa di approvazione assembleare'}
            </Text>
            {p.data_approvazione ? (
              <Text style={styles.testoSecondario}>
                Approvato il {formattaDataItaliana(p.data_approvazione)}
              </Text>
            ) : null}
          </View>
        ),
        minWidth: 220,
        weight: 3,
      },
      {
        key: 'totale',
        header: 'Totale Previsto',
        align: 'end',
        cell: (p) => (
          <Text style={styles.importoCella} numberOfLines={1}>
            {formattaCentsItaliano(p.totale_previsto_centesimi, true)}
          </Text>
        ),
        minWidth: 140,
        weight: 2,
      },
    ],
    [],
  );

  const colonneRateTestata: readonly DataColumn<IRataTestata>[] = useMemo(
    () => [
      {
        key: 'rata',
        header: 'Rata e Descrizione',
        cell: (t) => (
          <View style={styles.cellaImpilata}>
            <Text style={styles.testoEvidenza}>
              {t.numero_rata ? `Rata #${t.numero_rata} — ` : ''}
              {t.descrizione}
            </Text>
            {t.emessa_con_override ? (
              <Badge status="warning" label="Emessa in acconto provvisorio" />
            ) : null}
          </View>
        ),
        mobile: 'title',
        minWidth: 220,
        weight: 3,
      },
      {
        key: 'scadenza',
        header: 'Scadenza',
        cell: (t) => formattaDataItaliana(t.data_scadenza),
        minWidth: 130,
        weight: 2,
      },
      {
        key: 'stato',
        header: 'Stato',
        cell: (t) => (
          <Badge
            status={t.pubblicata ? 'completato' : 'in-attesa'}
            label={t.pubblicata ? 'Pubblicata' : 'In bozza'}
          />
        ),
        mobile: 'status',
        minWidth: 130,
        weight: 2,
      },
      {
        key: 'importo',
        header: 'Importo Rata',
        align: 'end',
        cell: (t) => {
          const cent = rateDettagli
            .filter((d) => d.rata_testata_id === t.id)
            .reduce(
              (acc, d) =>
                acc + (d.importo_dovuto_centesimi ?? Math.round(Number(d.importo_dovuto ?? 0) * 100)),
              0,
            );
          return (
            <Text style={styles.importoCella} numberOfLines={1}>
              {formattaCentsItaliano(cent, true)}
            </Text>
          );
        },
        minWidth: 140,
        weight: 2,
      },
    ],
    [rateDettagli],
  );

  // 3. Colonne Bollettini & Incassi
  const colonneBollettini: readonly DataColumn<IBollettino>[] = useMemo(() => {
    const oggi = oggiIso();
    return [
      {
        key: 'progressivo',
        header: 'Avviso / Scadenza',
        cell: (b) => (
          <View style={styles.cellaImpilata}>
            <Text style={styles.testoEvidenza}>
              Avviso #{b.numero_progressivo}/{b.anno}
            </Text>
            <Text style={styles.testoSecondario}>
              Scad. {formattaDataItaliana(b.data_scadenza)}
            </Text>
          </View>
        ),
        mobile: 'title',
        minWidth: 150,
        weight: 2,
      },
      {
        key: 'destinatario',
        header: 'Destinatario e Causale',
        cell: (b) => (
          <View style={styles.cellaImpilata}>
            <Text style={styles.testoPrimario}>{risolviDestinatarioBollettino(b)}</Text>
            <Text style={styles.testoSecondario}>
              {b.causale_versamento ?? 'Quota condominiale ordinaria'}
            </Text>
          </View>
        ),
        minWidth: 230,
        weight: 3,
      },
      {
        key: 'stato',
        header: 'Stato Bollettino',
        cell: (b) => {
          const st = badgeStatoBollettino(b.stato, b.data_scadenza, oggi);
          return <Badge status={st.status} label={st.label} />;
        },
        mobile: 'status',
        minWidth: 150,
        weight: 2,
      },
      {
        key: 'totale',
        header: 'Importo / Versato',
        align: 'end',
        cell: (b) => {
          const versato = b.importo_pagato_centesimi ?? 0;
          return (
            <View style={styles.cellaImpilataDestra}>
              <Text style={styles.importoCella} numberOfLines={1}>
                {formattaCentsItaliano(b.totale_centesimi, true)}
              </Text>
              {versato > 0 && versato < b.totale_centesimi ? (
                <Text style={styles.testoSecondario} numberOfLines={1}>
                  Versato {formattaCentsItaliano(versato, true)}
                </Text>
              ) : null}
            </View>
          );
        },
        minWidth: 150,
        weight: 2,
      },
    ];
  }, [risolviDestinatarioBollettino]);

  // 4. Colonne Morosità & Recupero (Scadenziario art. 1129 + Debitori art. 63 disp. att. c.c.)
  const colonneScadenziario: readonly DataColumn<VoceScadenziarioRecuperoRow>[] = useMemo(
    () => [
      {
        key: 'unita',
        header: 'Unità / Esigibilità',
        cell: (s) => (
          <View style={styles.cellaImpilata}>
            <Text style={styles.testoEvidenza}>
              {mappaUnitaLabel.get(s.record.unita_id) ?? `Unità ${s.record.unita_id.slice(0, 8)}`}
            </Text>
            <Text style={styles.testoSecondario}>
              Esigibile dal {formattaDataItaliana(s.record.data_esigibilita)}
            </Text>
          </View>
        ),
        mobile: 'title',
        minWidth: 180,
        weight: 2,
      },
      {
        key: 'scadenza180',
        header: 'Termine 6 Mesi (Art. 1129)',
        cell: (s) => {
          const ggResidui = s.valutazione.giorniMancantiAlLimite ?? 0;
          return (
            <View style={styles.cellaImpilata}>
              <Text style={styles.testoPrimario}>
                {formattaDataItaliana(s.valutazione.data_limite_azione)}
              </Text>
              <Badge
                status={
                  s.valutazione.isTermineScaduto
                    ? 'scaduto'
                    : s.valutazione.alertScattati.length > 0
                      ? 'warning'
                      : 'info'
                }
                label={
                  ggResidui < 0
                    ? `Scaduto da ${Math.abs(ggResidui)}gg`
                    : `${ggResidui}gg residui`
                }
              />
            </View>
          );
        },
        minWidth: 180,
        weight: 2,
      },
      {
        key: 'stato',
        header: 'Stato Procedura',
        cell: (s) => {
          const st = badgeStatoRecupero(s.record.stato);
          return <Badge status={st.status} label={st.label} />;
        },
        mobile: 'status',
        minWidth: 150,
        weight: 2,
      },
      {
        key: 'importo',
        header: 'Credito Esigibile',
        align: 'end',
        cell: (s) => (
          <Text style={styles.importoCella} numberOfLines={1}>
            {formattaCentsItaliano(s.record.importo_esigibile_centesimi, true)}
          </Text>
        ),
        minWidth: 140,
        weight: 2,
      },
    ],
    [mappaUnitaLabel],
  );

  const colonneDebitori: readonly DataColumn<RiepilogoMorositaSoggetto>[] = useMemo(
    () => [
      {
        key: 'debitore',
        header: 'Debitore e Unità',
        cell: (d) => {
          const primaUnita = d.unitaIds[0];
          const labelUnita = primaUnita ? mappaUnitaLabel.get(primaUnita) : null;
          return (
            <View style={styles.cellaImpilata}>
              <Text style={styles.testoEvidenza}>{d.nomeSoggetto}</Text>
              <Text style={styles.testoSecondario}>
                {labelUnita ?? `${d.unitaIds.length} unità associate`}
              </Text>
            </View>
          );
        },
        mobile: 'title',
        minWidth: 200,
        weight: 3,
      },
      {
        key: 'solidarieta',
        header: 'Solidarietà Subentro (Art. 63 c. 4)',
        cell: (d) => {
          const posInSolido = (analisiMorosita?.posizioniDettaglio ?? []).find(
            (p) =>
              (p.soggettoId === d.soggettoId || p.utenteId === d.utenteId) &&
              Boolean(p.obbligatoInSolidoUtenteId || p.nomeObbligatoInSolido),
          );
          return posInSolido ? (
            <View style={styles.cellaImpilata}>
              <Badge status="warning" label="Solidarietà biennale attiva" />
              <Text style={styles.testoSecondario}>
                In solido: {posInSolido.nomeObbligatoInSolido ?? 'Cedente / Subentrante'}
              </Text>
            </View>
          ) : (
            <Badge status="neutral" label="Debitore esclusivo" />
          );
        },
        mobile: 'status',
        minWidth: 200,
        weight: 3,
      },
      {
        key: 'anzianita',
        header: 'Anzianità Max',
        cell: (d) => `${d.anzianitaMassimaGiorni} giorni`,
        minWidth: 130,
        weight: 2,
      },
      {
        key: 'creditiAperti',
        header: 'Posizioni',
        align: 'end',
        cell: (d) => `${d.numeroCreditiAperti} rate`,
        minWidth: 110,
        weight: 1,
      },
      {
        key: 'scaduto',
        header: 'Morosità Esigibile',
        align: 'end',
        cell: (d) => (
          <Text style={[styles.importoCella, styles.importoUscita]} numberOfLines={1}>
            {formattaCentsItaliano(d.totaleEsigibileCent, true)}
          </Text>
        ),
        minWidth: 150,
        weight: 2,
      },
    ],
    [analisiMorosita?.posizioniDettaglio, mappaUnitaLabel],
  );

  // 5. Colonne Rendiconto & Conguagli Unità
  const colonneConguagli: readonly DataColumn<IConguaglioUnita>[] = useMemo(
    () => [
      {
        key: 'unita',
        header: 'Unità e Periodo Titolarità',
        cell: (c) => (
          <View style={styles.cellaImpilata}>
            <Text style={styles.testoEvidenza}>
              {mappaUnitaLabel.get(c.unita_id) ?? `Unità ${c.unita_id.slice(0, 8)}`}
            </Text>
            <Text style={styles.testoSecondario}>
              {formattaDataItaliana(c.periodo_da)} — {formattaDataItaliana(c.periodo_a)}
            </Text>
          </View>
        ),
        mobile: 'title',
        minWidth: 200,
        weight: 3,
      },
      {
        key: 'consuntivo',
        header: 'Quota Consuntivo',
        align: 'end',
        cell: (c) => (
          <Text style={styles.importoCella} numberOfLines={1}>
            {formattaCentsItaliano(c.quota_consuntivo_centesimi, true)}
          </Text>
        ),
        minWidth: 140,
        weight: 2,
      },
      {
        key: 'versato',
        header: 'Rate Versate',
        align: 'end',
        cell: (c) => (
          <Text style={styles.importoCella} numberOfLines={1}>
            {formattaCentsItaliano(c.rate_versate_centesimi, true)}
          </Text>
        ),
        minWidth: 140,
        weight: 2,
      },
      {
        key: 'saldo',
        header: 'Saldo Conguaglio',
        align: 'end',
        cell: (c) => {
          const cent = c.saldo_conguaglio_centesimi;
          return (
            <Text
              style={[
                styles.importoCella,
                cent > 0 ? styles.importoUscita : cent < 0 ? styles.importoEntrata : undefined,
              ]}
              numberOfLines={1}
            >
              {cent > 0
                ? `Debito ${formattaCentsItaliano(cent, true)}`
                : cent < 0
                  ? `Credito ${formattaCentsItaliano(Math.abs(cent), true)}`
                  : formattaCentsItaliano(0, true)}
            </Text>
          );
        },
        minWidth: 160,
        weight: 2,
      },
      {
        key: 'stato',
        header: 'Regolazione',
        cell: (c) => (
          <Badge
            status={
              c.modalita_regolazione && c.modalita_regolazione !== 'DA_REGOLARE'
                ? 'completato'
                : c.saldo_conguaglio_centesimi === 0
                  ? 'neutral'
                  : 'da-pagare'
            }
            label={
              c.modalita_regolazione === 'COMPENSATO_RATA'
                ? 'Compensato su 1ª rata'
                : c.modalita_regolazione === 'RIMBORSATO'
                  ? 'Rimborsato'
                  : c.modalita_regolazione === 'RIPORTATO_NUOVO_ESERCIZIO'
                    ? 'Riportato nuovo es.'
                    : c.saldo_conguaglio_centesimi === 0
                      ? 'In pareggio'
                      : 'Da regolare'
            }
          />
        ),
        mobile: 'status',
        minWidth: 150,
        weight: 2,
      },
    ],
    [mappaUnitaLabel],
  );

  // ============================================================================
  // DEFINIZIONE DELLE 5 SCHEDE (TABS)
  // ============================================================================

  const schedeContabilita: readonly TabItem[] = useMemo(
    () => [
      {
        key: 'registro',
        label: 'Registro',
        icon: 'file-text',
        content: (
          <Card
            title="Registro Cronologico di Contabilità (Art. 1130 n. 7 c.c.)"
            action={{
              label: 'Espandi',
              icon: 'external-link',
              onPress: () => setRegistroEspanso(true),
              accessibilityHint: 'Apre il registro a pagina intera, in forma sintetica',
            }}
          >
            <View style={styles.barraFiltri}>
              <View style={styles.barraAzioniLista}>
                <View style={styles.campoRicercaFlessibile}>
                  <SearchBar
                    label="Cerca nel registro contabile"
                    placeholder="Cerca per descrizione, fattura, delibera o progressivo..."
                    value={ricercaRegistro}
                    onChangeText={setRicercaRegistro}
                  />
                </View>
                <Button
                  variant="secondary"
                  icon="download"
                  label="Esporta CSV"
                  onPress={handleEsportaRegistroCsv}
                />
              </View>
              <View style={styles.rigaDateFiltro}>
                <View style={styles.colFiltroData}>
                  <DatePicker
                    label="Dal giorno"
                    value={daIso(filtroDataDa)}
                    onChange={(data) => setFiltroDataDa(aIso(data))}
                  />
                </View>
                <View style={styles.colFiltroData}>
                  <DatePicker
                    label="Al giorno"
                    value={daIso(filtroDataA)}
                    onChange={(data) => setFiltroDataA(aIso(data))}
                  />
                </View>
              </View>
              {filtroDataDa && filtroDataA && filtroDataDa > filtroDataA ? (
                <Alert
                  tone="warning"
                  title="Intervallo date invertito"
                  message="La data iniziale è successiva alla data finale. Nessun movimento può rientrare in questo intervallo."
                />
              ) : null}
              <FilterChips
                label="Filtra movimenti per tipologia"
                allLabel="Tutti i movimenti"
                multiple
                options={OPZIONI_FILTRO_REGISTRO}
                value={filtroChipRegistro}
                onChange={setFiltroChipRegistro}
              />
            </View>

            <ResponsiveDataView<RigaRegistroContabileView>
              label="Movimenti del registro cronologico di contabilità"
              columns={colonneRegistro}
              rows={righeRegistroFiltrate}
              getRowKey={(r) => r.movimento.id}
              onRowPress={(r) => void apriDettaglioMovimento(r)}
              getRowLabel={(r) =>
                `Movimento #${r.movimento.numero_progressivo ?? ''} ${r.movimento.descrizione}`
              }
              empty={{
                title: 'Nessun movimento registrato',
                description:
                  'Non ci sono scritture contabili per i filtri selezionati. Usa il pulsante "Nuova spesa" in alto per registrare un movimento.',
              }}
            />
          </Card>
        ),
      },
      {
        key: 'preventivi',
        label: 'Preventivi e Rate',
        icon: 'calculator',
        content: (
          <View style={styles.sezioneImpilata}>
            <Card
              title="Preventivi di Spesa e Versioni"
              action={{
                label: 'Nuovo preventivo',
                icon: 'plus',
                onPress: apriModaleNuovoPreventivo,
              }}
            >
              <ResponsiveDataView<IPreventivo>
                label="Elenco preventivi dell'esercizio"
                columns={colonnePreventivi}
                rows={preventivi}
                getRowKey={(p) => p.id}
                onRowPress={(p) => {
                  setDettaglio({ tipo: 'preventivo', preventivo: p });
                  setModaleAttiva('dettaglio-generico');
                }}
                getRowLabel={(p) => `Preventivo versione ${p.versione}`}
                empty={{
                  title: 'Nessun preventivo presente',
                  description:
                    'Redigi il preventivo annuale per ripartire le quote tra le unità e pianificare le rate.',
                }}
              />
            </Card>

            <Card
              title="Piano Rate e Scadenze"
              action={{
                label: 'Emetti rate',
                icon: 'calendar-plus',
                onPress: apriModaleEmettiRate,
              }}
            >
              <ResponsiveDataView<IRataTestata>
                label="Piano rate e scadenze dell'esercizio"
                columns={colonneRateTestata}
                rows={rateTestate}
                getRowKey={(t) => t.id}
                onRowPress={(t) => {
                  setDettaglio({ tipo: 'rata', rata: t });
                  setModaleAttiva('dettaglio-generico');
                }}
                getRowLabel={(t) => t.descrizione}
                empty={{
                  title: 'Nessuna rata emessa',
                  description:
                    'Genera il piano rateale a partire dal preventivo approvato o in acconto provvisorio.',
                }}
              />
            </Card>
          </View>
        ),
      },
      {
        key: 'bollettini',
        label: 'Bollettini e Incassi',
        icon: 'receipt',
        content: (
          <Card
            title="Bollettini di Pagamento e Riconciliazione Incassi"
            action={{
              label: 'Registra incasso',
              icon: 'plus',
              onPress: () => apriModaleRegistraIncasso(),
            }}
          >
            <View style={styles.barraFiltri}>
              <View style={styles.barraAzioniLista}>
                <View style={styles.campoRicercaFlessibile}>
                  <SearchBar
                    label="Cerca bollettino"
                    placeholder="Cerca per destinatario, numero avviso o causale..."
                    value={ricercaBollettini}
                    onChangeText={setRicercaBollettini}
                  />
                </View>
                {bollettiniInBozzaOVerificati.length > 0 ? (
                  <Button
                    variant="primary"
                    icon="check"
                    label={`Emetti tutte le bozze (${bollettiniInBozzaOVerificati.length})`}
                    onPress={() => setConfermaEmettiTuttiAperto(true)}
                  />
                ) : null}
                <Button
                  variant="secondary"
                  icon="download"
                  label="Esporta CSV"
                  onPress={handleEsportaBollettiniCsv}
                />
              </View>
              <FilterChips
                label="Filtra bollettini per stato"
                allLabel="Tutti gli avvisi"
                multiple
                options={OPZIONI_FILTRO_BOLLETTINI}
                value={filtroStatoBollettini}
                onChange={setFiltroStatoBollettini}
              />
            </View>

            <ResponsiveDataView<IBollettino>
              label="Elenco bollettini emessi e in bozza"
              columns={colonneBollettini}
              rows={bollettiniFiltrati}
              getRowKey={(b) => b.id}
              getRowLabel={(b) =>
                `Bollettino ${b.numero_progressivo}/${b.anno} - ${risolviDestinatarioBollettino(b)}`
              }
              onRowPress={(b) => void apriDettaglioBollettino(b)}
              empty={{
                title: 'Nessun bollettino disponibile',
                description:
                  'I bollettini vengono generati automaticamente con l’emissione del piano rate oppure registrati tramite incasso manuale.',
              }}
            />
          </Card>
        ),
      },
      {
        key: 'morosita',
        label: 'Morosità',
        icon: 'alert-triangle',
        content: (
          <View style={styles.sezioneImpilata}>
            {kpiContabili.alertCritici180gg > 0 ? (
              <Alert
                tone="warning"
                persistent
                title="Scadenza recupero forzoso ex art. 1129 c. 9 c.c."
                message={`Sono presenti ${kpiContabili.alertCritici180gg} posizioni prossime o oltre il termine di 6 mesi (180 giorni) dall'esigibilità senza dispensa assembleare.`}
              />
            ) : (
              <Alert
                tone="info"
                title="Monitoraggio Art. 1129 c. 9 c.c. e Solidarietà Subentro Art. 63 disp. att. c.c."
                message="L'amministratore è tenuto ad agire per la riscossione forzosa entro 6 mesi dalla chiusura dell'esercizio o dall'esigibilità della rata, salvo espressa dispensa assembleare."
              />
            )}

            <Card title="Scadenziario Recupero Crediti (Termine 180 giorni)">
              <ResponsiveDataView<VoceScadenziarioRecuperoRow>
                label="Scadenziario recupero crediti ex art. 1129 c. 9 c.c."
                columns={colonneScadenziario}
                rows={scadenziarioRecupero}
                getRowKey={(s) => s.record.id}
                onRowPress={(s) => {
                  setDettaglio({ tipo: 'recupero', voce: s });
                  setModaleAttiva('dettaglio-generico');
                }}
                getRowLabel={(s) =>
                  `Recupero credito unità ${mappaUnitaLabel.get(s.record.unita_id) ?? s.record.unita_id}`
                }
                empty={{
                  title: 'Nessuna posizione nello scadenziario',
                  description:
                    'Non risultano pratiche di recupero forzoso aperte o in scadenza per questo esercizio.',
                }}
              />
            </Card>

            <Card
              title="Prospetto Debitori e Solidarietà nel Subentro (Art. 63 c. 4 disp. att. c.c.)"
              action={{
                label: 'Esporta CSV',
                icon: 'download',
                onPress: handleEsportaDebitoriCsv,
              }}
            >
              <ResponsiveDataView<RiepilogoMorositaSoggetto>
                label="Prospetto debitori morosi con solidarietà subentro"
                columns={colonneDebitori}
                rows={(analisiMorosita?.perSoggetto ?? []).filter((s) => s.totaleEsigibileCent > 0)}
                getRowKey={(d) => d.soggettoKey}
                onRowPress={(d) => {
                  setDettaglio({ tipo: 'debitore', debitore: d });
                  setModaleAttiva('dettaglio-generico');
                }}
                getRowLabel={(d) =>
                  `${d.nomeSoggetto} - ${formattaCentsItaliano(d.totaleEsigibileCent, true)}`
                }
                empty={{
                  title: 'Nessuna morosità scaduta rilevata',
                  description:
                    'Tutti i condòmini risultano in regola con le quote scadute dell’esercizio selezionato.',
                }}
              />
            </Card>
          </View>
        ),
      },
      {
        key: 'rendiconto',
        label: 'Rendiconto',
        icon: 'check-square',
        content: (
          <View style={styles.sezioneImpilata}>
            <Card
              title="Fascicolo del Rendiconto Condominiale (Art. 1130-bis c.c.)"
              action={{
                label: 'Ricalcola rendiconto e conguagli',
                icon: 'refresh-cw',
                onPress: () => handleRedigiRendicontoEConguagli(),
                loading: ricalcoloInCorso,
                disabled: ricalcoloInCorso,
              }}
            >
              <View style={styles.grigliaDocumentiRendiconto}>
                <View style={styles.boxDocRendiconto}>
                  <View style={styles.rigaIntestazioneDoc}>
                    <Text style={styles.testoEvidenza}>1. Registro di Contabilità</Text>
                    <Badge
                      status={statoDocumentiRendiconto.registroCompleto ? 'completato' : 'warning'}
                      label={statoDocumentiRendiconto.registroCompleto ? 'Completo' : 'Da completare'}
                    />
                  </View>
                  <Text style={styles.testoSecondario}>
                    Entrate: {formattaCentsItaliano(kpiContabili.totaleEntrateCent, true)} · Uscite:{' '}
                    {formattaCentsItaliano(kpiContabili.totaleUsciteCent, true)}
                  </Text>
                </View>

                <View style={styles.boxDocRendiconto}>
                  <View style={styles.rigaIntestazioneDoc}>
                    <Text style={styles.testoEvidenza}>2. Riepilogo Finanziario</Text>
                    <Badge
                      status={statoDocumentiRendiconto.riepilogoQuadrato ? 'completato' : 'warning'}
                      label={statoDocumentiRendiconto.riepilogoQuadrato ? 'Quadrato' : 'In verifica'}
                    />
                  </View>
                  <Text style={styles.testoSecondario}>
                    Saldo finale cassa/c.c.: {formattaCentsItaliano(kpiContabili.saldoCassaCent, true)}
                  </Text>
                </View>

                <View style={styles.boxDocRendiconto}>
                  <View style={styles.rigaIntestazioneDoc}>
                    <Text style={styles.testoEvidenza}>3. Nota Sintetica Esplicativa</Text>
                    <Badge
                      status={statoDocumentiRendiconto.notaPresente ? 'completato' : 'warning'}
                      label={statoDocumentiRendiconto.notaPresente ? 'Redatta' : 'Mancante'}
                    />
                  </View>
                  <Text style={styles.testoSecondario}>
                    Stato fascicolo:{' '}
                    {statoDocumentiRendiconto.completezza.completo
                      ? 'Pronto per approvazione assembleare'
                      : 'In preparazione (3 documenti inscindibili)'}
                  </Text>
                </View>
              </View>

              <Textarea
                label="Nota sintetica esplicativa della gestione (Art. 1130-bis c.c.)"
                placeholder="Descrivi l'andamento della gestione, i rapporti in corso, le questioni pendenti e le variazioni rispetto al preventivo..."
                value={notaSinteticaInput}
                onChangeText={setNotaSinteticaInput}
              />

              <View style={styles.rigaAzioniRapideBollettino}>
                <Button
                  variant="primary"
                  icon="file-text"
                  label="Stampa / Esporta PDF Generale"
                  onPress={() => void handleEsportaPdfGenerale('stampa')}
                  loading={pdfOperazioneInCorso}
                  disabled={pdfOperazioneInCorso || !esercizioAttivo}
                />
                <Button
                  variant="secondary"
                  icon="download"
                  label="Scarica file PDF"
                  onPress={() => void handleEsportaPdfGenerale('download')}
                  disabled={pdfOperazioneInCorso || !esercizioAttivo}
                />
                <Button
                  variant="secondary"
                  icon="upload"
                  label="Pubblica in Documenti"
                  onPress={() => setConfermaPubblicaRendicontoAperto(true)}
                  disabled={pdfOperazioneInCorso || !esercizioAttivo}
                />
              </View>
            </Card>

            <Card title="Estratto Conto Individuale (Singolo Condòmino)">
              <Text style={styles.testoSecondario}>
                Genera il PDF multi-pagina con i soli conti di una singola unità oppure invialo in
                modo riservato esclusivamente a quel condòmino (inaccessibile agli altri).
              </Text>
              <Select
                label="Seleziona unità / condòmino destinatario"
                value={pdfUnitaSelezionataId}
                options={opzioniUnitaEstrattoPdf}
                onChange={setPdfUnitaSelezionataId}
                placeholder="Seleziona unità immobiliare"
              />
              <View style={styles.rigaAzioniRapideBollettino}>
                <Button
                  variant="secondary"
                  icon="file-text"
                  label="Esporta PDF condòmino"
                  onPress={() => void handleEsportaPdfCondomino('stampa')}
                  loading={pdfOperazioneInCorso}
                  disabled={pdfOperazioneInCorso || !pdfUnitaSelezionataId || !esercizioAttivo}
                />
                <Button
                  variant="secondary"
                  icon="download"
                  label="Scarica PDF condòmino"
                  onPress={() => void handleEsportaPdfCondomino('download')}
                  disabled={pdfOperazioneInCorso || !pdfUnitaSelezionataId || !esercizioAttivo}
                />
                <Button
                  variant="primary"
                  icon="lock"
                  label="Invia solo a questo condòmino"
                  onPress={() => void apriModaleInviaEstrattoCondomino()}
                  disabled={pdfOperazioneInCorso || !pdfUnitaSelezionataId || !esercizioAttivo}
                />
              </View>
            </Card>

            <Card title="Fondi Speciali e Accantonamenti (Art. 1135 c.c.)">
              {fondi.length === 0 ? (
                <EmptyState
                  icon="piggy-bank"
                  title="Nessun fondo speciale attivo"
                  description="I fondi accantonati (fondo cassa, lavori straordinari, TFR) appariranno qui con il relativo saldo aggiornato."
                />
              ) : (
                <View style={styles.grigliaDocumentiRendiconto}>
                  {fondi.map((f) => (
                    <View key={f.fondo.id} style={styles.boxDocRendiconto}>
                      <View style={styles.rigaIntestazioneDoc}>
                        <Text style={styles.testoEvidenza}>{f.fondo.nome}</Text>
                        <Badge
                          status={f.fondo.stato === 'CHIUSO' ? 'chiuso' : 'aperto'}
                          label={f.fondo.stato === 'CHIUSO' ? 'Chiuso' : 'Attivo'}
                        />
                      </View>
                      <Text style={styles.importoCella}>
                        {formattaCentsItaliano(f.fondo.saldo_attuale_centesimi ?? 0, true)}
                      </Text>
                      <Text style={styles.testoSecondario}>
                        Tipologia: {f.fondo.tipo}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </Card>

            <Card title="Prospetto Conguagli per Unità Immobiliare">
              <ResponsiveDataView<IConguaglioUnita>
                label="Prospetto conguagli per unità immobiliare"
                columns={colonneConguagli}
                rows={conguagli}
                getRowKey={(c) => c.id}
                onRowPress={(c) => {
                  setDettaglio({ tipo: 'conguaglio', conguaglio: c });
                  setModaleAttiva('dettaglio-generico');
                }}
                getRowLabel={(c) =>
                  `Conguaglio ${mappaUnitaLabel.get(c.unita_id) ?? c.unita_id}: ${formattaCentsItaliano(c.saldo_conguaglio_centesimi, true)}`
                }
                empty={{
                  title: 'Conguagli non ancora elaborati',
                  description:
                    'Premi "Ricalcola rendiconto e conguagli" per determinare la differenza tra quota a consuntivo e rate versate per ogni unità.',
                  action: {
                    label: 'Calcola conguagli ora',
                    onPress: () => void handleRedigiRendicontoEConguagli(),
                  },
                }}
              />
            </Card>
          </View>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      analisiMorosita?.perSoggetto,
      bollettiniFiltrati,
      bollettiniInBozzaOVerificati.length,
      colonneBollettini,
      colonneConguagli,
      colonneDebitori,
      colonnePreventivi,
      colonneRateTestata,
      colonneRegistro,
      colonneScadenziario,
      conguagli,
      filtroChipRegistro,
      filtroDataA,
      filtroDataDa,
      filtroStatoBollettini,
      fondi,
      kpiContabili,
      mappaUnitaLabel,
      notaSinteticaInput,
      opzioniUnitaEstrattoPdf,
      pdfOperazioneInCorso,
      pdfUnitaSelezionataId,
      preventivi,
      rateTestate,
      ricalcoloInCorso,
      ricercaBollettini,
      ricercaRegistro,
      righeRegistroFiltrate,
      risolviDestinatarioBollettino,
      scadenziarioRecupero,
      statoDocumentiRendiconto,
    ],
  );

  // Contenuto della modale "Dettaglio" aperta dal tocco su una riga di qualsiasi tabella
  const contenutoDettaglio = ((): {
    titolo: string;
    descrizione: string;
    campi: { etichetta: string; valore: string }[];
    azioni: { label: string; icon: 'rotate-ccw' | 'check' | 'alert-triangle' | 'pencil' | 'mail' | 'external-link' | 'file-text' | 'lock' | 'download'; onPress: () => void | Promise<unknown> }[];
  } => {
    const vuoto = { titolo: 'Dettaglio', descrizione: '', campi: [], azioni: [] };
    if (!dettaglio) return vuoto;
    const chiudiEEsegui = (fn: () => void | Promise<unknown>) => () => {
      setModaleAttiva(null);
      return fn();
    };
    switch (dettaglio.tipo) {
      case 'movimento': {
        const { movimento: m, giustificativo } = dettaglio.riga;
        const cent = m.importo_centesimi ?? Math.round(Number(m.importo ?? 0) * 100);
        const azioni: {
          label: string;
          icon: 'rotate-ccw' | 'check' | 'alert-triangle' | 'pencil' | 'mail' | 'external-link';
          onPress: () => void | Promise<unknown>;
        }[] = [];
        if (m.doc_allegato_id) {
          azioni.push({
            label: 'Apri giustificativo',
            icon: 'external-link',
            onPress: () => apriGiustificativoMovimento(m.doc_allegato_id as string),
          });
        }
        if (!m.storno_di_id && m.stato_spesa !== 'STORNATA') {
          azioni.push({
            label: 'Modifica / Allega file',
            icon: 'pencil',
            onPress: () => apriModaleModificaMovimento(dettaglio.riga),
          });
          azioni.push({
            label: 'Storna movimento',
            icon: 'rotate-ccw',
            onPress: () => apriModaleStorno(dettaglio.riga),
          });
        }
        return {
          titolo: `Movimento #${m.numero_progressivo ?? '—'}`,
          descrizione: m.descrizione ?? 'Scrittura del registro cronologico di contabilità.',
          campi: [
            { etichetta: 'Numero', valore: `#${m.numero_progressivo ?? '—'}` },
            { etichetta: 'Data', valore: formattaDataItaliana(m.data) },
            {
              etichetta: 'Natura',
              valore: m.storno_di_id
                ? 'Storno'
                : m.tag_spesa === 'STRAORDINARIA'
                  ? 'Straordinaria'
                  : 'Ordinaria',
            },
            {
              etichetta: 'Importo',
              valore: `${m.segno === '+' ? '+ ' : '- '}${formattaCentsItaliano(cent, true)}`,
            },
            { etichetta: 'Fattura', valore: m.numero_fattura ?? '—' },
            { etichetta: 'Giustificativo', valore: giustificativo.spesaCompleta ? 'Allegato presente' : 'Senza allegato' },
          ],
          azioni,
        };
      }
      case 'preventivo': {
        const p = dettaglio.preventivo;
        return {
          titolo: `Preventivo v.${p.versione}`,
          descrizione: 'Dettaglio del preventivo di spesa.',
          campi: [
            { etichetta: 'Stato', valore: badgeStatoPreventivo(p.stato).label },
            { etichetta: 'Totale previsto', valore: formattaCentsItaliano(p.totale_previsto_centesimi, true) },
            { etichetta: 'Delibera', valore: p.delibera_approvazione ?? 'In attesa di approvazione assembleare' },
            {
              etichetta: 'Data approvazione',
              valore: p.data_approvazione ? formattaDataItaliana(p.data_approvazione) : '—',
            },
            { etichetta: 'Creato il', valore: formattaDataItaliana(p.created_at.slice(0, 10)) },
          ],
          azioni:
            p.stato === 'BOZZA'
              ? [
                  {
                    label: 'Approva preventivo',
                    icon: 'check',
                    onPress: () => apriModaleApprovaPreventivo(p),
                  },
                ]
              : [],
        };
      }
      case 'rata': {
        const t = dettaglio.rata;
        const cent = rateDettagli
          .filter((d) => d.rata_testata_id === t.id)
          .reduce(
            (acc, d) =>
              acc + (d.importo_dovuto_centesimi ?? Math.round(Number(d.importo_dovuto ?? 0) * 100)),
            0,
          );
        return {
          titolo: t.numero_rata ? `Rata #${t.numero_rata}` : 'Rata',
          descrizione: t.descrizione,
          campi: [
            { etichetta: 'Scadenza', valore: formattaDataItaliana(t.data_scadenza) },
            { etichetta: 'Stato', valore: t.pubblicata ? 'Pubblicata' : 'In bozza' },
            { etichetta: 'Importo rata', valore: formattaCentsItaliano(cent, true) },
            {
              etichetta: 'Emissione',
              valore: t.emessa_con_override ? 'In acconto provvisorio' : 'Ordinaria',
            },
          ],
          azioni: [],
        };
      }
      case 'recupero': {
        const s = dettaglio.voce;
        const gg = s.valutazione.giorniMancantiAlLimite ?? 0;
        const azioni: {
          label: string;
          icon: 'rotate-ccw' | 'check' | 'alert-triangle' | 'pencil' | 'mail' | 'external-link';
          onPress: () => void | Promise<unknown>;
        }[] = [];
        if (s.record.stato === 'DA_AVVIARE') {
          azioni.push({
            label: 'Avvia recupero',
            icon: 'alert-triangle',
            onPress: chiudiEEsegui(() => handleAggiornaStatoRecupero(s, 'AVVIATO')),
          });
        } else if (s.record.stato !== 'CHIUSO') {
          azioni.push({
            label: 'Chiudi pratica',
            icon: 'check',
            onPress: chiudiEEsegui(() => handleAggiornaStatoRecupero(s, 'CHIUSO')),
          });
        }
        return {
          titolo: 'Recupero crediti',
          descrizione:
            mappaUnitaLabel.get(s.record.unita_id) ?? `Unità ${s.record.unita_id.slice(0, 8)}`,
          campi: [
            { etichetta: 'Esigibile dal', valore: formattaDataItaliana(s.record.data_esigibilita) },
            {
              etichetta: 'Termine 6 mesi',
              valore: `${formattaDataItaliana(s.valutazione.data_limite_azione)} (${
                gg < 0 ? `scaduto da ${Math.abs(gg)}gg` : `${gg}gg residui`
              })`,
            },
            { etichetta: 'Stato procedura', valore: badgeStatoRecupero(s.record.stato).label },
            {
              etichetta: 'Credito esigibile',
              valore: formattaCentsItaliano(s.record.importo_esigibile_centesimi, true),
            },
          ],
          azioni,
        };
      }
      case 'debitore': {
        const d = dettaglio.debitore;
        const unita = d.unitaIds.map((id) => mappaUnitaLabel.get(id) ?? id.slice(0, 8)).join(', ');
        return {
          titolo: d.nomeSoggetto,
          descrizione: 'Posizione debitoria del soggetto.',
          campi: [
            { etichetta: 'Unità', valore: unita || '—' },
            { etichetta: 'Anzianità massima', valore: `${d.anzianitaMassimaGiorni} giorni` },
            { etichetta: 'Posizioni aperte', valore: `${d.numeroCreditiAperti} rate` },
            { etichetta: 'Morosità esigibile', valore: formattaCentsItaliano(d.totaleEsigibileCent, true) },
          ],
          azioni: d.unitaIds[0]
            ? [
                {
                  label: 'Invia sollecito',
                  icon: 'mail',
                  onPress: () => handleInviaSollecitoDebitore(d),
                },
                {
                  label: 'Registra incasso',
                  icon: 'check',
                  onPress: () => {
                    setModaleAttiva(null);
                    apriModaleRegistraIncasso({
                      unitaId: d.unitaIds[0],
                      importoCent: d.totaleEsigibileCent,
                    });
                  },
                },
              ]
            : [],
        };
      }
      case 'conguaglio': {
        const c = dettaglio.conguaglio;
        return {
          titolo: 'Conguaglio unità',
          descrizione:
            mappaUnitaLabel.get(c.unita_id) ?? `Unità ${c.unita_id.slice(0, 8)}`,
          campi: [
            {
              etichetta: 'Periodo titolarità',
              valore: `${formattaDataItaliana(c.periodo_da)} — ${formattaDataItaliana(c.periodo_a)}`,
            },
            { etichetta: 'Quota consuntivo', valore: formattaCentsItaliano(c.quota_consuntivo_centesimi, true) },
            { etichetta: 'Rate versate', valore: formattaCentsItaliano(c.rate_versate_centesimi, true) },
            {
              etichetta: 'Saldo conguaglio',
              valore:
                c.saldo_conguaglio_centesimi > 0
                  ? `Debito ${formattaCentsItaliano(c.saldo_conguaglio_centesimi, true)}`
                  : c.saldo_conguaglio_centesimi < 0
                    ? `Credito ${formattaCentsItaliano(Math.abs(c.saldo_conguaglio_centesimi), true)}`
                    : formattaCentsItaliano(0, true),
            },
          ],
          azioni: [
            {
              label: 'Esporta PDF condòmino',
              icon: 'file-text',
              onPress: chiudiEEsegui(() => handleEsportaPdfCondomino('stampa', c.unita_id)),
            },
            {
              label: 'Invia solo al condòmino',
              icon: 'lock',
              onPress: chiudiEEsegui(() => apriModaleInviaEstrattoCondomino(c.unita_id)),
            },
          ],
        };
      }
    }
  })();

  const { isMobile, isTablet } = useBreakpoint();
  const kpiInUnaRiga = !isMobile && !isTablet;
  const statoEsBadge = badgeStatoEsercizio(esercizioAttivo);

  const passiEsercizio = useMemo(
    () => [
      {
        key: 'preventivo',
        label: '1. Preventivo',
        fatto: preventivi.length > 0,
        onPress: () => {
          setSchedaAttiva('preventivi');
          if (preventivi.length === 0) apriModaleNuovoPreventivo();
        },
      },
      {
        key: 'approva',
        label: '2. Approva',
        fatto: preventivi.some((p) => p.stato === 'APPROVATO'),
        onPress: () => setSchedaAttiva('preventivi'),
      },
      {
        key: 'rate',
        label: '3. Piano rate',
        fatto: rateTestate.length > 0,
        onPress: () => {
          setSchedaAttiva('preventivi');
          if (rateTestate.length === 0 && preventivi.length > 0) apriModaleEmettiRate();
        },
      },
      {
        key: 'bollettini',
        label: '4. Bollettini',
        fatto: bollettini.some((b) => b.stato === 'EMESSO' || b.stato === 'PARZIALMENTE_PAGATO' || b.stato === 'PAGATO'),
        onPress: () => setSchedaAttiva('bollettini'),
      },
      {
        key: 'spese',
        label: '5. Spese',
        fatto: registro.some((r) => r.movimento.segno === '-'),
        onPress: () => setSchedaAttiva('registro'),
      },
      {
        key: 'rendiconto',
        label: '6. Rendiconto',
        fatto: Boolean(esercizioAttivo?.riepilogo_finanziario_json) && conguagli.length > 0,
        onPress: () => setSchedaAttiva('rendiconto'),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bollettini, conguagli.length, esercizioAttivo?.riepilogo_finanziario_json, preventivi, rateTestate.length, registro],
  );

  return (
    <View style={styles.pagina}>
      {registroEspanso ? (
        <RegistroEspanso
          righe={righeRegistroFiltrate}
          totale={registro.length}
          ricerca={ricercaRegistro}
          onRicerca={setRicercaRegistro}
          onIndietro={() => setRegistroEspanso(false)}
          onDettaglio={(r) => void apriDettaglioMovimento(r)}
          onStorna={apriModaleStorno}
          onModifica={apriModaleModificaMovimento}
          onNuovaSpesa={apriModaleRegistraSpesa}
        />
      ) : (
      <>
      {/* 1. PageHeader istituzionale */}
      <PageHeader
        breadcrumbs={breadcrumbs}
        title="Contabilità e Bilanci"
        subtitle={
          condominio
            ? `${condominio.nome} — Visione unica su cassa, rate, spese, morosità e rendiconto.`
            : 'Gestione patrimoniale, registro cronologico, bollettini e rendiconto.'
        }
        secondaryAction={
          esercizioAttivo
            ? {
                label: 'Emetti rate',
                icon: 'calculator',
                onPress: apriModaleEmettiRate,
              }
            : undefined
        }
        action={
          esercizioAttivo
            ? {
                label: 'Nuova spesa',
                icon: 'plus',
                onPress: apriModaleRegistraSpesa,
              }
            : {
                label: 'Apri esercizio',
                icon: 'plus',
                onPress: apriModaleApriEsercizio,
              }
        }
      />

      {/* Barra compatta Esercizio Contabile + Percorso guidato */}
      {opzioniEsercizi.length > 0 ? (
        <Card style={styles.cardSelettoreEsercizio}>
          <View style={styles.rigaEsercizio}>
            <View style={styles.badgeIconaTitolo}>
              <Icon name="calculator" size="action" color={colors.brand.navy} />
              <View style={styles.testoEsercizioBox}>
                <View style={styles.rigaTitoloEsercizio}>
                  <Text style={styles.testoEvidenza}>
                    Esercizio {esercizioAttivo?.anno ?? ''}
                  </Text>
                  <Badge status={statoEsBadge.status} label={statoEsBadge.label} />
                </View>
                <Text style={styles.testoSecondario}>
                  {esercizioAttivo
                    ? `${formattaDataItaliana(esercizioAttivo.data_inizio)} — ${formattaDataItaliana(esercizioAttivo.data_fine)}`
                    : 'Non configurato'}
                </Text>
              </View>
            </View>
            <View style={styles.selettoreEsercizioControlli}>
              <View style={styles.selettoreEsercizioInput}>
                <Select
                  label="Anno contabile"
                  options={opzioniEsercizi}
                  value={esercizioAttivo?.id ?? ''}
                  onChange={(val) => {
                    setEsercizioSelezionatoId(val);
                    void caricaDati(val);
                  }}
                />
              </View>
              <Button
                variant="secondary"
                icon="plus"
                label="Nuovo esercizio"
                onPress={apriModaleApriEsercizio}
              />
            </View>
          </View>

          <View style={styles.barraStepper}>
            {passiEsercizio.map((passo) => (
              <Pressable
                key={passo.key}
                accessibilityRole="button"
                accessibilityLabel={`${passo.label}: ${passo.fatto ? 'completato' : 'da completare'}`}
                onPress={passo.onPress}
                style={({ pressed }) => [
                  styles.pillPasso,
                  passo.fatto && styles.pillPassoFatto,
                  pressed && styles.pillPassoPressed,
                ]}
              >
                <Icon
                  name={passo.fatto ? 'circle-check' : 'clock'}
                  size="indicator"
                  color={passo.fatto ? colors.semantic.success.foreground : colors.text.secondary}
                />
                <Text
                  style={[styles.pillPassoTesto, passo.fatto && styles.pillPassoTestoFatto]}
                  numberOfLines={1}
                >
                  {passo.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : !caricamento ? (
        <Card style={styles.cardSelettoreEsercizio}>
          <EmptyState
            icon="calculator"
            title="Nessun esercizio contabile aperto"
            description="Apri il primo esercizio annuale per questo condominio per registrare spese, creare preventivi, generare rate ed emettere bollettini."
            action={{
              label: 'Apri esercizio contabile',
              onPress: apriModaleApriEsercizio,
            }}
          />
        </Card>
      ) : null}

      {/* 2. Striscia compatta a 4 KPI: 1 riga su Desktop, 2x2 su Tablet/Mobile */}
      <View style={kpiInUnaRiga ? styles.grigliaStatDesktop : styles.grigliaStatMobile}>
        <View style={kpiInUnaRiga ? styles.kpiCardDesktop : styles.kpiCardMobile}>
          <View style={styles.kpiHeader}>
            <View style={[styles.kpiIconBox, styles.kpiIconNavy]}>
              <Icon name="wallet" size="indicator" color={colors.surface} />
            </View>
            <Text style={styles.kpiTitolo} numberOfLines={2}>
              Saldo di Cassa
            </Text>
          </View>
          <Text style={[styles.kpiValore, tabularNumbers]} numberOfLines={1}>
            {caricamento ? '—' : formattaCentsItaliano(kpiContabili.saldoCassaCent, true)}
          </Text>
          <Text style={styles.kpiSub} numberOfLines={2}>
            +{formattaCentsItaliano(kpiContabili.totaleEntrateCent, true)} · -
            {formattaCentsItaliano(kpiContabili.totaleUsciteCent, true)}
          </Text>
        </View>

        <View style={kpiInUnaRiga ? styles.kpiCardDesktop : styles.kpiCardMobile}>
          <View style={styles.kpiHeader}>
            <View style={[styles.kpiIconBox, styles.kpiIconTeal]}>
              <Icon name="badge-percent" size="indicator" color={colors.surface} />
            </View>
            <Text style={styles.kpiTitolo} numberOfLines={2}>
              Riscossione Rate
            </Text>
          </View>
          <Text style={[styles.kpiValore, tabularNumbers]} numberOfLines={1}>
            {caricamento ? '—' : `${kpiContabili.percRiscossione}%`}
          </Text>
          <Text style={styles.kpiSub} numberOfLines={2}>
            Incassati {formattaCentsItaliano(kpiContabili.totaleIncassatoRateCent, true)} su{' '}
            {formattaCentsItaliano(kpiContabili.totaleDovutoRateCent, true)}
          </Text>
        </View>

        <View style={kpiInUnaRiga ? styles.kpiCardDesktop : styles.kpiCardMobile}>
          <View style={styles.kpiHeader}>
            <View
              style={[
                styles.kpiIconBox,
                kpiContabili.morositaScadutaCent > 0 ? styles.kpiIconError : styles.kpiIconNavy,
              ]}
            >
              <Icon name="alert-triangle" size="indicator" color={colors.surface} />
            </View>
            <Text style={styles.kpiTitolo} numberOfLines={2}>
              Da Incassare
            </Text>
          </View>
          <Text
            style={[
              styles.kpiValore,
              tabularNumbers,
              kpiContabili.morositaScadutaCent > 0 && styles.importoUscita,
            ]}
            numberOfLines={1}
          >
            {caricamento ? '—' : formattaCentsItaliano(kpiContabili.totaleDaIncassareCent, true)}
          </Text>
          <Text style={styles.kpiSub} numberOfLines={2}>
            {kpiContabili.morositaScadutaCent > 0
              ? `Scaduto ${formattaCentsItaliano(kpiContabili.morositaScadutaCent, true)} (${kpiContabili.numeroMorosi} morosi)`
              : 'Nessuna quota scaduta'}
          </Text>
        </View>

        <View style={kpiInUnaRiga ? styles.kpiCardDesktop : styles.kpiCardMobile}>
          <View style={styles.kpiHeader}>
            <View style={[styles.kpiIconBox, styles.kpiIconViolet]}>
              <Icon name="piggy-bank" size="indicator" color={colors.surface} />
            </View>
            <Text style={styles.kpiTitolo} numberOfLines={2}>
              Fondi Accantonati
            </Text>
          </View>
          <Text style={[styles.kpiValore, tabularNumbers]} numberOfLines={1}>
            {caricamento ? '—' : formattaCentsItaliano(kpiContabili.totaleFondiCent, true)}
          </Text>
          <Text style={styles.kpiSub} numberOfLines={2}>
            {kpiContabili.numeroFondiAttivi} fondi attivi
          </Text>
        </View>
      </View>

      {/* 3. Barra di navigazione a Schede (Tabs) e contenuto */}
      {caricamento ? (
        <LoadingState message="Caricamento registro contabile, bollettini e bilanci in corso..." />
      ) : erroreCaricamento ? (
        <Alert
          tone="error"
          persistent
          title="Errore di caricamento contabilità"
          message={erroreCaricamento}
          action={{
            label: 'Riprova',
            onPress: () => void caricaDati(esercizioAttivo?.id),
          }}
        />
      ) : (
        <Tabs
          label="Sezioni di Contabilità e Bilanci"
          tabs={schedeContabilita}
          value={schedaAttiva}
          onChange={(k) => setSchedaAttiva(k as TabKey)}
        />
      )}
      </>
      )}

      {/* ====================================================================
       * MODALE 0: "Apri nuovo esercizio" (B-05)
       * ==================================================================== */}
      <Modal
        visible={modaleAttiva === 'apri-esercizio'}
        onClose={() => setModaleAttiva(null)}
        title="Apri nuovo esercizio contabile"
        description="Imposta anno, periodo di gestione e saldi iniziali di conto corrente e cassa contanti."
        dismissible={!operazioneInCorso}
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Annulla"
              onPress={() => setModaleAttiva(null)}
              disabled={operazioneInCorso}
            />
            <Button
              variant="primary"
              label="Apri esercizio"
              icon="check"
              onPress={() => handleConfermaApriEsercizio()}
              loading={operazioneInCorso}
            />
          </ModalActions>
        }
      >
        <View style={styles.formModale}>
          {apriEsErrore ? <Alert tone="error" message={apriEsErrore} /> : null}

          <Input
            label="Anno contabile *"
            placeholder="Es. 2026"
            value={apriEsAnno}
            onChangeText={(txt) => {
              setApriEsAnno(txt);
              const n = parseInt(txt, 10);
              if (Number.isFinite(n) && n >= 2000 && n <= 2100) {
                setApriEsDataInizio(`${n}-01-01`);
                setApriEsDataFine(`${n}-12-31`);
              }
            }}
          />

          <View style={styles.rigaDoppia}>
            <View style={styles.colInput}>
              <DatePicker
                label="Data inizio esercizio"
                value={daIso(apriEsDataInizio)}
                onChange={(d) => setApriEsDataInizio(aIso(d))}
                required
              />
            </View>
            <View style={styles.colInput}>
              <DatePicker
                label="Data fine esercizio"
                value={daIso(apriEsDataFine)}
                onChange={(d) => setApriEsDataFine(aIso(d))}
                required
              />
            </View>
          </View>

          <View style={styles.rigaDoppia}>
            <View style={styles.colInput}>
              <Input
                label="Saldo iniziale c/c (€)"
                placeholder="0,00"
                value={apriEsSaldoContoEuro}
                onChangeText={setApriEsSaldoContoEuro}
              />
            </View>
            <View style={styles.colInput}>
              <Input
                label="Saldo iniziale cassa contanti (€)"
                placeholder="0,00"
                value={apriEsSaldoCassaEuro}
                onChangeText={setApriEsSaldoCassaEuro}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* ====================================================================
       * MODALE 1: "Registra spesa" (Nessun ScrollView annidato!)
       * ==================================================================== */}
      <Modal
        visible={modaleAttiva === 'registra-spesa'}
        onClose={() => setModaleAttiva(null)}
        title="Registra spesa"
        description="Inserisci il movimento nel registro cronologico e calcola il riparto millesimale automatico."
        dismissible={!operazioneInCorso}
        maxWidth={660}
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Annulla"
              onPress={() => setModaleAttiva(null)}
              disabled={operazioneInCorso}
            />
            <Button
              variant="primary"
              label="Registra e ripartisci"
              icon="check"
              onPress={() => handleConfermaRegistraSpesa()}
              loading={operazioneInCorso}
            />
          </ModalActions>
        }
      >
        <View style={styles.formModale}>
          {spesaErroreForm ? <Alert tone="error" message={spesaErroreForm} /> : null}

          <Select
            label="Voce del catalogo spese"
            options={opzioniVociSpesa}
            value={spesaVoceCodice}
            onChange={setSpesaVoceCodice}
          />

          <Input
            label="Descrizione analitica della spesa *"
            placeholder="Es. Fattura n. 42/2026 pulizia scale mese di ottobre"
            value={spesaDescrizione}
            onChangeText={setSpesaDescrizione}
          />

          <View style={styles.rigaDoppia}>
            <View style={styles.colInput}>
              <Input
                label="Importo in Euro *"
                placeholder="Es. 1.250,50"
                value={spesaImportoEuro}
                onChangeText={setSpesaImportoEuro}
              />
            </View>
            <View style={styles.colInput}>
              <DatePicker
                label="Data di pagamento"
                value={daIso(spesaDataPagamento)}
                onChange={(data) => setSpesaDataPagamento(aIso(data))}
                required
              />
            </View>
          </View>

          <RadioGroup
            label="Natura contabile della spesa"
            options={OPZIONI_TAG_SPESA_RADIO}
            value={spesaTag}
            onChange={(val) => setSpesaTag(val as TagSpesa)}
          />

          <Select
            label="Criterio di riparto (Chi paga)"
            options={OPZIONI_CHI_PAGA_SELECT}
            value={spesaChiPaga}
            onChange={(val) => setSpesaChiPaga(val as CriterioChiPaga)}
          />

          {spesaChiPaga !== 'PERSONALIZZATO' && opzioniTabelleSelect.length > 0 ? (
            <Select
              label="Tabella millesimale applicata"
              options={opzioniTabelleSelect}
              value={spesaTabellaId}
              onChange={setSpesaTabellaId}
            />
          ) : null}

          {spesaChiPaga === 'PALAZZO_SCALA' ? (
            <View style={styles.boxSubForm}>
              <Text style={styles.testoEvidenza}>Ambito Palazzo / Scala</Text>
              {opzioniPalazziSelect.length > 0 ? (
                <Select
                  label="Palazzo *"
                  options={opzioniPalazziSelect}
                  value={spesaPalazzoId}
                  onChange={(val) => {
                    setSpesaPalazzoId(val);
                    setSpesaScalaId('');
                  }}
                />
              ) : (
                <Alert tone="warning" message="Nessun palazzo configurato nella struttura condominiale." />
              )}
              {opzioniScaleSelect.length > 0 ? (
                <Select
                  label="Scala / Colonna (opzionale)"
                  options={opzioniScaleSelect}
                  value={spesaScalaId}
                  onChange={setSpesaScalaId}
                />
              ) : null}
            </View>
          ) : null}

          {spesaChiPaga === 'PERSONALIZZATO' ? (
            <View style={styles.boxSubForm}>
              <Text style={styles.testoEvidenza}>Estremi della deroga ai sensi di legge</Text>
              <View style={styles.rigaDoppia}>
                <View style={styles.colInput}>
                  <Select
                    label="Tipo atto autorizzativo"
                    options={OPZIONI_TIPO_ATTO_DEROGA}
                    value={spesaDerogaTipo}
                    onChange={(val) => setSpesaDerogaTipo(val as AttoDerogaTipo)}
                  />
                </View>
                <View style={styles.colInput}>
                  <DatePicker
                    label="Data atto"
                    value={daIso(spesaDerogaData)}
                    onChange={(d) => setSpesaDerogaData(aIso(d))}
                  />
                </View>
              </View>
              <Input
                label="Numero delibera / articolo regolamento"
                placeholder="Es. Verbale punto 4 del 15/09/2026"
                value={spesaDerogaNumero}
                onChangeText={setSpesaDerogaNumero}
              />
              <Input
                label="Motivazione della deroga *"
                placeholder="Es. Spesa esclusiva balconi o terrazza a livello"
                value={spesaDerogaMotivazione}
                onChangeText={setSpesaDerogaMotivazione}
              />
              <Text style={styles.testoSecondario}>
                Seleziona le unità coinvolte (ripartizione in quote uguali tra le selezionate):
              </Text>
              <View style={styles.listaCheckUnita}>
                {unitaCondominio.map((u) => {
                  const sel = spesaUnitaCustomIds.includes(u.id);
                  return (
                    <Checkbox
                      key={u.id}
                      checked={sel}
                      onChange={(checked) =>
                        setSpesaUnitaCustomIds((prev) =>
                          checked ? [...prev, u.id] : prev.filter((id) => id !== u.id),
                        )
                      }
                      label={u.label}
                    />
                  );
                })}
              </View>
            </View>
          ) : null}

          <Select
            label="Fornitore (opzionale)"
            options={opzioniFornitoriSelect}
            value={spesaFornitoreId}
            onChange={setSpesaFornitoreId}
          />

          <View style={styles.rigaDoppia}>
            <View style={styles.colInput}>
              <Input
                label="Numero fattura / ricevuta"
                placeholder="Es. FT-2026-104"
                value={spesaNumeroFattura}
                onChangeText={setSpesaNumeroFattura}
              />
            </View>
            <View style={styles.colInput}>
              <Input
                label="Delibera di riferimento (opzionale)"
                placeholder="Es. Delibera Assemblea 15/09/2026"
                value={spesaDeliberaRif}
                onChangeText={setSpesaDeliberaRif}
              />
            </View>
          </View>

          <FileUpload
            label="Giustificativo di spesa (opzionale — PDF, PNG, JPEG)"
            accept={['application/pdf', 'image/png', 'image/jpeg']}
            helperText="Puoi allegare subito la fattura o la ricevuta; in mancanza la spesa viene comunque registrata e potrai allegarla in seguito."
            files={spesaAllegatoFiles}
            onFilesSelected={(pickedList) => {
              const first = pickedList[0];
              if (!first) return;
              setSpesaAllegatoPicked(first);
              setSpesaAllegatoFiles([
                {
                  id: `${first.name}-${Date.now()}`,
                  name: first.name,
                  size: first.size,
                  status: 'completato',
                },
              ]);
            }}
            onRemove={() => {
              setSpesaAllegatoFiles([]);
              setSpesaAllegatoPicked(null);
            }}
          />
        </View>
      </Modal>

      {/* ====================================================================
       * MODALE SUPPORTO: "Storna movimento" (Immutabilità post-consolidamento)
       * ==================================================================== */}
      <Modal
        visible={modaleAttiva === 'storna-movimento'}
        onClose={() => setModaleAttiva(null)}
        title="Storna movimento contabile"
        description="I movimenti consolidati non vengono eliminati: verrà generata una scrittura uguale e contraria collegata."
        dismissible={!operazioneInCorso}
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Annulla"
              onPress={() => setModaleAttiva(null)}
              disabled={operazioneInCorso}
            />
            <Button
              variant="destructive"
              label="Conferma storno"
              icon="rotate-ccw"
              onPress={() => handleConfermaStorno()}
              loading={operazioneInCorso}
            />
          </ModalActions>
        }
      >
        <View style={styles.formModale}>
          {movimentoDaStornare ? (
            <Alert
              tone="info"
              message={`Stai stornando il movimento #${movimentoDaStornare.movimento.numero_progressivo ?? ''} "${movimentoDaStornare.movimento.descrizione}" di ${formattaCentsItaliano(movimentoDaStornare.movimento.importo_centesimi ?? Math.round(Number(movimentoDaStornare.movimento.importo ?? 0) * 100), true)}.`}
            />
          ) : null}

          <Input
            label="Motivazione dello storno *"
            placeholder="Es. Errata imputazione fattura o doppio addebito bancario"
            value={motivoStornoInput}
            onChangeText={setMotivoStornoInput}
            error={erroreStornoInput}
          />
        </View>
      </Modal>

      {/* ====================================================================
       * MODALE SUPPORTO: "Modifica movimento" (dati descrittivi e giustificativo)
       * ==================================================================== */}
      <Modal
        visible={modaleAttiva === 'modifica-movimento'}
        onClose={() => setModaleAttiva(null)}
        title={
          movimentoInModifica
            ? `Modifica movimento #${movimentoInModifica.movimento.numero_progressivo ?? ''}`
            : 'Modifica movimento'
        }
        description="Puoi aggiornare i dati descrittivi e allegare il giustificativo. Per cambiare importo o data usa lo storno e registra un nuovo movimento."
        dismissible={!operazioneInCorso}
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Annulla"
              onPress={() => setModaleAttiva(null)}
              disabled={operazioneInCorso}
            />
            <Button
              variant="primary"
              label="Salva modifiche"
              icon="check"
              onPress={() => handleConfermaModificaMovimento()}
              loading={operazioneInCorso}
            />
          </ModalActions>
        }
      >
        <View style={styles.formModale}>
          {modErrore ? <Alert tone="error" message={modErrore} /> : null}
          {movimentoInModifica ? (
            <Text style={styles.testoSecondario}>
              {`${formattaDataItaliana(movimentoInModifica.movimento.data)}, ${movimentoInModifica.movimento.segno === '+' ? 'entrata' : 'uscita'} di ${formattaCentsItaliano(movimentoInModifica.movimento.importo_centesimi ?? Math.round(Number(movimentoInModifica.movimento.importo ?? 0) * 100), true)}`}
            </Text>
          ) : null}
          <Input label="Descrizione *" value={modDescrizione} onChangeText={setModDescrizione} />
          <Input
            label="Numero fattura"
            value={modFattura}
            onChangeText={setModFattura}
            placeholder="Es. 2026/145"
          />
          <Input
            label="Delibera di riferimento"
            value={modDelibera}
            onChangeText={setModDelibera}
            placeholder="Es. Assemblea del 12/03/2026, punto 4"
          />
          <FileUpload
            label="Allega o sostituisci giustificativo (PDF, PNG, JPEG)"
            accept={['application/pdf', 'image/png', 'image/jpeg']}
            files={modAllegatoFiles}
            onFilesSelected={(pickedList) => {
              const first = pickedList[0];
              if (!first) return;
              setModAllegatoPicked(first);
              setModAllegatoFiles([
                {
                  id: `${first.name}-${Date.now()}`,
                  name: first.name,
                  size: first.size,
                  status: 'completato',
                },
              ]);
            }}
            onRemove={() => {
              setModAllegatoFiles([]);
              setModAllegatoPicked(null);
            }}
          />
        </View>
      </Modal>

      {/* ====================================================================
       * MODALE 2: "Nuovo preventivo" (Voci dinamiche per B-10)
       * ==================================================================== */}
      <Modal
        visible={modaleAttiva === 'nuovo-preventivo'}
        onClose={() => setModaleAttiva(null)}
        title="Nuovo preventivo"
        description="Definisci le voci di spesa previsionali dell'esercizio e la relativa tabella di riparto."
        dismissible={!operazioneInCorso}
        maxWidth={680}
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Annulla"
              onPress={() => setModaleAttiva(null)}
              disabled={operazioneInCorso}
            />
            <Button
              variant="primary"
              label="Salva preventivo in bozza"
              icon="check"
              onPress={() => handleConfermaNuovoPreventivo()}
              loading={operazioneInCorso}
            />
          </ModalActions>
        }
      >
        <View style={styles.formModale}>
          {prevErroreForm ? <Alert tone="error" message={prevErroreForm} /> : null}

          {prevVoci.map((riga, idx) => (
            <View key={riga.id} style={styles.boxSubForm}>
              <View style={styles.rigaIntestazioneDoc}>
                <Text style={styles.testoEvidenza}>Voce di spesa #{idx + 1}</Text>
                {prevVoci.length > 1 ? (
                  <Button
                    variant="text"
                    icon="trash-2"
                    label="Rimuovi"
                    onPress={() =>
                      setPrevVoci((prev) => prev.filter((item) => item.id !== riga.id))
                    }
                  />
                ) : null}
              </View>

              <View style={styles.rigaDoppia}>
                <View style={styles.colInput}>
                  <Select
                    label="Voce catalogo"
                    options={opzioniVociSpesa}
                    value={riga.voceCodice}
                    onChange={(cod) => {
                      const nomeVoce =
                        vociCatalogo.find((v) => v.codice === cod)?.nome ??
                        VOCI_SPESA_CATALOGO_DEFAULT.find((v) => v.codice === cod)?.nome ??
                        cod;
                      setPrevVoci((prev) =>
                        prev.map((item) =>
                          item.id === riga.id
                            ? { ...item, voceCodice: cod, descrizione: nomeVoce }
                            : item,
                        ),
                      );
                    }}
                  />
                </View>
                <View style={styles.colInput}>
                  <Input
                    label="Importo previsto (€) *"
                    placeholder="Es. 3.200,00"
                    value={riga.importoEuro}
                    onChangeText={(val) =>
                      setPrevVoci((prev) =>
                        prev.map((item) =>
                          item.id === riga.id ? { ...item, importoEuro: val } : item,
                        ),
                      )
                    }
                  />
                </View>
              </View>

              <View style={styles.rigaDoppia}>
                <View style={styles.colInput}>
                  <Input
                    label="Descrizione voce"
                    value={riga.descrizione}
                    onChangeText={(val) =>
                      setPrevVoci((prev) =>
                        prev.map((item) =>
                          item.id === riga.id ? { ...item, descrizione: val } : item,
                        ),
                      )
                    }
                  />
                </View>
                {opzioniTabelleSelect.length > 0 ? (
                  <View style={styles.colInput}>
                    <Select
                      label="Tabella riparto"
                      options={opzioniTabelleSelect}
                      value={riga.tabellaMillesimaleId || spesaTabellaId}
                      onChange={(tabId) =>
                        setPrevVoci((prev) =>
                          prev.map((item) =>
                            item.id === riga.id ? { ...item, tabellaMillesimaleId: tabId } : item,
                          ),
                        )
                      }
                    />
                  </View>
                ) : null}
              </View>
            </View>
          ))}

          <View style={styles.rigaAzioniPreventivo}>
            <Button
              variant="secondary"
              icon="plus"
              label="Aggiungi voce di spesa"
              onPress={() => {
                const defaultVoce = VOCI_SPESA_CATALOGO_DEFAULT[0];
                setPrevVoci((prev) => [
                  ...prev,
                  {
                    id: `v-${Date.now()}-${prev.length + 1}`,
                    voceCodice: defaultVoce?.codice ?? 'ALTRO',
                    descrizione: defaultVoce?.nome ?? 'Nuova voce di bilancio',
                    tabellaMillesimaleId: spesaTabellaId || tabelleMillesimali[0]?.id || '',
                    importoEuro: '',
                  },
                ]);
              }}
            />
            <Text style={[styles.testoEvidenza, tabularNumbers]}>
              Totale:{' '}
              {formattaCentsItaliano(
                prevVoci.reduce((acc, r) => {
                  try {
                    return acc + (r.importoEuro.trim() ? Math.max(0, euroToCents(r.importoEuro)) : 0);
                  } catch {
                    return acc;
                  }
                }, 0),
                true,
              )}
            </Text>
          </View>

          <Textarea
            label="Note esplicative al preventivo"
            placeholder="Criteri di stima adottati o variazioni rispetto all'esercizio precedente..."
            value={prevNoteInput}
            onChangeText={setPrevNoteInput}
          />
        </View>
      </Modal>

      {/* ====================================================================
       * MODALE SUPPORTO: "Approva preventivo"
       * ==================================================================== */}
      <Modal
        visible={modaleAttiva === 'approva-preventivo'}
        onClose={() => setModaleAttiva(null)}
        title="Approva preventivo in assemblea"
        description="Registra la data dell'assemblea e gli estremi della delibera di approvazione."
        dismissible={!operazioneInCorso}
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Annulla"
              onPress={() => setModaleAttiva(null)}
              disabled={operazioneInCorso}
            />
            <Button
              variant="primary"
              label="Conferma approvazione"
              icon="check"
              onPress={() => handleConfermaApprovaPreventivo()}
              loading={operazioneInCorso}
            />
          </ModalActions>
        }
      >
        <View style={styles.formModale}>
          {erroreApprovaPrev ? <Alert tone="error" message={erroreApprovaPrev} /> : null}

          <View style={styles.rigaDoppia}>
            <View style={styles.colInput}>
              <DatePicker
                label="Data assemblea"
                value={daIso(dataAssembleaPrevInput)}
                onChange={(data) => setDataAssembleaPrevInput(aIso(data))}
                required
              />
            </View>
            <View style={styles.colInput}>
              <Input
                label="Estremi delibera *"
                placeholder="Es. Punto 2 ODG Verbale del 10/11/2026"
                value={deliberaPrevInput}
                onChangeText={setDeliberaPrevInput}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* ====================================================================
       * MODALE SUPPORTO: "Emetti rate" (B-17 con tabella e cadenza esplicita)
       * ==================================================================== */}
      <Modal
        visible={modaleAttiva === 'emetti-rate'}
        onClose={() => setModaleAttiva(null)}
        title="Emetti piano rate e bollettini"
        description="Ripartisci il preventivo in scadenze periodiche con quadratura al centesimo e genera i bollettini."
        dismissible={!operazioneInCorso}
        maxWidth={640}
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Annulla"
              onPress={() => setModaleAttiva(null)}
              disabled={operazioneInCorso}
            />
            <Button
              variant="primary"
              label="Genera piano rate"
              icon="calculator"
              onPress={() => handleConfermaEmettiRate()}
              loading={operazioneInCorso}
            />
          </ModalActions>
        }
      >
        <View style={styles.formModale}>
          {rateErroreForm ? <Alert tone="error" message={rateErroreForm} /> : null}

          {opzioniPreventiviSelect.length > 0 ? (
            <Select
              label="Preventivo di riferimento"
              options={opzioniPreventiviSelect}
              value={ratePreventivoId}
              onChange={setRatePreventivoId}
            />
          ) : (
            <Alert
              tone="warning"
              message="Non ci sono ancora preventivi per questo esercizio. Crea prima un preventivo."
            />
          )}

          {opzioniTabelleSelect.length > 0 ? (
            <Select
              label="Tabella millesimale per ripartizione quote"
              options={opzioniTabelleSelect}
              value={rateTabellaId || spesaTabellaId}
              onChange={setRateTabellaId}
            />
          ) : null}

          <View style={styles.rigaDoppia}>
            <View style={styles.colInput}>
              <Input
                label="Numero di rate (1-12)"
                placeholder="4"
                value={rateNumeroScadenze}
                onChangeText={setRateNumeroScadenze}
              />
            </View>
            <View style={styles.colInput}>
              <Select
                label="Cadenza scadenze"
                options={OPZIONI_CADENZA_RATE}
                value={String(rateCadenzaMesi)}
                onChange={(val) =>
                  setRateCadenzaMesi(
                    val === 'AUTO' ? 'AUTO' : (Number(val) as CadenzaScadenzeInput),
                  )
                }
              />
            </View>
          </View>

          <DatePicker
            label="Data scadenza 1ª rata"
            value={daIso(ratePrimaScadenza)}
            onChange={(data) => setRatePrimaScadenza(aIso(data))}
          />

          {scadenzeRatePreview ? (
            <View style={styles.riepilogoBollettinoBox}>
              <Text style={styles.testoEvidenza}>
                Anteprima scadenze ({scadenzeRatePreview.cadenzaEffettivaDescrizione})
              </Text>
              <Text style={styles.testoSecondario}>
                {scadenzeRatePreview.scadenze
                  .map((s) => `#${s.numeroRata}: ${formattaDataItaliana(s.dataScadenza)}`)
                  .join('  ·  ')}
              </Text>
              {scadenzeRatePreview.avviso ? (
                <Alert tone="warning" message={scadenzeRatePreview.avviso} />
              ) : null}
            </View>
          ) : null}

          <Checkbox
            checked={ratePubblicaSubito}
            onChange={setRatePubblicaSubito}
            label="Pubblica subito le rate ai condòmini"
            helperText="Rende immediatamente visibili le scadenze nell'area personale delle unità."
          />

          <Checkbox
            checked={rateOverrideBozza}
            onChange={setRateOverrideBozza}
            label="Emissione in acconto provvisorio (da preventivo non ancora approvato)"
            helperText="Consente l'emissione in attesa di ratifica assembleare registrando la motivazione."
          />

          {rateOverrideBozza ? (
            <>
              <Input
                label="Motivazione emissione in acconto provvisorio *"
                placeholder="Es. Continuità erogazione servizi essenziali in attesa di assemblea"
                value={rateMotivoOverride}
                onChangeText={setRateMotivoOverride}
              />
              <Input
                label="Estremi delibera assembleare *"
                placeholder="Es. Delibera assemblea del 15/01/2026 punto 2"
                value={rateDeliberaOverride}
                onChangeText={setRateDeliberaOverride}
              />
            </>
          ) : null}
        </View>
      </Modal>

      {/* ====================================================================
       * MODALE 3: "Registra incasso"
       * ==================================================================== */}
      <Modal
        visible={modaleAttiva === 'registra-incasso'}
        onClose={() => setModaleAttiva(null)}
        title="Registra incasso"
        description="Registra un versamento sul conto corrente condominiale e imputalo alle rate aperte."
        dismissible={!operazioneInCorso}
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Annulla"
              onPress={() => setModaleAttiva(null)}
              disabled={operazioneInCorso}
            />
            <Button
              variant="primary"
              label="Registra e imputa"
              icon="check"
              onPress={() => handleConfermaRegistraIncasso()}
              loading={operazioneInCorso}
            />
          </ModalActions>
        }
      >
        <View style={styles.formModale}>
          {incassoErroreForm ? <Alert tone="error" message={incassoErroreForm} /> : null}

          {opzioniUnitaSelect.length > 0 ? (
            <Select
              label="Unità immobiliare di riferimento"
              options={opzioniUnitaSelect}
              value={incassoUnitaId}
              onChange={(uId) => {
                setIncassoUnitaId(uId);
                if (!incassoDaTerzo) {
                  const res = mappaResidentePerUnita.get(uId);
                  if (res?.nome) setIncassoPagatoreNome(res.nome);
                }
              }}
            />
          ) : null}

          <Input
            label="Nominativo soggetto pagatore *"
            placeholder="Es. Mario Rossi"
            value={incassoPagatoreNome}
            onChangeText={setIncassoPagatoreNome}
          />

          <View style={styles.rigaDoppia}>
            <View style={styles.colInput}>
              <Input
                label="Importo incassato (€) *"
                placeholder="Es. 350,00"
                value={incassoImportoEuro}
                onChangeText={setIncassoImportoEuro}
              />
            </View>
            <View style={styles.colInput}>
              <DatePicker
                label="Data valuta"
                value={daIso(incassoDataValuta)}
                onChange={(data) => setIncassoDataValuta(aIso(data))}
                required
              />
            </View>
          </View>

          <View style={styles.rigaDoppia}>
            <View style={styles.colInput}>
              <Select
                label="Metodo di pagamento"
                options={OPZIONI_METODO_INCASSO}
                value={incassoMetodo}
                onChange={(val) => setIncassoMetodo(val as MetodoPagamentoIncasso)}
              />
            </View>
            <View style={styles.colInput}>
              <Input
                label="Riferimento CRO / TRN"
                placeholder="Es. CRO1122334455"
                value={incassoCro}
                onChangeText={setIncassoCro}
              />
            </View>
          </View>

          <Select
            label="Criterio di imputazione alle rate"
            options={OPZIONI_ORDINE_IMPUTAZIONE}
            value={incassoOrdine}
            onChange={(val) => setIncassoOrdine(val as 'FIFO' | 'LIFO')}
          />

          <Input
            label="Causale versamento"
            placeholder="Es. Saldo Rata 1 Esercizio 2026 Int. 4"
            value={incassoCausale}
            onChangeText={setIncassoCausale}
          />

          <Checkbox
            checked={incassoDaTerzo}
            onChange={setIncassoDaTerzo}
            label="Pagamento effettuato da soggetto terzo (Art. 1180 c.c.)"
            helperText="Distingue nella quietanza il soggetto pagatore dal condomino debitore."
          />
        </View>
      </Modal>

      {/* ====================================================================
       * MODALE 4: "Dettaglio bollettino/rettifica" (B-11, B-12, B-18)
       * ==================================================================== */}
      <Modal
        visible={modaleAttiva === 'dettaglio-bollettino'}
        onClose={() => setModaleAttiva(null)}
        title="Dettaglio bollettino"
        description={
          bollettinoSelezionato
            ? `Avviso #${bollettinoSelezionato.numero_progressivo}/${bollettinoSelezionato.anno} — ${risolviDestinatarioBollettino(bollettinoSelezionato)}`
            : 'Dettaglio e gestione stato del bollettino.'
        }
        dismissible={!operazioneInCorso}
        maxWidth={640}
        actions={(() => {
          if (!bollettinoSelezionato) {
            return (
              <ModalActions>
                <Button variant="secondary" label="Chiudi" onPress={() => setModaleAttiva(null)} />
              </ModalActions>
            );
          }
          const st = bollettinoSelezionato.stato;
          const isBozza = st === 'BOZZA' || st === 'VERIFICATO';
          const isRettificabile = st === 'EMESSO' || st === 'PARZIALMENTE_PAGATO';
          const isScaduto = isBollettinoScaduto(bollettinoSelezionato, oggiIso());
          const bottoni: React.ReactElement<{ fullWidth?: boolean }>[] = [
            <Button
              key="chiudi"
              variant="secondary"
              label="Chiudi"
              onPress={() => setModaleAttiva(null)}
              disabled={operazioneInCorso}
            />,
          ];
          if (isScaduto) {
            bottoni.push(
              <Button
                key="sollecito"
                variant="secondary"
                icon="mail"
                label="Invia sollecito"
                onPress={() => handleInviaSollecitoBollettino(bollettinoSelezionato)}
                loading={operazioneInCorso}
              />,
            );
          }
          if (isBozza) {
            bottoni.push(
              <Button
                key="emetti"
                variant="primary"
                label="Verifica ed emetti"
                icon="check"
                onPress={() => handleVerificaEEmettiBollettino()}
                loading={operazioneInCorso}
              />,
            );
          } else if (isRettificabile) {
            bottoni.push(
              <Button
                key="rettifica"
                variant="primary"
                label="Emetti rettifica"
                icon="refresh-cw"
                onPress={() => handleRettificaBollettino()}
                loading={operazioneInCorso}
              />,
            );
          }
          return <ModalActions>{bottoni}</ModalActions>;
        })()}
      >
        <View style={styles.formModale}>
          {rettificaErrore ? <Alert tone="error" message={rettificaErrore} /> : null}

          {bollettinoSelezionato ? (
            <View style={styles.riepilogoBollettinoBox}>
              <View style={styles.rigaIntestazioneDoc}>
                <Text style={[styles.testoEvidenza, tabularNumbers]}>
                  Importo totale:{' '}
                  {formattaCentsItaliano(bollettinoSelezionato.totale_centesimi, true)}
                </Text>
                <Badge
                  status={
                    badgeStatoBollettino(
                      bollettinoSelezionato.stato,
                      bollettinoSelezionato.data_scadenza,
                    ).status
                  }
                  label={
                    badgeStatoBollettino(
                      bollettinoSelezionato.stato,
                      bollettinoSelezionato.data_scadenza,
                    ).label
                  }
                />
              </View>
              <Text style={styles.testoSecondario}>
                Destinatario: {risolviDestinatarioBollettino(bollettinoSelezionato)} · Scadenza:{' '}
                {formattaDataItaliana(bollettinoSelezionato.data_scadenza)}
              </Text>
              <Text style={styles.testoSecondario}>
                Versato:{' '}
                {formattaCentsItaliano(bollettinoSelezionato.importo_pagato_centesimi ?? 0, true)} ·
                Residuo:{' '}
                {formattaCentsItaliano(
                  Math.max(
                    0,
                    bollettinoSelezionato.totale_centesimi -
                      (bollettinoSelezionato.importo_pagato_centesimi ?? 0),
                  ),
                  true,
                )}
              </Text>
              <Text style={styles.testoSecondario}>
                Causale: {bollettinoSelezionato.causale_versamento ?? 'Quota condominiale'}
              </Text>

              {righeBollettinoSelezionato.length > 0 ? (
                <View style={styles.listaRigheBollettino}>
                  {righeBollettinoSelezionato.map((riga) => (
                    <View key={riga.id} style={styles.rigaVoceBollettino}>
                      <Text style={styles.nomeVoceBollettino}>{riga.descrizione}</Text>
                      <Text style={[styles.prezzoVoceBollettino, tabularNumbers]}>
                        {formattaCentsItaliano(riga.importo_centesimi, true)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {(bollettinoSelezionato.stato === 'EMESSO' ||
                bollettinoSelezionato.stato === 'PARZIALMENTE_PAGATO') ? (
                <View style={styles.rigaAzioniRapideBollettino}>
                  <Button
                    variant="secondary"
                    icon="credit-card"
                    label="Registra incasso per questo bollettino"
                    onPress={() => {
                      const residuo = Math.max(
                        0,
                        bollettinoSelezionato.totale_centesimi -
                          (bollettinoSelezionato.importo_pagato_centesimi ?? 0),
                      );
                      const unitaId =
                        righeBollettinoSelezionato[0]?.unita_id ??
                        mappaUnitaPerBollettino.get(bollettinoSelezionato.id);
                      setModaleAttiva(null);
                      apriModaleRegistraIncasso({
                        unitaId,
                        importoCent: residuo,
                      });
                    }}
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          {bollettinoSelezionato &&
          (bollettinoSelezionato.stato === 'EMESSO' ||
            bollettinoSelezionato.stato === 'PARZIALMENTE_PAGATO') ? (
            <View style={styles.sezioneRettifica}>
              <Input
                label="Nuovo importo rettificato\u00A0(€)"
                placeholder="Es. 320,00"
                value={rettificaNuovoTotaleEuro}
                onChangeText={setRettificaNuovoTotaleEuro}
                required
              />
              <Input
                label="Motivo della rettifica"
                placeholder="Es. Ricalcolo quota per subentro o sgravio deliberato"
                value={rettificaMotivo}
                onChangeText={setRettificaMotivo}
                required
              />
            </View>
          ) : null}
        </View>
      </Modal>

      {/* ====================================================================
       * MODALE DETTAGLIO: aperta dal tocco su una riga di qualsiasi tabella
       * ==================================================================== */}
      <Modal
        visible={modaleAttiva === 'dettaglio-generico'}
        onClose={() => setModaleAttiva(null)}
        title={contenutoDettaglio.titolo}
        description={contenutoDettaglio.descrizione}
        maxWidth={660}
        actions={
          <ModalActions>
            {[
              <Button
                key="chiudi"
                variant="secondary"
                label="Chiudi"
                onPress={() => setModaleAttiva(null)}
              />,
              ...contenutoDettaglio.azioni.map((az) => (
                <Button
                  key={az.label}
                  variant={az.icon === 'rotate-ccw' ? 'destructive' : 'primary'}
                  label={az.label}
                  icon={az.icon}
                  onPress={az.onPress}
                  loading={operazioneInCorso}
                />
              )),
            ]}
          </ModalActions>
        }
      >
        <View style={styles.formModale}>
          <View style={styles.riepilogoBollettinoBox}>
            {contenutoDettaglio.campi.map((campo) => (
              <View key={campo.etichetta} style={styles.rigaDettaglioGenerico}>
                <Text style={styles.etichettaDettaglio}>{campo.etichetta}</Text>
                <Text style={styles.valoreDettaglio}>{campo.valore}</Text>
              </View>
            ))}
          </View>

          {dettaglio?.tipo === 'movimento' && dettaglio.riga.movimento.segno === '-' ? (
            <View style={styles.riepilogoBollettinoBox}>
              <Text style={styles.testoEvidenza}>Ripartizione per unità immobiliare</Text>
              {dettaglioRipartiLoading ? (
                <Text style={styles.testoSecondario}>Caricamento quote di riparto...</Text>
              ) : dettaglioRiparti.length === 0 ? (
                <Text style={styles.testoSecondario}>
                  Nessun riparto per unità registrato per questo movimento.
                </Text>
              ) : (
                <View style={styles.listaRigheBollettino}>
                  {dettaglioRiparti.map((r) => (
                    <View key={r.id} style={styles.rigaVoceBollettino}>
                      <Text style={styles.nomeVoceBollettino}>
                        {mappaUnitaLabel.get(r.unita_id) ?? `Unità ${r.unita_id.slice(0, 8)}`}
                      </Text>
                      <Text style={[styles.prezzoVoceBollettino, tabularNumbers]}>
                        {formattaCentsItaliano(r.importo_quota_centesimi, true)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}
        </View>
      </Modal>

      <ConfirmDialog
        visible={confermaEmettiTuttiAperto && modaleAttiva === null}
        title="Emetti tutti i bollettini in bozza"
        description={`Verranno verificati ed emessi ${bollettiniInBozzaOVerificati.length} bollettini attualmente in bozza o verificati. Gli avvisi diventeranno immediatamente visibili ai condòmini.`}
        confirmLabel={`Emetti ${bollettiniInBozzaOVerificati.length} bollettini`}
        destructive={false}
        onCancel={() => setConfermaEmettiTuttiAperto(false)}
        onConfirm={handleConfermaEmettiTuttiInBozza}
      />

      <ConfirmDialog
        visible={confermaPubblicaRendicontoAperto && modaleAttiva === null}
        title="Pubblica fascicolo PDF nei Documenti"
        description={`Il Fascicolo del Rendiconto Generale (${esercizioAttivo ? `Esercizio ${esercizioAttivo.anno}` : 'corrente'}) verrà archiviato nella cartella "Rendiconti e Estratti Conto" e sarà consultabile da tutti i condòmini.`}
        confirmLabel="Pubblica in Documenti"
        destructive={false}
        onCancel={() => setConfermaPubblicaRendicontoAperto(false)}
        onConfirm={() => void handlePubblicaRendicontoPdfInDocumenti()}
      />

      <Modal
        visible={modaleAttiva === 'invia-estratto-condomino'}
        onClose={() => setModaleAttiva(null)}
        title="Invia estratto conto riservato"
        description="Consegna esclusiva al singolo condòmino intestatario."
        maxWidth={560}
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Annulla"
              onPress={() => setModaleAttiva(null)}
            />
            <Button
              variant="primary"
              icon="lock"
              label="Invia solo al condòmino"
              onPress={() => void handleConfermaInviaEstrattoSoloCondomino()}
              loading={pdfOperazioneInCorso}
              disabled={pdfOperazioneInCorso}
            />
          </ModalActions>
        }
      >
        <View style={styles.formModale}>
          <Alert
            tone="info"
            message="Privacy garantita: questo PDF contiene esclusivamente i conti dell’unità selezionata e viene salvato con accesso ristretto al solo condòmino destinatario (mai visibile ad altri)."
          />

          {estrattoDestinatarioPreview ? (
            <View style={styles.riepilogoBollettinoBox}>
              <View style={styles.rigaDettaglioGenerico}>
                <Text style={styles.etichettaDettaglio}>Destinatario unico</Text>
                <Text style={styles.valoreDettaglio}>{estrattoDestinatarioPreview.nome}</Text>
              </View>
              <View style={styles.rigaDettaglioGenerico}>
                <Text style={styles.etichettaDettaglio}>Unità immobiliare</Text>
                <Text style={styles.valoreDettaglio}>{estrattoDestinatarioPreview.unitaEtichetta}</Text>
              </View>
              <View style={styles.rigaDettaglioGenerico}>
                <Text style={styles.etichettaDettaglio}>Esercizio</Text>
                <Text style={styles.valoreDettaglio}>
                  {esercizioAttivo ? `Anno ${esercizioAttivo.anno}` : 'Corrente'}
                </Text>
              </View>
              <View style={styles.rigaDettaglioGenerico}>
                <Text style={styles.etichettaDettaglio}>Email personale</Text>
                <Text style={styles.valoreDettaglio}>
                  {estrattoDestinatarioPreview.email || 'Nessuna email registrata'}
                </Text>
              </View>
            </View>
          ) : null}

          <Textarea
            label="Nota personale per il condòmino (facoltativa)"
            placeholder="Es. In allegato il riepilogo personale con le rate versate e il saldo di conguaglio..."
            value={estrattoNotaPersonale}
            onChangeText={setEstrattoNotaPersonale}
          />

          <Checkbox
            label={
              estrattoDestinatarioPreview?.email
                ? `Invia anche notifica email privata a ${estrattoDestinatarioPreview.email}`
                : 'Invia anche notifica email privata (non disponibile: nessuna email registrata)'
            }
            checked={Boolean(estrattoDestinatarioPreview?.email) && estrattoInviaEmail}
            onChange={setEstrattoInviaEmail}
            disabled={!estrattoDestinatarioPreview?.email}
          />
        </View>
      </Modal>
    </View>
  );
}

/**
 * Registro a pagina intera, in forma di tabella compatta (come un gestionale): azioni in testa
 * alla riga, una colonna per dato, intestazioni ordinabili, scorrimento orizzontale su schermi stretti.
 */
type ColonnaReg = {
  key: string;
  titolo: string;
  larghezza: number;
  /** Colonne elastiche: si allargano per usare tutta l'ampiezza disponibile. */
  elastica?: boolean;
  destra?: boolean;
  valore: (r: RigaRegistroContabileView) => string;
  ordina?: (r: RigaRegistroContabileView) => string | number;
};

const centDi = (r: RigaRegistroContabileView) =>
  r.movimento.importo_centesimi ?? Math.round(Number(r.movimento.importo ?? 0) * 100);

const COLONNE_REGISTRO: readonly ColonnaReg[] = [
  { key: 'n', titolo: 'N.', larghezza: 64, valore: (r) => String(r.movimento.numero_progressivo ?? '—'), ordina: (r) => r.movimento.numero_progressivo ?? 0 },
  { key: 'data', titolo: 'Data', larghezza: 104, valore: (r) => formattaDataItaliana(r.movimento.data), ordina: (r) => r.movimento.data },
  { key: 'descr', titolo: 'Descrizione', larghezza: 260, elastica: true, valore: (r) => r.movimento.descrizione ?? '—', ordina: (r) => (r.movimento.descrizione ?? '').toLowerCase() },
  { key: 'tipo', titolo: 'Tipo', larghezza: 90, valore: (r) => (r.movimento.segno === '+' ? 'Entrata' : 'Uscita'), ordina: (r) => r.movimento.segno },
  {
    key: 'natura',
    titolo: 'Natura',
    larghezza: 120,
    valore: (r) => (r.movimento.storno_di_id ? 'Storno' : r.movimento.tag_spesa === 'STRAORDINARIA' ? 'Straordinaria' : 'Ordinaria'),
  },
  { key: 'fatt', titolo: 'Fattura', larghezza: 120, valore: (r) => r.movimento.numero_fattura ?? '' },
  { key: 'giust', titolo: 'Giustificativo', larghezza: 120, valore: (r) => (r.giustificativo.spesaCompleta ? 'Allegato OK' : 'Senza allegato') },
  {
    key: 'rit',
    titolo: 'Ritardo',
    larghezza: 84,
    destra: true,
    valore: (r) => (r.ritardoRegistrazione.inRitardo ? `${r.ritardoRegistrazione.giorniRitardo} gg` : ''),
    ordina: (r) => (r.ritardoRegistrazione.inRitardo ? r.ritardoRegistrazione.giorniRitardo : 0),
  },
  {
    key: 'imp',
    titolo: 'Importo',
    larghezza: 130,
    destra: true,
    valore: (r) => `${r.movimento.segno === '+' ? '+ ' : '- '}${formattaCentsItaliano(centDi(r), true)}`,
    ordina: (r) => (r.movimento.segno === '+' ? 1 : -1) * centDi(r),
  },
];
const LARGHEZZA_AZIONI = 56;
const PER_PAGINA_REGISTRO = 25;

function RegistroEspanso({
  righe,
  totale,
  ricerca,
  onRicerca,
  onIndietro,
  onDettaglio,
  onStorna,
  onModifica,
  onNuovaSpesa,
}: {
  righe: readonly RigaRegistroContabileView[];
  totale: number;
  ricerca: string;
  onRicerca: (v: string) => void;
  onIndietro: () => void;
  onDettaglio: (r: RigaRegistroContabileView) => void;
  onStorna: (r: RigaRegistroContabileView) => void;
  onModifica: (r: RigaRegistroContabileView) => void;
  onNuovaSpesa: () => void;
}) {
  const [ordine, setOrdine] = useState<{ key: string; asc: boolean }>({ key: 'n', asc: false });
  const [pagina, setPagina] = useState(1);
  const [larghezzaDisponibile, setLarghezzaDisponibile] = useState(0);

  const ordinate = useMemo(() => {
    const col = COLONNE_REGISTRO.find((c) => c.key === ordine.key);
    if (!col) return [...righe];
    const chiave = col.ordina ?? col.valore;
    return [...righe].sort((a, b) => {
      const x = chiave(a);
      const y = chiave(b);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'it', { numeric: true });
      return ordine.asc ? c : -c;
    });
  }, [righe, ordine]);

  useEffect(() => setPagina(1), [ricerca, righe.length]);
  const pagine = Math.max(1, Math.ceil(ordinate.length / PER_PAGINA_REGISTRO));
  const visibili = ordinate.slice((pagina - 1) * PER_PAGINA_REGISTRO, pagina * PER_PAGINA_REGISTRO);

  // Le colonne elastiche si prendono lo spazio in più: la tabella riempie l'ampiezza della pagina.
  const minima = LARGHEZZA_AZIONI + COLONNE_REGISTRO.reduce((t, c) => t + c.larghezza, 0);
  const extra = Math.max(0, larghezzaDisponibile - minima);
  const elastiche = COLONNE_REGISTRO.filter((c) => c.elastica).length || 1;
  const larghezza = (c: ColonnaReg) => c.larghezza + (c.elastica ? extra / elastiche : 0);
  const totaleTabella = Math.max(minima, larghezzaDisponibile);

  const da = ordinate.length === 0 ? 0 : (pagina - 1) * PER_PAGINA_REGISTRO + 1;
  const a = Math.min(pagina * PER_PAGINA_REGISTRO, ordinate.length);

  return (
    <>
      <PageHeader
        onBack={onIndietro}
        title="Registro di contabilità"
        action={{ label: 'Nuova spesa', icon: 'plus', onPress: onNuovaSpesa }}
      />
      <View style={styles.tabBarra}>
        <View style={styles.tabRicerca}>
          <SearchBar
            label="Cerca nel registro contabile"
            placeholder="Cerca per descrizione, fattura o numero…"
            value={ricerca}
            onChangeText={onRicerca}
            compact
          />
        </View>
      </View>

      <View
        style={styles.tabContenitore}
        onLayout={(e) => setLarghezzaDisponibile(Math.floor(e.nativeEvent.layout.width) - 2)}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View style={{ width: totaleTabella }} accessibilityRole={'table' as never}>
            <View style={[styles.tabRiga, styles.tabIntestazione]} accessibilityRole={'row' as never}>
              <View style={[styles.tabCella, styles.tabCellaAzioni, { width: LARGHEZZA_AZIONI }]}>
                <Text style={styles.tabTitolo}>Azioni</Text>
              </View>
              {COLONNE_REGISTRO.map((c) => {
                const attiva = ordine.key === c.key;
                return (
                  <Pressable
                    key={c.key}
                    accessibilityRole="button"
                    accessibilityLabel={`Ordina per ${c.titolo}${attiva ? (ordine.asc ? ', crescente' : ', decrescente') : ''}`}
                    onPress={() => setOrdine((o) => ({ key: c.key, asc: o.key === c.key ? !o.asc : true }))}
                    style={[styles.tabCella, { width: larghezza(c) }, c.destra && styles.tabCellaDestra]}
                  >
                    <Text style={[styles.tabTitolo, attiva && styles.tabTitoloAttivo]} numberOfLines={1}>
                      {c.titolo}
                      {attiva ? (ordine.asc ? ' ↑' : ' ↓') : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {visibili.length === 0 ? (
              <View style={styles.tabVuota}>
                <Text style={styles.testoSecondario}>Nessun movimento corrisponde alla ricerca.</Text>
              </View>
            ) : (
              visibili.map((r, i) => (
                <View
                  key={r.movimento.id}
                  style={[styles.tabRiga, i % 2 === 1 && styles.tabRigaAlterna]}
                  accessibilityRole={'row' as never}
                >
                  <View style={[styles.tabCella, styles.tabCellaAzioni, { width: LARGHEZZA_AZIONI }]}>
                    <Dropdown
                      iconOnly
                      align="start"
                      label={`Azioni movimento ${r.movimento.numero_progressivo ?? ''}`}
                      items={[
                        {
                          key: 'apri',
                          label: 'Apri dettaglio',
                          icon: 'external-link',
                          onPress: () => onDettaglio(r),
                        },
                        ...(!r.movimento.storno_di_id && r.movimento.stato_spesa !== 'STORNATA'
                          ? [
                              {
                                key: 'modifica',
                                label: 'Modifica movimento',
                                icon: 'pencil' as const,
                                onPress: () => onModifica(r),
                              },
                              {
                                key: 'storna',
                                label: 'Storna movimento',
                                icon: 'rotate-ccw' as const,
                                destructive: true,
                                onPress: () => onStorna(r),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </View>
                  {COLONNE_REGISTRO.map((c) => {
                    const v = c.valore(r);
                    const avviso = (c.key === 'giust' && !r.giustificativo.spesaCompleta) || (c.key === 'rit' && v !== '');
                    const uscita = c.key === 'imp' && r.movimento.segno !== '+';
                    const entrata = c.key === 'imp' && r.movimento.segno === '+';
                    return (
                      <View key={c.key} style={[styles.tabCella, { width: larghezza(c) }, c.destra && styles.tabCellaDestra]}>
                        <Text
                          style={[
                            styles.tabTesto,
                            c.key === 'imp' && styles.tabImporto,
                            avviso && styles.tabTestoAvviso,
                            uscita && styles.tabTestoUscita,
                            entrata && styles.importoEntrata,
                          ]}
                          numberOfLines={1}
                        >
                          {v || '—'}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ))
            )}
          </View>
        </ScrollView>

        <View style={styles.tabPiede}>
          <Text style={styles.testoSecondario}>
            {`Visualizzati ${da}–${a} di ${ordinate.length}${ordinate.length !== totale ? ` (su ${totale} totali)` : ''}`}
          </Text>
          {pagine > 1 ? <Pagination page={pagina} pageCount={pagine} onChange={setPagina} label="Pagine del registro" /> : null}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  tabBarra: { flexDirection: 'row', justifyContent: 'flex-end' },
  tabRicerca: { width: '100%', maxWidth: 420 },
  tabContenitore: {
    width: '100%',
    borderWidth: borderWidths.thin,
    borderColor: colors.border,
    borderRadius: radii.control,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  tabRiga: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget.control,
    borderBottomWidth: borderWidths.thin,
    borderBottomColor: colors.border,
  },
  tabRigaAlterna: { backgroundColor: colors.background },
  tabIntestazione: {
    minHeight: 40,
    backgroundColor: colors.background,
    borderBottomColor: colors.borderStrong,
  },
  tabCella: {
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    justifyContent: 'center',
    borderRightWidth: borderWidths.thin,
    borderRightColor: colors.border,
    alignSelf: 'stretch',
  },
  tabCellaAzioni: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[1],
  },
  tabCellaDestra: { alignItems: 'flex-end' },
  tabTitolo: { ...textStyle('support'), color: colors.text.secondary, fontWeight: '600' },
  tabTitoloAttivo: { color: colors.text.primary },
  tabTesto: { ...textStyle('support'), color: colors.text.primary },
  tabImporto: { ...tabularNumbers, fontWeight: '600' },
  tabTestoAvviso: { color: colors.semantic.warning.foreground },
  tabTestoUscita: { color: colors.semantic.error.foreground },
  tabVuota: { padding: space[6], alignItems: 'center' },
  tabPiede: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    paddingVertical: space[2],
    paddingHorizontal: space[3],
  },
  pagina: {
    gap: space[4],
    width: '100%',
  },
  cardSelettoreEsercizio: {
    padding: space[4],
    gap: space[3],
  },
  rigaEsercizio: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  badgeIconaTitolo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    flex: 1,
    minWidth: 220,
  },
  testoEsercizioBox: {
    flex: 1,
    gap: space[1],
  },
  rigaTitoloEsercizio: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space[2],
  },
  selettoreEsercizioControlli: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: space[2],
    flex: 1,
    minWidth: 260,
    justifyContent: 'flex-end',
  },
  selettoreEsercizioInput: {
    minWidth: 180,
    flex: 1,
  },
  barraStepper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    paddingTop: space[2],
    borderTopWidth: borderWidths.thin,
    borderTopColor: colors.border,
  },
  pillPasso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    minHeight: 34,
    borderRadius: radii.full,
    borderWidth: borderWidths.thin,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  pillPassoFatto: {
    backgroundColor: colors.semantic.success.background,
    borderColor: colors.border,
  },
  pillPassoPressed: {
    opacity: 0.8,
  },
  pillPassoTesto: {
    ...textStyle('support'),
    color: colors.text.secondary,
    fontWeight: '600',
  },
  pillPassoTestoFatto: {
    color: colors.semantic.success.foreground,
  },
  grigliaStatDesktop: {
    flexDirection: 'row',
    gap: space[3],
    width: '100%',
  },
  grigliaStatMobile: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
    width: '100%',
  },
  kpiCardDesktop: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thin,
    borderColor: colors.border,
    borderRadius: radii.card,
    padding: space[4],
    gap: space[1],
  },
  kpiCardMobile: {
    width: '48%',
    flexGrow: 1,
    minWidth: 150,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thin,
    borderColor: colors.border,
    borderRadius: radii.card,
    padding: space[3],
    gap: space[1],
  },
  kpiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  kpiIconBox: {
    width: 28,
    height: 28,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiIconNavy: {
    backgroundColor: colors.brand.navy,
  },
  kpiIconTeal: {
    backgroundColor: colors.brand.teal,
  },
  kpiIconViolet: {
    backgroundColor: colors.brand.blue,
  },
  kpiIconError: {
    backgroundColor: colors.semantic.error.foreground,
  },
  kpiTitolo: {
    ...textStyle('support'),
    color: colors.text.secondary,
    fontWeight: '600',
    flex: 1,
  },
  kpiValore: {
    ...textStyle('h3'),
    color: colors.text.primary,
    fontWeight: '700',
    marginTop: space[1],
  },
  kpiSub: {
    ...textStyle('support'),
    color: colors.text.secondary,
  },
  sezioneImpilata: {
    gap: space[5],
  },
  barraFiltri: {
    gap: space[3],
  },
  barraAzioniLista: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
  },
  campoRicercaFlessibile: {
    flex: 1,
    minWidth: 220,
  },
  rigaDateFiltro: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  colFiltroData: {
    flex: 1,
    minWidth: 160,
  },
  cellaImpilata: {
    gap: space[1],
  },
  cellaImpilataDestra: {
    gap: space[1],
    alignItems: 'flex-end',
  },
  importoCella: {
    ...textStyle('body'),
    ...tabularNumbers,
    fontWeight: '700',
    color: colors.text.primary,
  },
  importoEntrata: {
    color: colors.semantic.success.foreground,
  },
  importoUscita: {
    color: colors.semantic.error.foreground,
  },
  testoEvidenza: {
    ...textStyle('body'),
    fontWeight: '600',
    color: colors.text.primary,
  },
  testoPrimario: {
    ...textStyle('body'),
    color: colors.text.primary,
  },
  testoSecondario: {
    ...textStyle('secondary'),
    color: colors.text.secondary,
  },
  grigliaDocumentiRendiconto: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  boxDocRendiconto: {
    flex: 1,
    minWidth: 240,
    padding: space[4],
    backgroundColor: colors.background,
    borderRadius: radii.card,
    borderWidth: borderWidths.thin,
    borderColor: colors.border,
    gap: space[2],
  },
  rigaIntestazioneDoc: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  formModale: {
    gap: space[3],
    paddingBottom: space[2],
  },
  boxSubForm: {
    padding: space[3],
    backgroundColor: colors.background,
    borderRadius: radii.card,
    borderWidth: borderWidths.thin,
    borderColor: colors.border,
    gap: space[2],
  },
  listaCheckUnita: {
    gap: space[1],
  },
  rigaAzioniPreventivo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  rigaAzioniRapideBollettino: {
    paddingTop: space[2],
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  rigaDoppia: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  colInput: {
    flex: 1,
    minWidth: 220,
  },
  riepilogoBollettinoBox: {
    padding: space[4],
    backgroundColor: colors.background,
    borderRadius: radii.card,
    borderWidth: borderWidths.thin,
    borderColor: colors.border,
    gap: space[2],
  },
  listaRigheBollettino: {
    marginTop: space[2],
    paddingTop: space[2],
    borderTopWidth: borderWidths.thin,
    borderTopColor: colors.border,
    gap: space[2],
  },
  rigaVoceBollettino: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space[3],
    paddingVertical: space[1],
  },
  nomeVoceBollettino: {
    ...textStyle('body'),
    color: colors.text.primary,
    flex: 1,
    flexShrink: 1,
  },
  prezzoVoceBollettino: {
    ...textStyle('body'),
    color: colors.text.primary,
    fontWeight: '700',
    flexShrink: 0,
    minWidth: 140,
    textAlign: 'right',
  },
  rigaDettaglioGenerico: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space[3],
    paddingVertical: space[1],
  },
  etichettaDettaglio: {
    ...textStyle('secondary'),
    color: colors.text.secondary,
    width: 150,
    flexShrink: 0,
  },
  valoreDettaglio: {
    ...textStyle('body'),
    color: colors.text.primary,
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
  },
  sezioneRettifica: {
    gap: space[3],
  },
});
