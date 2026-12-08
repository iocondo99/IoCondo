/**
 * Logica pura per la gestione Assemblee dell'Amministratore (`/admin/assemblee` e `/admin/assemblee/[id]`, UC-10):
 * - Quorum Costitutivo ex art. 1136 c.c. (1ª e 2ª convocazione);
 * - Gestione deleghe e verifica limite legale ex art. 67 disp. att. c.c. (> 20 condòmini: max 1/5 partecipanti e 1/5 valore);
 * - Quorum Deliberativo ex art. 1136 c.c. (doppia maggioranza teste e millesimi minimi);
 * - Tabella analitica nominale per verbale con esportazione testuale;
 * - StatCard riepilogative e filtri amministratore.
 *
 * File puro (nessuna dipendenza da React Native, Expo o Supabase): testabile con `node --test`.
 */

import type { BadgeStatus } from '@iocondo/ui';
import { titoloDefaultAssemblea } from '../assemblee/assembleeLogic.ts';

export const DURATA_LINK_FIRMATO_VERBALE_SECONDI = 600;
export const SOGLIA_CONDOMINI_ART67 = 20;

export type StatoAssembleaAdmin = 'BOZZA' | 'CONVOCATA' | 'IN_CORSO' | 'CONCLUSA' | 'ANNULLATA';
export type TipoAssembleaAdmin = 'ORDINARIA' | 'STRAORDINARIA';
export type ModalitaAssembleaAdmin = 'PRESENZA' | 'ONLINE' | 'IBRIDA';
export type ModalitaPresenzaAdmin = 'PRESENZA' | 'ONLINE' | 'DELEGA' | 'ASSENTE';
export type VotoSceltaAdmin = 'FAVOREVOLE' | 'CONTRARIO' | 'ASTENUTO';
export type ConvocazioneAttiva = 'PRIMA' | 'SECONDA';
export type TipoDelibera = 'ORDINARIA' | 'STRAORDINARIA';

export interface UnitaAssembleaView {
  id: string;
  interno: string;
  palazzoNome?: string | null;
  scala?: string | null;
  piano?: number | null;
  valoreMillesimale: number;
  proprietarioId?: string | null;
  proprietarioNome?: string | null;
}

export interface PresenzaUnitaView {
  unitaId: string;
  modalita: ModalitaPresenzaAdmin;
  delegatoUtenteId?: string | null;
  delegatoNome?: string | null;
}

export interface VotoUnitaView {
  unitaId: string;
  voto: VotoSceltaAdmin;
  utenteId?: string | null;
}

export interface PuntoOdgAdminView {
  id: string;
  assembleaId: string;
  ordine: number;
  titoloPunto: string;
  descrizione?: string | null;
  votazioneAperta: boolean;
  tipoDelibera?: TipoDelibera;
  voti?: Record<string, VotoSceltaAdmin>; // unitaId -> voto
}

export interface AssembleaAdminView {
  id: string;
  condominioId: string;
  tabellaMillesimaleId: string | null;
  tabellaMillesimaleNome?: string | null;
  titolo?: string;
  data: string; // ISO
  dataPrimaConvocazione?: string | null;
  dataSecondaConvocazione?: string | null;
  luogo: string | null;
  linkMeet: string | null;
  verbaleUrl: string | null;
  stato: StatoAssembleaAdmin;
  tipo: TipoAssembleaAdmin;
  modalita: ModalitaAssembleaAdmin;
  createdAt: string;
  updatedAt: string;
  puntiOdg?: PuntoOdgAdminView[];
  totalePuntiOdg: number;
  votazioniAperte: number;
  totalePresenze?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Quorum Costitutivo ex art. 1136 c.c.
// ─────────────────────────────────────────────────────────────────────────────

export interface QuorumCostitutivoInput {
  convocazione: ConvocazioneAttiva;
  testePresenti: number;
  testeTotali: number;
  millesimiPresenti: number;
  totaleMillesimi?: number;
}

export interface QuorumCostitutivoResult {
  valido: boolean;
  convocazione: ConvocazioneAttiva;
  testePresenti: number;
  testeTotali: number;
  testeRichieste: number;
  testeSoddisfatte: boolean;
  millesimiPresenti: number;
  millesimiTotali: number;
  millesimiRichiesti: number;
  millesimiSoddisfatti: boolean;
  percentualeTeste: number;
  percentualeMillesimi: number;
  messaggio: string;
  badgeStatus: BadgeStatus;
  badgeLabel: string;
}

/**
 * Calcola la validità della costituzione dell'assemblea ex art. 1136 c.c.:
 * - 1ª Convocazione: maggioranza dei partecipanti (testePresenti > testeTotali / 2) e almeno 2/3 del valore (>= 666.67 ‰);
 * - 2ª Convocazione: almeno 1/3 dei partecipanti (testePresenti >= ceil(testeTotali / 3)) e almeno 1/3 del valore (>= 333.33 ‰).
 */
export function calcolaQuorumCostitutivo(input: QuorumCostitutivoInput): QuorumCostitutivoResult {
  const { convocazione, testePresenti, testeTotali, millesimiPresenti } = input;
  const millesimiTotali = input.totaleMillesimi && input.totaleMillesimi > 0 ? input.totaleMillesimi : 1000;

  if (testeTotali <= 0) {
    return {
      valido: false,
      convocazione,
      testePresenti,
      testeTotali: 0,
      testeRichieste: 0,
      testeSoddisfatte: false,
      millesimiPresenti,
      millesimiTotali,
      millesimiRichiesti: 0,
      millesimiSoddisfatti: false,
      percentualeTeste: 0,
      percentualeMillesimi: 0,
      messaggio: 'Nessuna unità configurata per il calcolo del quorum.',
      badgeStatus: 'error',
      badgeLabel: 'Dati insufficienti',
    };
  }

  let testeRichieste = 0;
  let millesimiRichiesti = 0;

  if (convocazione === 'PRIMA') {
    // 1ª Convocazione: maggioranza dei partecipanti e 2/3 del valore
    testeRichieste = Math.floor(testeTotali / 2) + 1;
    // 2/3 di millesimiTotali arrotondato a due decimali (es. 666.67 su 1000)
    millesimiRichiesti = Math.round(((millesimiTotali * 2) / 3) * 100) / 100;
  } else {
    // 2ª Convocazione: 1/3 dei partecipanti e 1/3 del valore
    testeRichieste = Math.ceil(testeTotali / 3);
    millesimiRichiesti = Math.round((millesimiTotali / 3) * 100) / 100;
  }

  const testeSoddisfatte = testePresenti >= testeRichieste;
  // Tolleranza standard 0.01 per arrotondamenti di virgola mobile
  const millesimiSoddisfatti = millesimiPresenti >= millesimiRichiesti - 0.01;
  const valido = testeSoddisfatte && millesimiSoddisfatti;

  const pctTeste = testeTotali > 0 ? Math.round((testePresenti / testeTotali) * 1000) / 10 : 0;
  const pctMillesimi = millesimiTotali > 0 ? Math.round((millesimiPresenti / millesimiTotali) * 1000) / 10 : 0;

  let messaggio = '';
  let badgeLabel = '';
  let badgeStatus: BadgeStatus = 'neutral';

  if (valido) {
    messaggio = `Assemblea validamente costituita in ${convocazione === 'PRIMA' ? '1ª' : '2ª'} convocazione (${testePresenti}/${testeTotali} teste, ${millesimiPresenti.toFixed(2)}/${millesimiTotali} ‰).`;
    badgeLabel = 'Assemblea validamente costituita';
    badgeStatus = 'success';
  } else if (testePresenti === 0) {
    messaggio = `Seduta deserta: nessuna presenza registrata (${convocazione === 'PRIMA' ? '1ª' : '2ª'} convocazione).`;
    badgeLabel = 'Seduta deserta';
    badgeStatus = 'error';
  } else {
    const motivi: string[] = [];
    if (!testeSoddisfatte) motivi.push(`teste insufficienti (${testePresenti}/${testeRichieste} min.)`);
    if (!millesimiSoddisfatti) motivi.push(`millesimi insufficienti (${millesimiPresenti.toFixed(2)}/${millesimiRichiesti.toFixed(2)} min.)`);
    messaggio = `Quorum costitutivo non raggiunto: ${motivi.join(', ')}.`;
    badgeLabel = 'Quorum non raggiunto';
    badgeStatus = 'error';
  }

  return {
    valido,
    convocazione,
    testePresenti,
    testeTotali,
    testeRichieste,
    testeSoddisfatte,
    millesimiPresenti,
    millesimiTotali,
    millesimiRichiesti,
    millesimiSoddisfatti,
    percentualeTeste: pctTeste,
    percentualeMillesimi: pctMillesimi,
    messaggio,
    badgeStatus,
    badgeLabel,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Controllo Deleghe ex art. 67 disp. att. c.c.
// ─────────────────────────────────────────────────────────────────────────────

export interface DelegatoCumulo {
  delegatoUtenteId: string;
  delegatoNome: string;
  unitaDelegateIds: string[];
  millesimiDelegati: number;
  quotaPropriaMillesimi: number;
  millesimiTotaliRappresentati: number;
  numeroDeleghe: number;
  superaLimite: boolean;
  motivoViolazione?: string;
}

export interface VerificaDelegheResult {
  limiteApplicabile: boolean;
  totaleCondomini: number;
  maxDelegheConsentite: number;
  maxMillesimiConsentiti: number;
  delegati: DelegatoCumulo[];
  haViolazioni: boolean;
  messaggio: string;
}

/**
 * Verifica il cumulo deleghe e il limite di legge ex art. 67 disp. att. c.c.:
 * "Se i condòmini sono più di venti, il delegato non può rappresentare più di un quinto
 * dei condòmini e del valore proporzionale."
 */
export function verificaCumuloDeleghe(
  unitaList: readonly UnitaAssembleaView[],
  presenzeMap: Readonly<Record<string, PresenzaUnitaView>>,
  totaleMillesimi = 1000,
): VerificaDelegheResult {
  // Calcolo partecipanti unici (condòmini)
  const proprietariUnici = new Set<string>();
  for (const u of unitaList) {
    if (u.proprietarioId) {
      proprietariUnici.add(u.proprietarioId);
    } else {
      proprietariUnici.add(`unita_${u.id}`);
    }
  }

  const totaleCondomini = Math.max(proprietariUnici.size, unitaList.length);
  const limiteApplicabile = totaleCondomini > SOGLIA_CONDOMINI_ART67;
  const maxDelegheConsentite = limiteApplicabile ? Math.floor(totaleCondomini / 5) : Infinity;
  const maxMillesimiConsentiti = limiteApplicabile ? Math.round((totaleMillesimi / 5) * 100) / 100 : Infinity;

  // Raccogli le deleghe per ciascun delegato
  const mappaDelegati = new Map<
    string,
    {
      nome: string;
      unitaIds: string[];
      millesimiDelegati: number;
    }
  >();

  for (const u of unitaList) {
    const p = presenzeMap[u.id];
    if (p && p.modalita === 'DELEGA' && p.delegatoUtenteId) {
      const cur = mappaDelegati.get(p.delegatoUtenteId) ?? {
        nome: p.delegatoNome || 'Condòmino Delegato',
        unitaIds: [],
        millesimiDelegati: 0,
      };
      cur.unitaIds.push(u.id);
      cur.millesimiDelegati += u.valoreMillesimale || 0;
      if (p.delegatoNome) cur.nome = p.delegatoNome;
      mappaDelegati.set(p.delegatoUtenteId, cur);
    }
  }

  // Calcola quota propria di ciascun delegato (se il delegato è proprietario di unità)
  const delegati: DelegatoCumulo[] = [];
  let haViolazioni = false;

  for (const [delegatoId, info] of mappaDelegati.entries()) {
    let quotaPropria = 0;
    for (const u of unitaList) {
      if (u.proprietarioId === delegatoId) {
        quotaPropria += u.valoreMillesimale || 0;
      }
    }

    const millesimiTotaliRappresentati = info.millesimiDelegati + quotaPropria;
    const numeroDeleghe = info.unitaIds.length;

    let supera = false;
    const motivi: string[] = [];

    if (limiteApplicabile) {
      if (numeroDeleghe > maxDelegheConsentite) {
        supera = true;
        motivi.push(`troppe deleghe (${numeroDeleghe} su max ${maxDelegheConsentite})`);
      }
      if (millesimiTotaliRappresentati > maxMillesimiConsentiti + 0.01) {
        supera = true;
        motivi.push(`valore eccessivo (${millesimiTotaliRappresentati.toFixed(2)} ‰ su max ${maxMillesimiConsentiti.toFixed(2)} ‰)`);
      }
    }

    if (supera) {
      haViolazioni = true;
    }

    delegati.push({
      delegatoUtenteId: delegatoId,
      delegatoNome: info.nome,
      unitaDelegateIds: info.unitaIds,
      millesimiDelegati: Math.round(info.millesimiDelegati * 1000) / 1000,
      quotaPropriaMillesimi: Math.round(quotaPropria * 1000) / 1000,
      millesimiTotaliRappresentati: Math.round(millesimiTotaliRappresentati * 1000) / 1000,
      numeroDeleghe,
      superaLimite: supera,
      motivoViolazione: motivi.length > 0 ? motivi.join(', ') : undefined,
    });
  }

  let messaggio = 'Deleghe conformi alla normativa.';
  if (haViolazioni) {
    messaggio = `Attenzione: superato il limite di legge ex art. 67 disp. att. c.c. (> 20 condòmini: max 1/5 partecipanti [${maxDelegheConsentite}] e 1/5 valore [${maxMillesimiConsentiti.toFixed(0)} ‰]).`;
  } else if (!limiteApplicabile) {
    messaggio = `Condominio con ${totaleCondomini} condòmini (≤ 20): limite ex lege di 1/5 non vincolante ex art. 67 disp. att. c.c.`;
  }

  return {
    limiteApplicabile,
    totaleCondomini,
    maxDelegheConsentite,
    maxMillesimiConsentiti,
    delegati,
    haViolazioni,
    messaggio,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Quorum Deliberativo ex art. 1136 c.c.
// ─────────────────────────────────────────────────────────────────────────────

export interface QuorumDeliberativoInput {
  tipoAssemblea: TipoAssembleaAdmin;
  convocazione: ConvocazioneAttiva;
  tipoDelibera?: TipoDelibera; // Se specificato, prevale sul default
  totaleMillesimiEdificio?: number;
  unitaList: readonly UnitaAssembleaView[];
  presenzeMap: Readonly<Record<string, PresenzaUnitaView>>;
  votiMap: Readonly<Record<string, VotoSceltaAdmin>>; // unitaId -> 'FAVOREVOLE' | 'CONTRARIO' | 'ASTENUTO'
}

export interface QuorumDeliberativoResult {
  approvata: boolean;
  esito: 'APPROVATA' | 'RESPINTA';
  badgeStatus: BadgeStatus;
  badgeLabel: string;
  testeFavorevoli: number;
  testeContrarie: number;
  testeAstenute: number;
  testeIntervenute: number;
  millesimiFavorevoli: number;
  millesimiContrari: number;
  millesimiAstenuti: number;
  millesimiIntervenuti: number;
  millesimiRichiesti: number;
  testeSoddisfatte: boolean;
  millesimiSoddisfatti: boolean;
  percentualeTesteFavorevoli: number;
  percentualeMillesimiFavorevoli: number;
  tipoDeliberaApplicata: TipoDelibera;
  motivazione: string;
}

/**
 * Calcola l'esito della votazione su un punto all'ordine del giorno (art. 1136 c.c.):
 * - Richiede la doppia maggioranza:
 *   1) Maggioranza degli intervenuti (teste favorevoli > maggioranza delle teste presenti/votanti);
 *   2) Quorum millesimale:
 *      * Delibera ordinaria in 2ª convocazione: almeno 1/3 del valore (>= 333.33 ‰);
 *      * Delibera straordinaria o in 1ª convocazione: almeno 1/2 del valore (>= 500.00 ‰).
 */
export function calcolaQuorumDeliberativo(input: QuorumDeliberativoInput): QuorumDeliberativoResult {
  const { tipoAssemblea, convocazione, unitaList, presenzeMap, votiMap } = input;
  const totaleMillesimiEdificio = input.totaleMillesimiEdificio || 1000;

  const tipoDeliberaApplicata: TipoDelibera =
    input.tipoDelibera || (tipoAssemblea === 'STRAORDINARIA' ? 'STRAORDINARIA' : 'ORDINARIA');

  let millesimiRichiesti = 333.33;
  if (convocazione === 'PRIMA' || tipoDeliberaApplicata === 'STRAORDINARIA') {
    millesimiRichiesti = 500.0;
  }

  // Mappa quote millesimali per unita
  const millesimiMap = new Map<string, number>();
  for (const u of unitaList) {
    millesimiMap.set(u.id, u.valoreMillesimale || 0);
  }

  let testeFavorevoli = 0;
  let testeContrarie = 0;
  let testeAstenute = 0;
  let millesimiFavorevoli = 0;
  let millesimiContrari = 0;
  let millesimiAstenuti = 0;

  for (const [unitaId, voto] of Object.entries(votiMap)) {
    // Il voto è valido solo se l'unità è presente (in sala, online o per delega)
    const pres = presenzeMap[unitaId];
    if (!pres || pres.modalita === 'ASSENTE') {
      continue;
    }
    const mm = millesimiMap.get(unitaId) || 0;

    if (voto === 'FAVOREVOLE') {
      testeFavorevoli += 1;
      millesimiFavorevoli += mm;
    } else if (voto === 'CONTRARIO') {
      testeContrarie += 1;
      millesimiContrari += mm;
    } else if (voto === 'ASTENUTO') {
      testeAstenute += 1;
      millesimiAstenuti += mm;
    }
  }

  const testeIntervenute = testeFavorevoli + testeContrarie + testeAstenute;
  const millesimiIntervenuti = millesimiFavorevoli + millesimiContrari + millesimiAstenuti;

  // Verifica maggioranza degli intervenuti (teste)
  const testeSoddisfatte = testeIntervenute > 0 && testeFavorevoli > testeIntervenute / 2;
  // Verifica quorum millesimi
  const millesimiSoddisfatti = millesimiFavorevoli >= millesimiRichiesti - 0.01;

  const approvata = testeSoddisfatte && millesimiSoddisfatti;

  const pctTeste = testeIntervenute > 0 ? Math.round((testeFavorevoli / testeIntervenute) * 1000) / 10 : 0;
  const pctMillesimi = totaleMillesimiEdificio > 0 ? Math.round((millesimiFavorevoli / totaleMillesimiEdificio) * 1000) / 10 : 0;

  let motivazione = '';
  if (approvata) {
    motivazione = `Delibera APPROVATA: maggioranza delle teste (${testeFavorevoli}/${testeIntervenute}) e ${millesimiFavorevoli.toFixed(2)} ‰ (richiesti almeno ${millesimiRichiesti.toFixed(2)} ‰).`;
  } else if (testeIntervenute === 0) {
    motivazione = 'Nessun voto registrato.';
  } else {
    const motivi: string[] = [];
    if (!testeSoddisfatte) motivi.push(`teste favorevoli insufficienti (${testeFavorevoli}/${testeIntervenute})`);
    if (!millesimiSoddisfatti) motivi.push(`millesimi favorevoli insufficienti (${millesimiFavorevoli.toFixed(2)} su ${millesimiRichiesti.toFixed(2)} ‰)`);
    motivazione = `Delibera RESPINTA: ${motivi.join(', ')}.`;
  }

  return {
    approvata,
    esito: approvata ? 'APPROVATA' : 'RESPINTA',
    badgeStatus: approvata ? 'success' : 'error',
    badgeLabel: approvata ? 'APPROVATA' : 'RESPINTA',
    testeFavorevoli,
    testeContrarie,
    testeAstenute,
    testeIntervenute,
    millesimiFavorevoli: Math.round(millesimiFavorevoli * 1000) / 1000,
    millesimiContrari: Math.round(millesimiContrari * 1000) / 1000,
    millesimiAstenuti: Math.round(millesimiAstenuti * 1000) / 1000,
    millesimiIntervenuti: Math.round(millesimiIntervenuti * 1000) / 1000,
    millesimiRichiesti,
    testeSoddisfatte,
    millesimiSoddisfatti,
    percentualeTesteFavorevoli: pctTeste,
    percentualeMillesimiFavorevoli: pctMillesimi,
    tipoDeliberaApplicata,
    motivazione,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Tabella Analitica Nominale per Verbale (UC-10)
// ─────────────────────────────────────────────────────────────────────────────

export interface RigaNominaleVerbale {
  unitaId: string;
  interno: string;
  palazzo: string;
  proprietario: string;
  statoPresenza: ModalitaPresenzaAdmin;
  delegato?: string | null;
  valoreMillesimale: number;
  votoEspresso: VotoSceltaAdmin | 'NON_ESPRESSO' | 'ASSENTE';
}

/**
 * Compone le righe analitiche nominali per la stesura del verbale di un punto ODG.
 */
export function generaTabellaNominalePunto(
  unitaList: readonly UnitaAssembleaView[],
  presenzeMap: Readonly<Record<string, PresenzaUnitaView>>,
  votiMap: Readonly<Record<string, VotoSceltaAdmin>>,
): RigaNominaleVerbale[] {
  return unitaList.map((u) => {
    const pres = presenzeMap[u.id];
    const presente = pres && pres.modalita !== 'ASSENTE';
    const voto = votiMap[u.id];

    let votoEspresso: RigaNominaleVerbale['votoEspresso'] = 'ASSENTE';
    if (presente) {
      votoEspresso = voto || 'NON_ESPRESSO';
    }

    return {
      unitaId: u.id,
      interno: u.interno,
      palazzo: u.palazzoNome || '-',
      proprietario: u.proprietarioNome || 'Proprietario non registrato',
      statoPresenza: pres?.modalita || 'ASSENTE',
      delegato: pres?.modalita === 'DELEGA' ? pres.delegatoNome || 'Delegato' : null,
      valoreMillesimale: u.valoreMillesimale,
      votoEspresso,
    };
  });
}

/**
 * Genera il report testuale formattato del punto ODG da inserire nel verbale assembleare.
 */
export function esportaTestoVerbalePunto(
  titoloAssemblea: string,
  punto: PuntoOdgAdminView,
  esito: QuorumDeliberativoResult,
  righeNominali: readonly RigaNominaleVerbale[],
): string {
  const dataTesto = new Date().toLocaleDateString('it-IT');
  const righeTesto = righeNominali.map((r) => {
    const delegatoInfo = r.delegato ? ` (per delega a ${r.delegato})` : '';
    return `- Int. ${r.interno} (${r.proprietario}${delegatoInfo}) - ${r.valoreMillesimale.toFixed(2)} ‰: ${r.votoEspresso}`;
  });

  return [
    `VERBALE DELIBERAZIONE - PUNTO N. ${punto.ordine}`,
    `Assemblea: ${titoloAssemblea}`,
    `Oggetto: ${punto.titoloPunto}`,
    punto.descrizione ? `Proposta di delibera: ${punto.descrizione}` : '',
    '',
    `ESITO VOTAZIONE: ${esito.esito}`,
    `Dettaglio teste: Favorevoli ${esito.testeFavorevoli}, Contrari ${esito.testeContrarie}, Astenuti ${esito.testeAstenute} (Totale intervenuti: ${esito.testeIntervenute})`,
    `Dettaglio millesimi: Favorevoli ${esito.millesimiFavorevoli.toFixed(2)} ‰, Contrari ${esito.millesimiContrari.toFixed(2)} ‰, Astenuti ${esito.millesimiAstenuti.toFixed(2)} ‰ (Quorum richiesto: ${esito.millesimiRichiesti.toFixed(2)} ‰)`,
    `Motivazione: ${esito.motivazione}`,
    '',
    'TABELLA NOMINALE DEI VOTI ESPRESSI:',
    ...righeTesto,
    '',
    `Data registrazione: ${dataTesto}`,
  ]
    .filter((linea) => linea !== undefined)
    .join('\n');
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. StatCard e Filtri Elenco Assemblee Amministratore
// ─────────────────────────────────────────────────────────────────────────────

export interface RiepilogoAssembleeAdmin {
  prossimaAssemblea: AssembleaAdminView | null;
  totaleAnno: number;
  votazioniAperte: number;
  totaleBozze: number;
  totaleConcluse: number;
}

export interface FiltriAssembleeAdmin {
  stato: 'tutte' | 'convocate' | 'in_corso' | 'concluse' | 'bozze';
  ricerca: string;
}

/**
 * Calcola il riepilogo per le 3 StatCard dell'Amministratore:
 * - "Prossima assemblea": data convocazione, tipo, icona `calendar`, tessera blu;
 * - "Assemblee dell'anno": totale assemblee svolte o convocate nell'anno solare, icona `users`, tessera navy;
 * - "Votazioni aperte": conteggio punti ODG attualmente in votazione attiva, icona `vote` (o `check-square`), tessera teal.
 */
export function riepilogoAssembleeAdmin(
  assemblee: readonly AssembleaAdminView[],
  annoRiferimento = new Date().getFullYear(),
): RiepilogoAssembleeAdmin {
  let prossima: AssembleaAdminView | null = null;
  let minDataProssima = Infinity;
  const adessoIso = new Date().toISOString();

  let totaleAnno = 0;
  let votazioniAperte = 0;
  let totaleBozze = 0;
  let totaleConcluse = 0;

  for (const a of assemblee) {
    const dataObj = new Date(a.data);
    const anno = isNaN(dataObj.getFullYear()) ? 0 : dataObj.getFullYear();

    if (anno === annoRiferimento) {
      totaleAnno += 1;
    }

    if (a.stato === 'BOZZA') {
      totaleBozze += 1;
    } else if (a.stato === 'CONCLUSA') {
      totaleConcluse += 1;
    }

    // Punti con votazione aperta
    if (a.puntiOdg) {
      for (const p of a.puntiOdg) {
        if (p.votazioneAperta) {
          votazioniAperte += 1;
        }
      }
    } else if (a.votazioniAperte) {
      votazioniAperte += a.votazioniAperte;
    }

    // Prossima assemblea convocata futura
    if (a.stato === 'CONVOCATA' || a.stato === 'IN_CORSO') {
      const ms = dataObj.getTime();
      if (!isNaN(ms) && ms >= new Date(adessoIso).getTime() - 24 * 3600 * 1000) {
        if (ms < minDataProssima) {
          minDataProssima = ms;
          prossima = a;
        }
      }
    }
  }

  // Fallback se nessuna assemblea futura: prendi la prima CONVOCATA o IN_CORSO più recente
  if (!prossima) {
    prossima = assemblee.find((a) => a.stato === 'IN_CORSO' || a.stato === 'CONVOCATA') ?? null;
  }

  return {
    prossimaAssemblea: prossima,
    totaleAnno,
    votazioniAperte,
    totaleBozze,
    totaleConcluse,
  };
}

/**
 * Filtra e ordina le assemblee per la schermata amministratore.
 */
export function filtraAssembleeAdmin(
  assemblee: readonly AssembleaAdminView[],
  filtri: FiltriAssembleeAdmin,
): AssembleaAdminView[] {
  const query = filtri.ricerca.trim().toLowerCase();

  return assemblee.filter((a) => {
    // Filtro stato
    if (filtri.stato === 'convocate' && a.stato !== 'CONVOCATA') return false;
    if (filtri.stato === 'in_corso' && a.stato !== 'IN_CORSO') return false;
    if (filtri.stato === 'concluse' && a.stato !== 'CONCLUSA') return false;
    if (filtri.stato === 'bozze' && a.stato !== 'BOZZA') return false;

    // Filtro ricerca
    if (query) {
      const matchTitolo = a.titolo ? a.titolo.toLowerCase().includes(query) : false;
      const matchTipo = a.tipo.toLowerCase().includes(query);
      const matchLuogo = a.luogo ? a.luogo.toLowerCase().includes(query) : false;
      const matchStato = a.stato.toLowerCase().includes(query);
      const matchPunti = a.puntiOdg
        ? a.puntiOdg.some((p) => p.titoloPunto.toLowerCase().includes(query))
        : false;

      if (!matchTitolo && !matchTipo && !matchLuogo && !matchStato && !matchPunti) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Valida i dati di una nuova assemblea.
 * La 1ª convocazione è obbligatoria; la 2ª convocazione è opzionale e, se presente, deve essere successiva alla 1ª.
 */
export function validaNuovaAssemblea(input: {
  tipo?: string;
  titolo?: string;
  dataPrimaConvocazione?: string;
  dataSecondaConvocazione?: string | null;
  modalita?: string;
  luogo?: string;
  linkMeet?: string;
  tabellaMillesimaleId?: string;
}): { valido: boolean; errori: Record<string, string> } {
  const errori: Record<string, string> = {};

  if (!input.tipo || (input.tipo !== 'ORDINARIA' && input.tipo !== 'STRAORDINARIA')) {
    errori.tipo = 'Seleziona il tipo di assemblea (Ordinaria o Straordinaria).';
  }

  if (input.titolo !== undefined) {
    const titoloTrim = input.titolo.trim();
    if (titoloTrim.length < 3) {
      errori.titolo = 'Inserisci il titolo dell’assemblea (almeno 3 caratteri).';
    } else if (titoloTrim.length > 160) {
      errori.titolo = 'Il titolo dell’assemblea non può superare i 160 caratteri.';
    }
  }

  const primaRaw = input.dataPrimaConvocazione?.trim() ?? '';
  if (primaRaw.length === 0) {
    errori.dataPrimaConvocazione = 'Inserisci la data e l’ora della 1ª convocazione.';
  }

  const secondaRaw = input.dataSecondaConvocazione?.trim() ?? '';
  if (secondaRaw.length > 0) {
    const t2 = new Date(secondaRaw).getTime();
    if (Number.isNaN(t2)) {
      errori.dataSecondaConvocazione = 'Inserisci una data e un’ora valide per la 2ª convocazione.';
    } else if (primaRaw.length > 0) {
      const t1 = new Date(primaRaw).getTime();
      if (!Number.isNaN(t1) && t2 <= t1) {
        errori.dataSecondaConvocazione = 'La 2ª convocazione deve essere successiva alla 1ª convocazione.';
      }
    }
  }

  if (input.modalita === 'ONLINE' || input.modalita === 'IBRIDA') {
    if (!input.linkMeet || !input.linkMeet.startsWith('https://')) {
      errori.linkMeet = 'Inserisci un link video valido (es. https://meet.google.com/...).';
    }
  }

  if (input.modalita === 'PRESENZA' || input.modalita === 'IBRIDA') {
    if (!input.luogo || input.luogo.trim().length < 3) {
      errori.luogo = 'Inserisci il luogo di svolgimento della riunione.';
    }
  }

  return {
    valido: Object.keys(errori).length === 0,
    errori,
  };
}

/**
 * Formatta il campo `luogo` includendo 1ª convocazione ed eventuale 2ª convocazione opzionale.
 * Se `includiTitoloInLuogo` è attivo (fallback senza colonna DB dedicata) e il titolo è personalizzato,
 * antepone `Titolo: ... | `.
 */
export function formattaLuogoConvocazioni(input: {
  dataPrimaConvocazione: string;
  dataSecondaConvocazione?: string | null;
  luogo: string;
  titolo?: string | null;
  tipo?: string | null;
  includiTitoloInLuogo?: boolean;
}): string {
  const d1 = input.dataPrimaConvocazione.trim().replace('T', ' ore ');
  const d2 = input.dataSecondaConvocazione?.trim()
    ? input.dataSecondaConvocazione.trim().replace('T', ' ore ')
    : '';
  const luogo = input.luogo.trim();
  const base = d2
    ? `1ª conv.: ${d1} - 2ª conv.: ${d2}. Luogo: ${luogo}`
    : `1ª conv.: ${d1}. Luogo: ${luogo}`;

  const titoloPulito = input.titolo?.trim();
  if (
    input.includiTitoloInLuogo &&
    titoloPulito &&
    titoloPulito !== titoloDefaultAssemblea(input.tipo)
  ) {
    return `Titolo: ${titoloPulito.replace(/\|/g, '-')} | ${base}`;
  }
  return base;
}

/**
 * Estrae l'eventuale data ISO della 2ª convocazione dal testo salvato in `luogo`.
 */
export function estraiSecondaConvocazioneDaLuogo(luogo: string | null | undefined): string | null {
  if (!luogo) return null;
  const match = /2ª\s*conv\.:\s*(\d{4}-\d{2}-\d{2})\s+ore\s+(\d{2}:\d{2})/.exec(luogo);
  if (!match || !match[1] || !match[2]) return null;
  const parsed = new Date(`${match[1]}T${match[2]}`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/**
 * Helper per etichette e badge di stato assemblea.
 */
export function badgeStatoAssembleaAdmin(stato: StatoAssembleaAdmin): {
  label: string;
  status: BadgeStatus;
} {
  switch (stato) {
    case 'BOZZA':
      return { label: 'Bozza', status: 'neutral' };
    case 'CONVOCATA':
      return { label: 'Convocata', status: 'info' };
    case 'IN_CORSO':
      return { label: 'In corso', status: 'warning' };
    case 'CONCLUSA':
      return { label: 'Conclusa', status: 'success' };
    case 'ANNULLATA':
      return { label: 'Annullata', status: 'error' };
    default:
      return { label: stato, status: 'neutral' };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Generazione Verbale Riassuntivo A4 (HTML per PDF / stampa)
// ─────────────────────────────────────────────────────────────────────────────

function escapeHtmlVerbale(valore: string | null | undefined): string {
  if (!valore) return '';
  return String(valore)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface VerbaleAssembleaPdfInput {
  condominioNome: string;
  condominioIndirizzo?: string | null;
  condominioCitta?: string | null;
  assemblea: AssembleaAdminView;
  convocazione: ConvocazioneAttiva;
  unitaList: readonly UnitaAssembleaView[];
  presenzeMap: Readonly<Record<string, PresenzaUnitaView>>;
  puntiOdg: readonly PuntoOdgAdminView[];
  votiPerPunto: Readonly<Record<string, Readonly<Record<string, VotoSceltaAdmin>>>>;
  tipiDeliberaPunti?: Readonly<Record<string, TipoDelibera>>;
  totaleMillesimi?: number;
  dataGenerazione?: Date;
}

/**
 * Costruisce il nome file sicuro per l'esportazione PDF del verbale assembleare.
 */
export function nomeFileVerbaleAssemblea(input: {
  titolo?: string | null;
  tipo: TipoAssembleaAdmin;
  data: string;
}): string {
  const titoloGrezzo = input.titolo?.trim() || titoloDefaultAssemblea(input.tipo);
  const slug = titoloGrezzo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const d = new Date(input.data);
  const dataIso = Number.isNaN(d.getTime())
    ? new Date().toISOString().slice(0, 10)
    : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  return `verbale-${slug || 'assemblea'}-${dataIso}.pdf`;
}

function formattaDataOraVerbale(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('it-IT', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function etichettaPresenzaVerbale(pres: PresenzaUnitaView | undefined): string {
  if (!pres || pres.modalita === 'ASSENTE') return 'Assente';
  if (pres.modalita === 'DELEGA') {
    return pres.delegatoNome ? `Delega a ${pres.delegatoNome}` : 'Per delega';
  }
  return 'Presente';
}

function etichettaVotoVerbale(voto: RigaNominaleVerbale['votoEspresso']): string {
  switch (voto) {
    case 'FAVOREVOLE':
      return 'Favorevole';
    case 'CONTRARIO':
      return 'Contrario';
    case 'ASTENUTO':
      return 'Astenuto';
    case 'NON_ESPRESSO':
      return 'Non espresso';
    case 'ASSENTE':
      return 'Assente';
  }
}

/**
 * Genera il documento HTML A4 pronto per esportazione PDF / stampa dell'assemblea conclusa:
 * - Intestazione con condominio, titolo, tipo, data/ora, convocazione, luogo e tabella millesimale;
 * - Sezione 1: Appello, Presenze, Deleghe e Quorum Costitutivo (art. 1136 c.c. e art. 67 disp. att. c.c.);
 * - Sezione 2: Ordine del Giorno, Votazioni Nominali ed Esiti per ogni punto ODG;
 * - Sezione 3: Chiusura della Seduta e riquadri firme Presidente e Segretario.
 */
export function generaHtmlVerbaleAssemblea(input: VerbaleAssembleaPdfInput): string {
  const totaleMillesimi =
    input.totaleMillesimi && input.totaleMillesimi > 0 ? input.totaleMillesimi : 1000;
  const dataGen = input.dataGenerazione ?? new Date();
  const dataGenFmt = dataGen.toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  let testePresenti = 0;
  let millesimiPresenti = 0;
  for (const u of input.unitaList) {
    const p = input.presenzeMap[u.id];
    if (p && p.modalita !== 'ASSENTE') {
      testePresenti += 1;
      millesimiPresenti += u.valoreMillesimale || 0;
    }
  }

  const quorumCost = calcolaQuorumCostitutivo({
    convocazione: input.convocazione,
    testePresenti,
    testeTotali: input.unitaList.length,
    millesimiPresenti,
    totaleMillesimi,
  });

  const delegheInfo = verificaCumuloDeleghe(input.unitaList, input.presenzeMap, totaleMillesimi);

  const titoloAssemblea =
    input.assemblea.titolo?.trim() || titoloDefaultAssemblea(input.assemblea.tipo);
  const tipoEtichetta =
    input.assemblea.tipo === 'STRAORDINARIA' ? 'Assemblea Straordinaria' : 'Assemblea Ordinaria';
  const convocazioneEtichetta =
    input.convocazione === 'PRIMA' ? '1ª Convocazione' : '2ª Convocazione';
  const indirizzoCompleto = [input.condominioIndirizzo, input.condominioCitta]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(' — ');

  const righePresenzeHtml = input.unitaList
    .map((u) => {
      const pres = input.presenzeMap[u.id];
      const statoPres = etichettaPresenzaVerbale(pres);
      const presente = Boolean(pres && pres.modalita !== 'ASSENTE');
      const edificioScala = [u.palazzoNome, u.scala].filter(Boolean).join(' · ') || '—';
      return `
        <tr>
          <td>Int. ${escapeHtmlVerbale(u.interno)}</td>
          <td>${escapeHtmlVerbale(edificioScala)}</td>
          <td>${escapeHtmlVerbale(u.proprietarioNome || 'Proprietario non registrato')}</td>
          <td class="num">${(u.valoreMillesimale || 0).toFixed(2)} ‰</td>
          <td><span class="pill ${presente ? 'pill-ok' : 'pill-muted'}">${escapeHtmlVerbale(statoPres)}</span></td>
        </tr>`;
    })
    .join('');

  const puntiOrdinati = [...input.puntiOdg].sort((a, b) => a.ordine - b.ordine);

  const puntiHtml =
    puntiOrdinati.length === 0
      ? '<p class="muted-box">Nessun punto all’Ordine del Giorno registrato per questa seduta.</p>'
      : puntiOrdinati
          .map((punto) => {
            const votiPunto = input.votiPerPunto[punto.id] ?? {};
            const tipoDelibera =
              input.tipiDeliberaPunti?.[punto.id] ??
              punto.tipoDelibera ??
              (input.assemblea.tipo === 'STRAORDINARIA' ? 'STRAORDINARIA' : 'ORDINARIA');
            const esito = calcolaQuorumDeliberativo({
              tipoAssemblea: input.assemblea.tipo,
              convocazione: input.convocazione,
              tipoDelibera,
              totaleMillesimiEdificio: totaleMillesimi,
              unitaList: input.unitaList,
              presenzeMap: input.presenzeMap,
              votiMap: votiPunto,
            });
            const righeNominali = generaTabellaNominalePunto(
              input.unitaList,
              input.presenzeMap,
              votiPunto,
            );

            const righeVotiHtml = righeNominali
              .map((r) => {
                const delegaNota = r.delegato ? ` (delega a ${r.delegato})` : '';
                const classeVoto =
                  r.votoEspresso === 'FAVOREVOLE'
                    ? 'pill-ok'
                    : r.votoEspresso === 'CONTRARIO'
                      ? 'pill-err'
                      : r.votoEspresso === 'ASTENUTO'
                        ? 'pill-warn'
                        : 'pill-muted';
                return `
                  <tr>
                    <td>Int. ${escapeHtmlVerbale(r.interno)}</td>
                    <td>${escapeHtmlVerbale(r.proprietario)}${escapeHtmlVerbale(delegaNota)}</td>
                    <td class="num">${r.valoreMillesimale.toFixed(2)} ‰</td>
                    <td><span class="pill ${classeVoto}">${escapeHtmlVerbale(etichettaVotoVerbale(r.votoEspresso))}</span></td>
                  </tr>`;
              })
              .join('');

            return `
              <div class="odg-block">
                <div class="odg-header">
                  <div>
                    <div class="odg-kicker">Punto n. ${punto.ordine} · Delibera ${tipoDelibera === 'STRAORDINARIA' ? 'Straordinaria' : 'Ordinaria'}</div>
                    <h3>${escapeHtmlVerbale(punto.titoloPunto)}</h3>
                  </div>
                  <span class="badge ${esito.approvata ? 'badge-ok' : 'badge-err'}">${escapeHtmlVerbale(esito.esito)}</span>
                </div>
                ${
                  punto.descrizione
                    ? `<p class="odg-desc">${escapeHtmlVerbale(punto.descrizione)}</p>`
                    : ''
                }
                <div class="summary-grid">
                  <div class="summary-cell">
                    <span class="lbl">Favorevoli</span>
                    <span class="val">${esito.testeFavorevoli} teste · ${esito.millesimiFavorevoli.toFixed(2)} ‰</span>
                  </div>
                  <div class="summary-cell">
                    <span class="lbl">Contrari</span>
                    <span class="val">${esito.testeContrarie} teste · ${esito.millesimiContrari.toFixed(2)} ‰</span>
                  </div>
                  <div class="summary-cell">
                    <span class="lbl">Astenuti</span>
                    <span class="val">${esito.testeAstenute} teste · ${esito.millesimiAstenuti.toFixed(2)} ‰</span>
                  </div>
                  <div class="summary-cell">
                    <span class="lbl">Quorum richiesto</span>
                    <span class="val">&gt; 50% teste · ${esito.millesimiRichiesti.toFixed(2)} ‰</span>
                  </div>
                </div>
                <p class="motivazione">${escapeHtmlVerbale(esito.motivazione)}</p>
                <table>
                  <thead>
                    <tr>
                      <th>Unità</th>
                      <th>Condòmino / Delega</th>
                      <th class="num">Millesimi</th>
                      <th>Voto espresso</th>
                    </tr>
                  </thead>
                  <tbody>${righeVotiHtml}</tbody>
                </table>
              </div>`;
          })
          .join('');

  return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>Verbale — ${escapeHtmlVerbale(titoloAssemblea)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0F172A;
      font-size: 11px;
      line-height: 1.45;
      margin: 0;
      padding: 0;
      background: #FFFFFF;
    }
    .doc-header {
      border-bottom: 2px solid #0D3B66;
      padding-bottom: 12px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .condo-name {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #0D3B66;
    }
    .condo-addr {
      font-size: 10px;
      color: #475569;
      margin-top: 2px;
    }
    h1 {
      font-size: 18px;
      color: #0D3B66;
      margin: 6px 0 4px 0;
    }
    .subtitle {
      font-size: 11px;
      color: #475569;
      margin: 0;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 16px;
      background: #F8FAFC;
      border: 1px solid #E5E7EB;
      border-radius: 6px;
      padding: 10px 12px;
      margin-bottom: 18px;
    }
    .meta-item .lbl {
      display: block;
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: #64748B;
      font-weight: 600;
    }
    .meta-item .val {
      font-size: 11px;
      color: #0F172A;
      font-weight: 600;
    }
    h2 {
      font-size: 13px;
      color: #0D3B66;
      border-left: 3px solid #0A79AB;
      padding-left: 8px;
      margin: 18px 0 10px 0;
    }
    h3 {
      font-size: 12px;
      color: #0F172A;
      margin: 2px 0 0 0;
    }
    .quorum-box {
      border: 1px solid #CBD5E1;
      border-radius: 6px;
      padding: 10px 12px;
      background: #F8FAFC;
      margin-bottom: 10px;
      break-inside: avoid;
    }
    .quorum-box.ok { border-color: #86EFAC; background: #F0FDF4; }
    .quorum-box.err { border-color: #FCA5A5; background: #FEF2F2; }
    .quorum-title {
      font-weight: 700;
      font-size: 11px;
      color: #0F172A;
      margin-bottom: 4px;
    }
    .note-line {
      font-size: 10px;
      color: #475569;
      margin: 4px 0 10px 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6px;
      margin-bottom: 12px;
      font-size: 10px;
    }
    th, td {
      border: 1px solid #E5E7EB;
      padding: 5px 7px;
      text-align: left;
      vertical-align: middle;
    }
    th {
      background: #F1F5F9;
      color: #0D3B66;
      font-weight: 600;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .badge {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.03em;
      white-space: nowrap;
    }
    .badge-ok { background: #DCFCE7; color: #15803D; border: 1px solid #86EFAC; }
    .badge-err { background: #FEE2E2; color: #B91C1C; border: 1px solid #FCA5A5; }
    .badge-stato { background: #E0F2FE; color: #0369A1; border: 1px solid #BAE6FD; }
    .pill {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 9.5px;
      font-weight: 600;
      white-space: nowrap;
    }
    .pill-ok { background: #F0FDF4; color: #15803D; }
    .pill-err { background: #FEF2F2; color: #B91C1C; }
    .pill-warn { background: #FFFBEB; color: #B45309; }
    .pill-muted { background: #F1F5F9; color: #475569; }
    .odg-block {
      border: 1px solid #E5E7EB;
      border-radius: 6px;
      padding: 10px 12px;
      margin-bottom: 14px;
      break-inside: avoid;
    }
    .odg-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 6px;
    }
    .odg-kicker {
      font-size: 9.5px;
      text-transform: uppercase;
      color: #0A79AB;
      font-weight: 700;
    }
    .odg-desc {
      margin: 4px 0 8px 0;
      color: #475569;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
      margin: 6px 0;
    }
    .summary-cell {
      background: #F8FAFC;
      border: 1px solid #E5E7EB;
      border-radius: 4px;
      padding: 5px 7px;
    }
    .summary-cell .lbl {
      display: block;
      font-size: 9px;
      color: #64748B;
    }
    .summary-cell .val {
      font-size: 10px;
      font-weight: 600;
      color: #0F172A;
    }
    .motivazione {
      font-size: 10px;
      color: #334155;
      margin: 6px 0;
      font-weight: 500;
    }
    .muted-box {
      padding: 10px;
      background: #F8FAFC;
      border: 1px solid #E5E7EB;
      border-radius: 6px;
      color: #64748B;
    }
    .firme-section {
      margin-top: 22px;
      padding-top: 12px;
      border-top: 1px solid #CBD5E1;
      break-inside: avoid;
    }
    .firme-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 28px;
      margin-top: 14px;
    }
    .firma-box {
      border-top: 1px solid #475569;
      padding-top: 6px;
      margin-top: 34px;
      font-size: 10px;
      color: #334155;
      text-align: center;
    }
    .doc-footer {
      margin-top: 16px;
      font-size: 9px;
      color: #64748B;
      text-align: right;
    }
  </style>
</head>
<body>
  <header class="doc-header">
    <div>
      <div class="condo-name">${escapeHtmlVerbale(input.condominioNome)}</div>
      ${indirizzoCompleto ? `<div class="condo-addr">${escapeHtmlVerbale(indirizzoCompleto)}</div>` : ''}
      <h1>Verbale Riassuntivo — ${escapeHtmlVerbale(titoloAssemblea)}</h1>
      <p class="subtitle">${escapeHtmlVerbale(tipoEtichetta)} · ${escapeHtmlVerbale(formattaDataOraVerbale(input.assemblea.data))}</p>
    </div>
    <span class="badge badge-stato">CONCLUSA</span>
  </header>

  <section class="meta-grid">
    <div class="meta-item">
      <span class="lbl">Convocazione valida applicata</span>
      <span class="val">${escapeHtmlVerbale(convocazioneEtichetta)}</span>
    </div>
    <div class="meta-item">
      <span class="lbl">Tabella millesimale di riferimento</span>
      <span class="val">${escapeHtmlVerbale(input.assemblea.tabellaMillesimaleNome || 'Tabella Generale (1000 ‰)')}</span>
    </div>
    <div class="meta-item">
      <span class="lbl">Luogo e convocazioni</span>
      <span class="val">${escapeHtmlVerbale(input.assemblea.luogo || 'Sede in presenza')}</span>
    </div>
    <div class="meta-item">
      <span class="lbl">Unità partecipanti / Punti ODG</span>
      <span class="val">${input.unitaList.length} unità · ${puntiOrdinati.length} punti all'ODG</span>
    </div>
  </section>

  <h2>1. Appello, Presenze, Deleghe e Quorum Costitutivo (Art. 1136 c.c.)</h2>
  <div class="quorum-box ${quorumCost.valido ? 'ok' : 'err'}">
    <div class="quorum-title">${escapeHtmlVerbale(quorumCost.badgeLabel)}</div>
    <div>${escapeHtmlVerbale(quorumCost.messaggio)}</div>
  </div>
  <p class="note-line">
    Controllo deleghe ex art. 67 disp. att. c.c.: ${escapeHtmlVerbale(delegheInfo.messaggio)}
  </p>
  <table>
    <thead>
      <tr>
        <th>Unità</th>
        <th>Palazzo / Scala</th>
        <th>Proprietario</th>
        <th class="num">Millesimi</th>
        <th>Presenza / Delega</th>
      </tr>
    </thead>
    <tbody>${righePresenzeHtml}</tbody>
  </table>

  <h2>2. Ordine del Giorno, Votazioni Nominali ed Esiti (Art. 1136 c.c.)</h2>
  ${puntiHtml}

  <section class="firme-section">
    <h2>3. Chiusura della Seduta e Sottoscrizioni</h2>
    <p class="note-line">
      Esaurita la discussione di tutti i punti all'Ordine del Giorno, la seduta viene dichiarata formalmente conclusa.
      Il presente verbale riassuntivo viene redatto per la stampa, la sottoscrizione e la successiva archiviazione nel fascicolo condominiale.
    </p>
    <div class="firme-grid">
      <div class="firma-box">Il Presidente dell'Assemblea<br />(Firma)</div>
      <div class="firma-box">Il Segretario dell'Assemblea<br />(Firma)</div>
    </div>
    <div class="doc-footer">Documento riepilogativo generato da ioCondo il ${escapeHtmlVerbale(dataGenFmt)}</div>
  </section>
</body>
</html>`;
}
