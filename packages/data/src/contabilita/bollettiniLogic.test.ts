import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  approvaPreventivo,
  assertEmissioneRateConsentita,
  assertModificaBollettinoConsentita,
  assertPreventivoModificabile,
  calcolaScadenzePianoRate,
  calcolaTotalePreventivoDaVoci,
  classificaERaggruppaBollettini,
  creaNuovaVersionePreventivo,
  emettiBollettino,
  ErroreBollettinoEmessoImmutabile,
  ErroreControlliEmissioneBollettino,
  ErroreFondoSpecialeMancante,
  ErrorePreventivoImmutabile,
  ErrorePreventivoNonApprovato,
  ErroreTransizioneBollettinoNonValida,
  ErroreTransizionePreventivoNonValida,
  eseguiControlliPreEmissione,
  formattaNumeroOrdinaleRata,
  generaCsvTabella,
  generaPianoRate,
  generaPianoRateSpesaStraordinaria,
  individuaBollettiniImpattatiDaRicalcolo,
  isBollettinoScaduto,
  normalizzaStatoBollettino,
  normalizzaStatoPreventivo,
  preparaBollettiniConguaglio,
  preparaNotificheBollettinoEmesso,
  raggruppaRateInBollettini,
  registraIncassoSuBollettino,
  rettificaBollettinoEmesso,
  ripartisciTotaleSuRigheBollettino,
  risolviSoggettoPaganteUnita,
  validaEmissioneRateDaPreventivo,
  validaModificaBollettino,
  validaTransizioneStatoBollettino,
  validaTransizioneStatoPreventivo,
  verificaAnomalieBollettino,
  verificaBollettino,
} from './bollettiniLogic.ts';
import { createContabilitaService } from './contabilitaService.ts';
import type { TypedSupabaseClient } from '@iocondo/supabase-client';

// ============================================================================
// 1. CICLO DI VITA DEL PREVENTIVO (RC-D2, RC-D5)
// ============================================================================

describe('Ciclo di vita del preventivo: bozza -> approvato -> superato (RC-D2, RC-D5)', () => {
  it('normalizza gli stati preventivo sia maiuscoli sia minuscoli', () => {
    assert.equal(normalizzaStatoPreventivo('bozza'), 'BOZZA');
    assert.equal(normalizzaStatoPreventivo('APPROVATO'), 'APPROVATO');
    assert.equal(normalizzaStatoPreventivo('superato'), 'SUPERATO');
    assert.throws(() => normalizzaStatoPreventivo('INVALIDO'), TypeError);
  });

  it('consente solo le transizioni BOZZA -> APPROVATO e APPROVATO -> SUPERATO', () => {
    assert.equal(validaTransizioneStatoPreventivo('bozza', 'approvato').valido, true);
    assert.equal(validaTransizioneStatoPreventivo('approvato', 'superato').valido, true);

    assert.equal(validaTransizioneStatoPreventivo('BOZZA', 'SUPERATO').valido, false);
    assert.equal(validaTransizioneStatoPreventivo('APPROVATO', 'BOZZA').valido, false);
    assert.equal(validaTransizioneStatoPreventivo('SUPERATO', 'APPROVATO').valido, false);
  });

  it('calcola il totale del preventivo in centesimi interi dalle singole voci (RC-D2)', () => {
    const totale = calcolaTotalePreventivoDaVoci([
      { descrizione: 'Pulizia scale', importoPrevistoCent: 350_000 },
      { descrizione: 'Luce e forza motrice', importoPrevistoCent: 250_000 },
      { descrizione: 'Manutenzione ascensore', importoPrevistoCent: 400_000 },
    ]);
    assert.equal(totale, 1_000_000); // 10.000,00 €
  });

  it('approva un preventivo in bozza richiedendo obbligatoriamente data assemblea e delibera (RC-D2)', () => {
    const bozza = {
      id: 'prev-v1',
      condominio_id: 'condo-1',
      esercizio_id: 'es-2026',
      gestione_id: 'gest-ord-2026',
      versione: 1,
      stato: 'bozza' as const,
      totale_previsto_centesimi: 1_000_000,
      autore_id: 'admin-1',
    };

    // Mancanza data assemblea -> errore
    assert.throws(
      () =>
        approvaPreventivo({
          preventivo: bozza,
          dataAssemblea: '',
          deliberaRiferimento: 'Delibera n. 3/2026',
        }),
      /data dell'assemblea/,
    );

    // Mancanza delibera -> errore
    assert.throws(
      () =>
        approvaPreventivo({
          preventivo: bozza,
          dataAssemblea: '2026-02-15',
          deliberaRiferimento: '',
        }),
      /delibera assembleare/,
    );

    const esito = approvaPreventivo({
      preventivo: bozza,
      dataAssemblea: '2026-02-15',
      deliberaRiferimento: 'Verbale Assemblea 15/02/2026 - Punto 2 OdG',
      autoreId: 'admin-1',
      timestampIso: '2026-02-15T20:30:00.000Z',
    });

    assert.equal(esito.preventivoApprovato.stato, 'APPROVATO');
    assert.equal(esito.preventivoApprovato.data_approvazione, '2026-02-15');
    assert.equal(
      esito.preventivoApprovato.delibera_approvazione,
      'Verbale Assemblea 15/02/2026 - Punto 2 OdG',
    );
    assert.equal(esito.preventivoSuperato, null);
    assert.equal(esito.eventoAudit.azione, 'APPROVAZIONE_PREVENTIVO');
    assert.equal(esito.eventoAudit.recordId, 'prev-v1');
  });

  it('gestisce le variazioni in corso d’esercizio creando una nuova versione e passando la precedente a SUPERATO senza sovrascriverla (RC-D5)', () => {
    const v1Approvato = {
      id: 'prev-v1',
      condominio_id: 'condo-1',
      esercizio_id: 'es-2026',
      gestione_id: 'gest-ord-2026',
      versione: 1,
      stato: 'APPROVATO' as const,
      totale_previsto_centesimi: 1_000_000, // 10.000,00 €
      data_approvazione: '2026-02-15',
      delibera_approvazione: 'Delibera n. 2/2026',
      autore_id: 'admin-1',
    };

    // Un preventivo APPROVATO non può essere modificato direttamente
    assert.throws(() => assertPreventivoModificabile(v1Approvato), ErrorePreventivoImmutabile);

    // Creazione nuova versione v2 approvata subito che sostituisce v1
    const esitoV2 = creaNuovaVersionePreventivo({
      preventivoPrecedente: v1Approvato,
      nuovoId: 'prev-v2',
      nuovoTotalePrevistoCent: 1_200_000, // 12.000,00 €
      note: 'Integrazione preventivo per rincaro energia',
      approvaSubito: true,
      dataAssemblea: '2026-06-20',
      deliberaRiferimento: 'Delibera n. 8/2026',
      autoreId: 'admin-1',
    });

    // v2 è APPROVATO con versione 2 e punta a v1
    assert.equal(esitoV2.nuovoPreventivo.id, 'prev-v2');
    assert.equal(esitoV2.nuovoPreventivo.versione, 2);
    assert.equal(esitoV2.nuovoPreventivo.stato, 'APPROVATO');
    assert.equal(esitoV2.nuovoPreventivo.precedente_id, 'prev-v1');
    assert.equal(esitoV2.nuovoPreventivo.totale_previsto_centesimi, 1_200_000);
    assert.equal(esitoV2.nuovoPreventivo.data_approvazione, '2026-06-20');
    assert.equal(esitoV2.nuovoPreventivo.delibera_approvazione, 'Delibera n. 8/2026');

    // v1 è passato a SUPERATO ma i suoi importi e delibera storici sono rimasti intatti
    assert.equal(esitoV2.preventivoPrecedenteAggiornato.id, 'prev-v1');
    assert.equal(esitoV2.preventivoPrecedenteAggiornato.stato, 'SUPERATO');
    assert.equal(esitoV2.preventivoPrecedenteAggiornato.totale_previsto_centesimi, 1_000_000);
    assert.equal(esitoV2.preventivoPrecedenteAggiornato.data_approvazione, '2026-02-15');
    assert.equal(esitoV2.preventivoPrecedenteAggiornato.delibera_approvazione, 'Delibera n. 2/2026');
  });
});

// ============================================================================
// 2. BLOCCO EMISSIONE RATE DA PREVENTIVO NON APPROVATO E FONDO SPECIALE (RC-D4, RC-J2, T7, T16)
// ============================================================================

describe('Blocco emissione rate da preventivo non approvato e override tracciato (RC-D4, T16) + Fondo Speciale (RC-J2, T7)', () => {
  it('T16: blocca l’emissione rate da preventivo in stato BOZZA se non è fornito override esplicito (RC-D4)', () => {
    const esito = validaEmissioneRateDaPreventivo({
      statoPreventivo: 'bozza',
      preventivoId: 'prev-bozza-1',
      condominioId: 'condo-1',
    });

    assert.equal(esito.consentita, false);
    assert.equal(esito.emissioneBloccata, true);
    assert.equal(esito.codiceBlocco, 'PREVENTIVO_NON_APPROVATO');
    assert.ok(esito.errore?.includes('RC-D4'));

    assert.throws(
      () =>
        assertEmissioneRateConsentita({
          statoPreventivo: 'BOZZA',
          preventivoId: 'prev-bozza-1',
        }),
      ErrorePreventivoNonApprovato,
    );
  });

  it('T16: consente l’emissione da preventivo non approvato solo con override completo (motivo + delibera) e genera evento di audit + warning (RC-D4, RC-N3)', () => {
    // Override senza delibera -> bloccato
    const esitoIncompleto = validaEmissioneRateDaPreventivo({
      statoPreventivo: 'BOZZA',
      preventivoId: 'prev-bozza-1',
      override: {
        forzaEmissione: true,
        motivoOverride: 'Acconto urgente bollette invernali',
        deliberaOverride: '',
      },
    });
    assert.equal(esitoIncompleto.consentita, false);
    assert.equal(esitoIncompleto.codiceBlocco, 'OVERRIDE_INCOMPLETO');

    // Override completo -> consentito con eventoAudit e avviso non bloccante
    const esitoOverride = validaEmissioneRateDaPreventivo({
      statoPreventivo: 'BOZZA',
      preventivoId: 'prev-bozza-1',
      condominioId: 'condo-1',
      esercizioId: 'es-2026',
      autoreId: 'admin-1',
      override: {
        forzaEmissione: true,
        motivoOverride: 'Emissione rata provvisoria su base esercizio precedente per continuità forniture',
        deliberaOverride: 'Delibera transitoria n. 12/2025',
      },
    });

    assert.equal(esitoOverride.consentita, true);
    assert.equal(esitoOverride.emissioneBloccata, false);
    assert.equal(esitoOverride.emessaConOverride, true);
    assert.equal(
      esitoOverride.motivoOverride,
      'Emissione rata provvisoria su base esercizio precedente per continuità forniture',
    );
    assert.equal(esitoOverride.deliberaOverride, 'Delibera transitoria n. 12/2025');
    assert.ok(esitoOverride.avviso?.includes('Attenzione'));
    assert.notEqual(esitoOverride.eventoAudit, null);
    assert.equal(esitoOverride.eventoAudit?.azione, 'OVERRIDE_EMISSIONE_RATE_PREVENTIVO_BOZZA');
    assert.equal(esitoOverride.eventoAudit?.tabella, 'rate_testata');
  });

  it('T7: blocca l’emissione di rate straordinarie per lavori se non è costituito il fondo speciale pari all’importo dei lavori (RC-J2)', () => {
    const esitoSenzaFondo = validaEmissioneRateDaPreventivo({
      statoPreventivo: 'APPROVATO',
      tipoGestione: 'STRAORDINARIA',
      importoLavoriStraordinariCent: 5_000_000, // 50.000,00 €
      fondoSpecialeCostituito: false,
    });

    assert.equal(esitoSenzaFondo.consentita, false);
    assert.equal(esitoSenzaFondo.emissioneBloccata, true);
    assert.equal(esitoSenzaFondo.codiceBlocco, 'FONDO_SPECIALE_MANCANTE');

    assert.throws(
      () =>
        assertEmissioneRateConsentita({
          statoPreventivo: 'APPROVATO',
          tipoGestione: 'STRAORDINARIA',
          importoLavoriStraordinariCent: 5_000_000,
          fondoSpecialeCostituito: false,
        }),
      ErroreFondoSpecialeMancante,
    );

    // Con fondo speciale regolarmente costituito di pari importo -> consentito
    const esitoConFondo = validaEmissioneRateDaPreventivo({
      statoPreventivo: 'APPROVATO',
      tipoGestione: 'STRAORDINARIA',
      importoLavoriStraordinariCent: 5_000_000,
      fondoSpecialeCostituito: true,
      importoFondoSpecialeCent: 5_000_000,
    });
    assert.equal(esitoConFondo.consentita, true);
    assert.equal(esitoConFondo.emissioneBloccata, false);
  });
});

// ============================================================================
// 3. GENERAZIONE PIANO RATE E BOLLETTINO MULTI-RIGA PER PROPRIETARIO CON PIÙ UNITÀ (RC-D3, RC-E1, T13)
// ============================================================================

describe('Generazione piano rate e raggruppamento bollettino multi-riga per proprietario con più unità (RC-D3, RC-E1, T13)', () => {
  it('T13: Proprietario con 2 unità (Unità 1 = 50 millesimi, Unità 2 = 30 millesimi su 1.000) su spesa/preventivo di 10.000,00 € -> unico bollettino da 800,00 € con 2 righe distinte (500,00 € + 300,00 €)', () => {
    const piano = generaPianoRate({
      condominioId: 'condo-1',
      esercizioId: 'es-2026',
      preventivoId: 'prev-2026',
      versionePreventivo: 1,
      statoPreventivo: 'APPROVATO',
      gestioneId: 'gest-ord-2026',
      importoPreventivoCent: 1_000_000, // 10.000,00 €
      annoBollettini: 2026,
      numeroProgressivoInizialeBollettini: 1,
      scadenze: [
        {
          numeroRata: 1,
          dataScadenza: '2026-03-31',
          percentuale: 100,
          descrizione: 'Rata Unica Preventivo 2026',
        },
      ],
      unita: [
        {
          unitaId: 'unita-1-appartamento',
          interno: 'Int. 1 (Appartamento)',
          millesimi: 50,
          utenteId: 'prop-multi-1',
          soggettoId: 'sogg-multi-1',
          intestazione: 'Mario Rossi',
        },
        {
          unitaId: 'unita-2-box',
          interno: 'Box B1 (Pertinenza)',
          millesimi: 30,
          utenteId: 'prop-multi-1',
          soggettoId: 'sogg-multi-1',
          intestazione: 'Mario Rossi',
        },
        {
          unitaId: 'unita-3-altri',
          interno: 'Int. 2-10',
          millesimi: 920,
          utenteId: 'prop-altri',
          soggettoId: 'sogg-altri',
          intestazione: 'Altri Condomini',
        },
      ],
    });

    assert.equal(piano.rateTestata.length, 1);
    const dettagli = piano.rateTestata[0]!.dettagli;
    const quotaUnita1 = dettagli.find((d) => d.unitaId === 'unita-1-appartamento')!;
    const quotaUnita2 = dettagli.find((d) => d.unitaId === 'unita-2-box')!;

    // Verifica T13: Unità 1 = 500,00 € (50.000 cent), Unità 2 = 300,00 € (30.000 cent)
    assert.equal(quotaUnita1.importoDovutoCent, 50_000);
    assert.equal(quotaUnita1.importoDovutoEuro, 500);
    assert.equal(quotaUnita2.importoDovutoCent, 30_000);
    assert.equal(quotaUnita2.importoDovutoEuro, 300);

    // Verifica raggruppamento in un unico bollettino multi-riga per Mario Rossi
    const bollettiniMario = piano.bollettiniProposti.filter(
      (b) => b.destinatarioSoggettoId === 'sogg-multi-1',
    );
    assert.equal(bollettiniMario.length, 1);

    const bollMario = bollettiniMario[0]!;
    assert.equal(bollMario.totaleCent, 80_000); // 800,00 €
    assert.equal(bollMario.totaleEuro, 800);
    assert.equal(bollMario.righe.length, 2);
    assert.equal(bollMario.righe[0]!.unitaId, 'unita-1-appartamento');
    assert.equal(bollMario.righe[0]!.importoCent, 50_000);
    assert.equal(bollMario.righe[1]!.unitaId, 'unita-2-box');
    assert.equal(bollMario.righe[1]!.importoCent, 30_000);
  });

  it('risolve correttamente il soggetto pagante in caso di subentro (vendita in corso d’anno, RC-H4)', () => {
    const titolaritaSubentro = [
      {
        utenteId: 'venditore-1',
        soggettoId: 'sogg-venditore',
        intestazione: 'Giuseppe Verdi (Venditore)',
        ruoloTitolarita: 'PROPRIETARIO' as const,
        dataInizio: '2020-01-01',
        dataFine: '2026-06-30',
      },
      {
        utenteId: 'acquirente-1',
        soggettoId: 'sogg-acquirente',
        intestazione: 'Laura Bianchi (Acquirente)',
        ruoloTitolarita: 'PROPRIETARIO' as const,
        dataInizio: '2026-07-01',
        dataFine: null,
        dataAttoSubentro: '2026-07-01',
        danteCausaUtenteId: 'venditore-1',
      },
    ];

    // Rata scaduta prima del subentro (es. 31/03/2026) -> resta in capo al venditore
    const rataPreSubentro = risolviSoggettoPaganteUnita(
      {
        unitaId: 'unita-1',
        millesimi: 100,
        titolarita: titolaritaSubentro,
      },
      '2026-03-31',
      'ORDINARIA',
    );
    assert.equal(rataPreSubentro.utenteId, 'venditore-1');

    // Rata successiva al subentro (es. 30/09/2026) -> va all'acquirente con tracciamento obbligato in solido (art. 63 disp. att. c.c.)
    const rataPostSubentro = risolviSoggettoPaganteUnita(
      {
        unitaId: 'unita-1',
        millesimi: 100,
        titolarita: titolaritaSubentro,
      },
      '2026-09-30',
      'ORDINARIA',
    );
    assert.equal(rataPostSubentro.utenteId, 'acquirente-1');
    assert.equal(rataPostSubentro.obbligatoInSolidoUtenteId, 'venditore-1');
  });
});

// ============================================================================
// 4. CICLO DI VITA DEL BOLLETTINO E RETTIFICA CON TRASCINAMENTO INCASSI (RC-E2, RC-E4, T11)
// ============================================================================

describe('Ciclo di vita immutabile del bollettino e rettifica per sostituzione (RC-E2, RC-E4, T11)', () => {
  it('valida l’intero ciclo di vita: bozza -> verificato -> emesso -> parzialmente pagato -> pagato', () => {
    assert.equal(normalizzaStatoBollettino('parzialmente pagato'), 'PARZIALMENTE_PAGATO');
    assert.equal(validaTransizioneStatoBollettino('bozza', 'verificato').valido, true);
    assert.equal(validaTransizioneStatoBollettino('verificato', 'emesso').valido, true);
    assert.equal(validaTransizioneStatoBollettino('emesso', 'parzialmente pagato').valido, true);
    assert.equal(validaTransizioneStatoBollettino('parzialmente pagato', 'pagato').valido, true);

    // Non si può emettere direttamente da BOZZA senza passare per VERIFICATO
    assert.equal(validaTransizioneStatoBollettino('BOZZA', 'EMESSO').valido, false);
  });

  it('percorre verifica -> emissione con conferma admin -> incasso parziale -> incasso a saldo e blocca modifiche dirette dopo l’emissione (RC-E2, RC-E3)', () => {
    const bozza = {
      id: 'boll-1',
      condominio_id: 'condo-1',
      esercizio_id: 'es-2026',
      anno: 2026,
      numero_progressivo: 1,
      destinatario_utente_id: 'utente-1',
      destinatario_soggetto_id: 'sogg-1',
      intestazione_destinatario: 'Mario Rossi',
      totale_centesimi: 25_000, // 250,00 €
      importo_pagato_centesimi: 0,
      data_scadenza: '2026-03-31',
      stato: 'BOZZA' as const,
    };

    const righe = [
      {
        unitaId: 'unita-1',
        gestioneId: 'gest-ord',
        descrizione: 'Rata 1/2026 - Int. 1',
        importoCent: 25_000,
        dataScadenza: '2026-03-31',
      },
    ];

    // 1. BOZZA -> VERIFICATO
    const { bollettinoVerificato } = verificaBollettino({
      bollettino: bozza,
      righe,
    });
    assert.equal(bollettinoVerificato.stato, 'VERIFICATO');

    // 2. VERIFICATO -> EMESSO (richiede confermaEsplicitaAdmin: true)
    assert.throws(
      () =>
        emettiBollettino({
          bollettino: bollettinoVerificato,
          confermaEsplicitaAdmin: false,
          confermatoDa: 'admin-1',
        }),
      /conferma esplicita/,
    );

    const { bollettinoEmesso, statoRateCollegate } = emettiBollettino({
      bollettino: bollettinoVerificato,
      confermaEsplicitaAdmin: true,
      confermatoDa: 'admin-1',
      dataEmissione: '2026-03-01',
    });
    assert.equal(bollettinoEmesso.stato, 'EMESSO');
    assert.equal(statoRateCollegate, 'EMESSA');

    // 3. Un bollettino EMESSO è immutabile nei suoi campi economici (RC-E2)
    assert.throws(
      () =>
        assertModificaBollettinoConsentita(bollettinoEmesso, {
          totale_centesimi: 20_000,
        }),
      ErroreBollettinoEmessoImmutabile,
    );

    // 4. EMESSO -> PARZIALMENTE_PAGATO (incasso 100,00 € su 250,00 €)
    const dopoAcconto = registraIncassoSuBollettino({
      bollettino: bollettinoEmesso,
      importoIncassoCent: 10_000,
    });
    assert.equal(dopoAcconto.bollettinoAggiornato.stato, 'PARZIALMENTE_PAGATO');
    assert.equal(dopoAcconto.nuovoImportoPagatoCent, 10_000);
    assert.equal(dopoAcconto.saldoResiduoCent, 15_000);

    // 5. PARZIALMENTE_PAGATO -> PAGATO (saldo dei restanti 150,00 €)
    const dopoSaldo = registraIncassoSuBollettino({
      bollettino: dopoAcconto.bollettinoAggiornato,
      importoIncassoCent: 15_000,
    });
    assert.equal(dopoSaldo.bollettinoAggiornato.stato, 'PAGATO');
    assert.equal(dopoSaldo.saldoResiduoCent, 0);
    assert.equal(dopoSaldo.statoRataModello, 'PAGATA');
  });

  it('T11: Rettifica di bollettino emesso con incasso parziale — Bollettino n. 12 da 250,00 € con 100,00 € pagati -> n. 12 annullato, n. 13 da 230,00 € lo sostituisce, 100,00 € trascinati e saldo residuo 130,00 € (RC-E4)', () => {
    const bollettinoN12 = {
      id: 'boll-n12',
      condominio_id: 'condo-1',
      esercizio_id: 'es-2026',
      anno: 2026,
      numero_progressivo: 12,
      destinatario_utente_id: 'utente-rossi',
      destinatario_soggetto_id: 'sogg-rossi',
      intestazione_destinatario: 'Mario Rossi',
      totale_centesimi: 25_000, // 250,00 €
      importo_pagato_centesimi: 10_000, // 100,00 € già incassati
      data_emissione: '2026-03-01',
      data_scadenza: '2026-03-31',
      stato: 'PARZIALMENTE_PAGATO' as const,
      confermato_da: 'admin-1',
      autore_id: 'admin-1',
      versione: 1,
    };

    const esito = rettificaBollettinoEmesso({
      bollettinoOriginale: bollettinoN12,
      nuovoBollettinoId: 'boll-n13',
      nuovoNumeroProgressivo: 13,
      nuovoTotaleCent: 23_000, // 230,00 €
      motivoRettifica: 'Ricalcolo quota per rettifica millesimi pertinenza',
      incassiGiaRegistrati: [
        {
          id: 'incasso-parziale-100',
          importoCent: 10_000, // 100,00 €
          dataValuta: '2026-03-10',
          pagatoreNome: 'Mario Rossi',
          riferimentoCro: 'CRO-100-N12',
        },
      ],
      autoreId: 'admin-1',
      timestampIso: '2026-03-20T10:00:00.000Z',
    });

    // 1. N. 12 annullato e collegato in avanti a N. 13
    assert.equal(esito.bollettinoOriginaleAnnullato.id, 'boll-n12');
    assert.equal(esito.bollettinoOriginaleAnnullato.numero_progressivo, 12);
    assert.equal(esito.bollettinoOriginaleAnnullato.stato, 'ANNULLATO');
    assert.equal(esito.bollettinoOriginaleAnnullato.sostituito_da_id, 'boll-n13');

    // 2. N. 13 creato con importo 230,00 € e collegato indietro a N. 12 (campo sostituisce / sostituisce_id)
    assert.equal(esito.nuovoBollettino.id, 'boll-n13');
    assert.equal(esito.nuovoBollettino.numero_progressivo, 13);
    assert.equal(esito.nuovoBollettino.sostituisce_id, 'boll-n12');
    assert.equal(esito.nuovoBollettino.sostituisce, 'boll-n12');
    assert.equal(esito.nuovoBollettino.sostituisceNumeroProgressivo, 12);
    assert.equal(esito.nuovoBollettino.totale_centesimi, 23_000); // 230,00 €

    // 3. Incasso di 100,00 € automaticamente trascinato sul N. 13 e saldo residuo = 130,00 €
    assert.equal(esito.incassiTrascinatiCent, 10_000);
    assert.equal(esito.incassiTrascinatiEuro, 100);
    assert.equal(esito.nuovoBollettino.importo_pagato_centesimi, 10_000);
    assert.equal(esito.saldoResiduoCent, 13_000); // 130,00 €
    assert.equal(esito.saldoResiduoEuro, 130);
    assert.equal(esito.nuovoBollettino.saldo_residuo_centesimi, 13_000);
    assert.equal(esito.nuovoBollettino.stato, 'PARZIALMENTE_PAGATO');

    // 4. L'incasso risulta trasferito da boll-n12 a boll-n13
    assert.equal(esito.incassiTrasferiti.length, 1);
    assert.equal(esito.incassiTrasferiti[0]!.bollettinoPrecedenteId, 'boll-n12');
    assert.equal(esito.incassiTrasferiti[0]!.bollettinoId, 'boll-n13');
    assert.equal(esito.incassiTrasferiti[0]!.importoCent, 10_000);

    // 5. Storico versioni completo con autore e motivo
    assert.equal(esito.storicoVersioni.length, 2);
    assert.equal(esito.storicoVersioni[0]!.numeroProgressivo, 12);
    assert.equal(esito.storicoVersioni[0]!.stato, 'ANNULLATO');
    assert.equal(esito.storicoVersioni[1]!.numeroProgressivo, 13);
    assert.equal(esito.storicoVersioni[1]!.sostituisceId, 'boll-n12');
    assert.equal(esito.storicoVersioni[1]!.saldoResiduoCent, 13_000);
  });
});

// ============================================================================
// 5. CONTROLLI PRE-EMISSIONE BLOCCANTI E WARNING NON BLOCCANTI (RC-E3, RC-N2, RC-N3, T14)
// ============================================================================

describe('Controlli automatici pre-emissione: bloccanti (RC-E3, RC-N2, T14) e warning non bloccanti (RC-N3)', () => {
  it('T14 & RC-N2: blocca l’emissione se la tabella millesimale non quadra a 1.000 (es. 998/1.000), se ci sono unità senza titolare, sovrapposizioni temporali, unità duplicate o quote negative', () => {
    const esito = eseguiControlliPreEmissione({
      bollettino: {
        id: 'boll-err',
        destinatarioUtenteId: 'u-1',
        totaleCent: 20_000,
        dataScadenza: '2026-03-31',
        righe: [
          {
            unitaId: 'unita-1',
            rataDettaglioId: 'rata-1',
            gestioneId: 'gest-1',
            importoCent: 15_000,
          },
          {
            // Stessa unità e stessa rata duplicata nello stesso bollettino!
            unitaId: 'unita-1',
            rataDettaglioId: 'rata-1',
            gestioneId: 'gest-1',
            importoCent: -2_000, // Quota negativa!
          },
        ],
      },
      tabellaMillesimale: {
        id: 'tab-a-998',
        nome: 'Tabella A Proprietà Generale',
        totaleAtteso: 1000,
        statoApprovazione: 'APPROVATA',
        quote: [
          { unitaId: 'unita-1', millesimi: 500 },
          { unitaId: 'unita-2', millesimi: 498 }, // Somma = 998 != 1000 (T14)
        ],
      },
      unitaConTitolarita: [
        {
          unitaId: 'unita-1',
          haTitolareAttivo: true,
          titolarita: [
            {
              utenteId: 'u-1',
              ruoloTitolarita: 'PROPRIETARIO',
              quotaPossesso: 100,
              dataInizio: '2026-01-01',
              dataFine: '2026-12-31',
            },
            {
              utenteId: 'u-2',
              ruoloTitolarita: 'PROPRIETARIO',
              quotaPossesso: 100, // 2 proprietari al 100% sovrapposti!
              dataInizio: '2026-06-01',
              dataFine: '2026-12-31',
            },
          ],
        },
        {
          unitaId: 'unita-2',
          haTitolareAttivo: false, // Unità senza titolare!
        },
        {
          unitaId: 'unita-3',
          haTitolareAttivo: true,
          titolarita: [
            {
              utenteId: 'u-3',
              ruoloTitolarita: 'COMPROPRIETARIO',
              quotaPossesso: 60, // 60% != 100%
              dataInizio: '2026-01-01',
              dataFine: '2026-12-31',
            },
          ],
        },
      ],
      dataRiferimentoTitolarita: '2026-07-01',
      totaleAttesoComplessivoCent: 100_000,
      sommaQuoteCalcolateCent: 99_999, // Differenza di 1 centesimo!
    });

    assert.equal(esito.emissioneBloccata, true);
    assert.equal(esito.emissioneConsentita, false);
    assert.equal(esito.statoConsigliato, 'BOZZA');

    const codici = esito.anomalieBloccanti.map((a) => a.codice);
    assert.ok(codici.includes('TABELLA_MILLESIMALE_NON_QUADRA'));
    assert.ok(codici.includes('UNITA_SENZA_TITOLARE'));
    assert.ok(codici.includes('TITOLARITA_SOVRAPPOSIZIONE'));
    assert.ok(codici.includes('QUOTE_PROPRIETARI_NON_100'));
    assert.ok(codici.includes('UNITA_DUPLICATA_NEL_BOLLETTINO'));
    assert.ok(codici.includes('QUOTA_NEGATIVA'));
    assert.ok(codici.includes('SQUADRATURA_TOTALE_BOLLETTINO'));
    assert.ok(codici.includes('SOMMA_QUOTE_DIVERSA_DA_SPESA'));
  });

  it('RC-N3: rileva i warning non bloccanti (tabella in bozza, criterio personalizzato senza atto, spesa senza allegato, registrazione > 30gg, override preventivo) lasciando consentita l’emissione', () => {
    const esito = verificaAnomalieBollettino({
      bollettino: {
        id: 'boll-ok',
        destinatarioUtenteId: 'u-1',
        totaleCent: 50_000,
        dataScadenza: '2026-03-31',
        righe: [
          {
            unitaId: 'unita-1',
            rataDettaglioId: 'rata-1',
            gestioneId: 'gest-1',
            importoCent: 50_000,
          },
        ],
      },
      tabellaMillesimale: {
        id: 'tab-bozza',
        nome: 'Tabella Scala A',
        totaleAtteso: 1000,
        statoApprovazione: 'BOZZA', // Warning RC-N3
        quote: [{ unitaId: 'unita-1', millesimi: 1000 }],
      },
      speseCollegate: [
        {
          id: 'sp-1',
          descrizione: 'Riparazione urgente',
          chiPaga: 'PERSONALIZZATO',
          attoDerogaTipo: null, // Warning RC-N3
          attoDerogaData: null,
          docAllegatoId: null, // Warning RC-N3
          dataMovimento: '2026-01-01',
          dataRegistrazione: '2026-02-15', // 45 giorni > 30gg -> Warning RC-N3
        },
      ],
      statoPreventivo: 'BOZZA',
      emessaConOverride: true,
      motivoOverride: 'Acconto urgente deliberato',
      deliberaOverride: 'Delibera n. 1/2026',
    });

    assert.equal(esito.emissioneBloccata, false);
    assert.equal(esito.emissioneConsentita, true);
    assert.equal(esito.anomalieBloccanti.length, 0);

    const codiciWarning = esito.avvisiNonBloccanti.map((w) => w.codice);
    assert.ok(codiciWarning.includes('TABELLA_NON_APPROVATA'));
    assert.ok(codiciWarning.includes('CRITERIO_PERSONALIZZATO_SENZA_ATTO'));
    assert.ok(codiciWarning.includes('SPESA_SENZA_GIUSTIFICATIVO'));
    assert.ok(codiciWarning.includes('REGISTRAZIONE_OLTRE_30_GIORNI'));
    assert.ok(codiciWarning.includes('RATE_EMESSE_CON_OVERRIDE_PREVENTIVO'));
  });

  it('RC-N4 / RC-N5: individua i bollettini emessi impattati da un ricalcolo e calcola le differenze', () => {
    const impattati = individuaBollettiniImpattatiDaRicalcolo([
      {
        id: 'boll-12',
        numero_progressivo: 12,
        intestazione_destinatario: 'Mario Rossi',
        totale_centesimi: 25_000,
        nuovoTotaleRicalcolatoCent: 23_000,
      },
      {
        id: 'boll-14',
        numero_progressivo: 14,
        intestazione_destinatario: 'Luigi Verdi',
        totale_centesimi: 18_000,
        nuovoTotaleRicalcolatoCent: 18_000, // Invariato
      },
    ]);

    assert.equal(impattati.length, 1);
    assert.equal(impattati[0]!.bollettinoId, 'boll-12');
    assert.equal(impattati[0]!.differenzaCent, -2_000);
    assert.equal(impattati[0]!.richiedeRettificaSostitutiva, true);
  });
});

// ============================================================================
// 6. TEST INTEGRAZIONE SERVIZIO CONTABILITA' CON MOCK SUPABASE CLIENT
// ============================================================================

describe('createContabilitaService — Preventivi, Piano Rate, Bollettini e Audit Log', () => {
  function creaMockSupabase() {
    const store: Record<string, Array<Record<string, unknown>>> = {
      preventivi: [],
      preventivi_voci: [],
      rate_testata: [],
      rate_dettaglio: [],
      bollettini: [],
      bollettini_righe: [],
      audit_logs: [],
    };
    let seq = 1;

    function createBuilder(table: string) {
      let op: 'select' | 'insert' | 'update' = 'select';
      let insertData: unknown = null;
      let updateData: Record<string, unknown> = {};
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];

      const execute = () => {
        const tableRows = store[table] ?? (store[table] = []);
        if (op === 'insert') {
          const items = Array.isArray(insertData) ? insertData : [insertData];
          const inserted = items.map((item) => {
            const rec = {
              id: (item as Record<string, unknown>).id ?? `${table}-${seq++}`,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              ...(item as Record<string, unknown>),
            };
            tableRows.push(rec);
            return rec;
          });
          return { data: Array.isArray(insertData) ? inserted : inserted[0], error: null };
        }
        if (op === 'update') {
          const matched = tableRows.filter((r) => filters.every((f) => f(r)));
          for (const r of matched) {
            Object.assign(r, updateData, { updated_at: new Date().toISOString() });
          }
          return { data: matched, error: null };
        }
        const matched = tableRows.filter((r) => filters.every((f) => f(r)));
        return { data: matched, error: null };
      };

      const builder: Record<string, unknown> = {
        select() {
          return builder;
        },
        insert(payload: unknown) {
          op = 'insert';
          insertData = payload;
          return builder;
        },
        update(payload: Record<string, unknown>) {
          op = 'update';
          updateData = payload;
          return builder;
        },
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return builder;
        },
        is(col: string, val: unknown) {
          filters.push((r) => (r[col] ?? null) === val);
          return builder;
        },
        in(col: string, vals: unknown[]) {
          filters.push((r) => vals.includes(r[col]));
          return builder;
        },
        order() {
          return builder;
        },
        single() {
          const res = execute();
          const row = Array.isArray(res.data) ? res.data[0] : res.data;
          return Promise.resolve({ data: row ?? null, error: row ? null : { message: 'Not found' } });
        },
        maybeSingle() {
          const res = execute();
          const row = Array.isArray(res.data) ? res.data[0] : res.data;
          return Promise.resolve({ data: row ?? null, error: null });
        },
        then(onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) {
          return Promise.resolve(execute()).then(onFulfilled, onRejected);
        },
      };

      return builder;
    }

    const db = {
      from(table: string) {
        return createBuilder(table);
      },
    } as unknown as TypedSupabaseClient;

    return { db, store };
  }

  it('gestisce via service creazione preventivo, approvazione con audit, piano rate multi-riga, emissione e rettifica bollettino (T11, T13)', async () => {
    const { db, store } = creaMockSupabase();
    const service = createContabilitaService(db);

    // 1. Crea preventivo in BOZZA (10.000,00 €)
    const { preventivo: prevBozza } = await service.creaPreventivo({
      condominioId: 'condo-1',
      esercizioId: 'es-2026',
      gestioneId: 'gest-ord-2026',
      voci: [
        { descrizione: 'Pulizia e igiene', importoPrevistoCent: 600_000 },
        { descrizione: 'Manutenzione ordinaria', importoPrevistoCent: 400_000 },
      ],
      autoreId: 'admin-1',
    });
    assert.equal(prevBozza.stato, 'BOZZA');
    assert.equal(prevBozza.totale_previsto_centesimi, 1_000_000);

    // 2. Tentativo di generare piano rate da preventivo BOZZA senza override -> bloccato (T16)
    await assert.rejects(
      () =>
        service.generaPianoRateEBozzeBollettini({
          condominioId: 'condo-1',
          esercizioId: 'es-2026',
          preventivoId: prevBozza.id,
          scadenzeRate: [{ numeroRata: 1, dataScadenza: '2026-03-31', percentualePreventivo: 100 }],
          unita: [
            { unitaId: 'u-1', unitaInterno: 'Int. 1', millesimi: 1000, utenteId: 'prop-1' },
          ],
        }),
      ErrorePreventivoNonApprovato,
    );

    // 3. Approva il preventivo con data assemblea e delibera -> registra audit log
    const { preventivoApprovato, auditLog: auditPrev } = await service.approvaPreventivo({
      preventivoId: prevBozza.id,
      condominioId: 'condo-1',
      dataAssemblea: '2026-02-20',
      deliberaRiferimento: 'Delibera Assembleare n. 4/2026',
      autoreId: 'admin-1',
    });
    assert.equal(preventivoApprovato.stato, 'APPROVATO');
    assert.equal(auditPrev?.azione, 'APPROVAZIONE_PREVENTIVO');

    // 4. Genera piano rate e bollettini bozza per proprietario con 2 unità (T13: 50 + 30 millesimi = 800,00 €)
    const pianoRes = await service.generaPianoRateEBozzeBollettini({
      condominioId: 'condo-1',
      esercizioId: 'es-2026',
      preventivoId: preventivoApprovato.id,
      annoBollettini: 2026,
      primoProgressivoBollettino: 12,
      scadenzeRate: [
        { numeroRata: 1, dataScadenza: '2026-03-31', percentualePreventivo: 100 },
      ],
      unita: [
        {
          unitaId: 'u-1',
          unitaInterno: 'Int. 1',
          millesimi: 50,
          utenteId: 'prop-rossi',
          soggettoId: 'sogg-rossi',
          intestazioneDestinatario: 'Mario Rossi',
        },
        {
          unitaId: 'u-2',
          unitaInterno: 'Box 1',
          millesimi: 30,
          utenteId: 'prop-rossi',
          soggettoId: 'sogg-rossi',
          intestazioneDestinatario: 'Mario Rossi',
        },
        {
          unitaId: 'u-3',
          unitaInterno: 'Restanti unità',
          millesimi: 920,
          utenteId: 'prop-altri',
          soggettoId: 'sogg-altri',
          intestazioneDestinatario: 'Altri Condomini',
        },
      ],
      autoreId: 'admin-1',
    });

    const bollRossiBozza = pianoRes.bollettiniBozza.find(
      (b) => b.bollettino.destinatario_soggetto_id === 'sogg-rossi',
    )!;
    assert.equal(bollRossiBozza.bollettino.totale_centesimi, 80_000); // 800,00 €
    assert.equal(bollRossiBozza.righe.length, 2);

    // 5. Verifica ed emissione del bollettino di Mario Rossi
    const verRes = await service.verificaBollettino({
      bollettinoId: bollRossiBozza.bollettino.id,
      condominioId: 'condo-1',
    });
    assert.equal(verRes.bollettino.stato, 'VERIFICATO');

    const emessoRes = await service.emettiBollettino({
      bollettinoId: bollRossiBozza.bollettino.id,
      condominioId: 'condo-1',
      confermaEsplicitaAdmin: true,
      confermatoDa: 'admin-1',
      dataEmissione: '2026-03-01',
    });
    assert.equal(emessoRes.bollettino.stato, 'EMESSO');

    // 6. Rettifica del bollettino emesso con incasso parziale di 100,00 € trascinato (T11)
    const rettRes = await service.rettificaBollettinoEmesso({
      bollettinoOriginaleId: emessoRes.bollettino.id,
      condominioId: 'condo-1',
      nuovoTotaleCent: 75_000, // 750,00 €
      nuoveRighe: [
        {
          unitaId: 'u-1',
          descrizione: 'Rata 1/2026 - Int. 1 (rettificata)',
          importoCent: 45_000,
        },
        {
          unitaId: 'u-2',
          descrizione: 'Rata 1/2026 - Box 1',
          importoCent: 30_000,
        },
      ],
      motivoRettifica: 'Rettifica quota Int. 1 dopo revisione millesimale',
      importoGiaIncassatoCent: 10_000, // 100,00 €
      autoreId: 'admin-1',
    });

    assert.equal(rettRes.bollettinoOriginaleAnnullato.stato, 'ANNULLATO');
    assert.equal(rettRes.nuovoBollettino.sostituisce_id, emessoRes.bollettino.id);
    assert.equal(rettRes.nuovoBollettino.totale_centesimi, 75_000);
    assert.equal(rettRes.nuovoBollettino.importo_pagato_centesimi, 10_000);
    assert.equal(rettRes.esitoRettifica.saldoResiduoCent, 65_000);
    assert.equal(rettRes.nuovoBollettino.stato, 'PARZIALMENTE_PAGATO');
    assert.ok((store.audit_logs?.length ?? 0) >= 3);
    // Verifica creazione notifica in-app all'emissione del bollettino di Mario Rossi
    const notifiche = store.notifiche ?? [];
    assert.equal(notifiche.length, 1);
    assert.equal(notifiche[0]!.utente_id, 'prop-rossi');
    assert.equal(notifiche[0]!.condominio_id, 'condo-1');
    assert.equal(notifiche[0]!.tipo, 'BOLLETTINO_EMESSO');
    assert.equal(notifiche[0]!.riferimento_tabella, 'bollettini');
    assert.equal(notifiche[0]!.riferimento_id, emessoRes.bollettino.id);
    assert.equal(notifiche[0]!.letta, false);
    assert.match(String(notifiche[0]!.titolo), /Nuovo bollettino emesso/);
    assert.match(String(notifiche[0]!.corpo), /800,00 €/);
  });

  it('crea notifiche senza duplicati, risolve utenti da anagrafiche/ruoli se destinatario_utente_id è null e ignora utenti senza account', async () => {
    const { db, store } = creaMockSupabase();
    const service = createContabilitaService(db);

    // 1. Prepara bollettino VERIFICATO senza destinatario_utente_id, ma con unità avente due record (anagrafica + ruolo dello stesso utente + una riga senza utente)
    store.bollettini = [
      {
        id: 'boll-no-uid',
        condominio_id: 'condo-1',
        esercizio_id: 'es-1',
        anno: 2026,
        numero_progressivo: 7,
        destinatario_utente_id: null,
        destinatario_soggetto_id: null,
        intestazione_destinatario: 'Condomino Bianchi',
        totale_centesimi: 15_000,
        importo_pagato_centesimi: 0,
        data_emissione: null,
        data_scadenza: '2026-05-15',
        stato: 'VERIFICATO',
        causale_versamento: 'Rata 2/2026',
        versione: 1,
        versione_lock: 1,
      },
      {
        id: 'boll-no-account',
        condominio_id: 'condo-1',
        esercizio_id: 'es-1',
        anno: 2026,
        numero_progressivo: 8,
        destinatario_utente_id: null,
        destinatario_soggetto_id: null,
        intestazione_destinatario: 'Condomino Senza Account',
        totale_centesimi: 20_000,
        importo_pagato_centesimi: 0,
        data_emissione: null,
        data_scadenza: '2026-05-15',
        stato: 'VERIFICATO',
        causale_versamento: 'Rata 2/2026',
        versione: 1,
        versione_lock: 1,
      },
    ];
    store.bollettini_righe = [
      {
        id: 'br-1',
        condominio_id: 'condo-1',
        bollettino_id: 'boll-no-uid',
        rata_dettaglio_id: null,
        unita_id: 'u-bianchi',
        descrizione: 'Rata 2/2026 - Int. 4',
        importo_centesimi: 15_000,
        data_scadenza: '2026-05-15',
      },
      {
        id: 'br-2',
        condominio_id: 'condo-1',
        bollettino_id: 'boll-no-account',
        rata_dettaglio_id: null,
        unita_id: 'u-senza-account',
        descrizione: 'Rata 2/2026 - Int. 9',
        importo_centesimi: 20_000,
        data_scadenza: '2026-05-15',
      },
    ];
    store.anagrafiche_unita = [
      { id: 'au-1', unita_id: 'u-bianchi', utente_id: 'utente-bianchi', data_fine: null },
      { id: 'au-2', unita_id: 'u-senza-account', utente_id: null, data_fine: null },
    ];
    store.utente_entita_ruolo = [
      { id: 'uer-1', condominio_id: 'condo-1', unita_id: 'u-bianchi', utente_id: 'utente-bianchi' },
    ];

    // Emette boll-no-uid: deve creare 1 sola notifica per utente-bianchi (deduplicata tra anagrafica e ruolo)
    await service.emettiBollettino({
      bollettinoId: 'boll-no-uid',
      condominioId: 'condo-1',
      confermaEsplicitaAdmin: true,
      confermatoDa: 'admin-1',
      dataEmissione: '2026-04-01',
    });

    assert.equal(store.notifiche?.length, 1);
    assert.equal(store.notifiche![0]!.utente_id, 'utente-bianchi');
    assert.equal(store.notifiche![0]!.riferimento_id, 'boll-no-uid');
    assert.match(String(store.notifiche![0]!.corpo), /150,00 €/);
    assert.match(String(store.notifiche![0]!.corpo), /15\/05\/2026/);

    // Emette boll-no-account: nessuna notifica creata, nessun errore
    await service.emettiBollettino({
      bollettinoId: 'boll-no-account',
      condominioId: 'condo-1',
      confermaEsplicitaAdmin: true,
      confermatoDa: 'admin-1',
      dataEmissione: '2026-04-01',
    });
    assert.equal(store.notifiche?.length, 1);

    // Verifica logica pura anti-duplicato: se utente-bianchi è già notificato per boll-no-uid, non genera righe
    const duplicate = preparaNotificheBollettinoEmesso({
      bollettino: {
        id: 'boll-no-uid',
        condominio_id: 'condo-1',
        numero_progressivo: 7,
        anno: 2026,
        totale_centesimi: 15_000,
        data_scadenza: '2026-05-15',
      },
      utentiDestinatari: ['utente-bianchi', 'utente-bianchi', null, ''],
      utentiGiaNotificati: ['utente-bianchi'],
    });
    assert.equal(duplicate.length, 0);
  });

  it('calcolaScadenzePianoRate, ripartisciTotaleSuRigheBollettino, isBollettinoScaduto e generaCsvTabella (B-11, B-17, UI)', () => {
    // 1. B-17: cadenza AUTO e fine mese preservata
    const auto4 = calcolaScadenzePianoRate({
      primaScadenzaIso: '2026-01-31',
      numeroRate: 4,
      cadenzaMesi: 'AUTO',
      annoEsercizio: 2026,
    });
    assert.equal(auto4.scadenze.length, 4);
    assert.deepEqual(
      auto4.scadenze.map((s) => s.dataScadenza),
      ['2026-01-31', '2026-04-30', '2026-07-31', '2026-10-31'],
    );
    assert.equal(auto4.avviso, null);

    // Sforamento nell'anno successivo con 6 rate trimestrali e avviso automatico con 5 rate su 12 mesi
    const trim6 = calcolaScadenzePianoRate({
      primaScadenzaIso: '2026-03-01',
      numeroRate: 6,
      cadenzaMesi: 3,
      annoEsercizio: 2026,
    });
    assert.equal(trim6.scadenze[5]!.dataScadenza, '2027-06-01');
    const auto5 = calcolaScadenzePianoRate({
      primaScadenzaIso: '2026-01-15',
      numeroRate: 5,
      cadenzaMesi: 'AUTO',
      annoEsercizio: 2026,
    });
    assert.equal(auto5.scadenze.length, 5);
    assert.match(auto5.avviso ?? '', /12 mesi/);

    // 2. B-11: ripartisciTotaleSuRigheBollettino mantiene somma esatta al centesimo
    const righeRipartite = ripartisciTotaleSuRigheBollettino(
      [
        { unitaId: 'u1', descrizione: 'Quota A', importoCent: 10_000 },
        { unitaId: 'u2', descrizione: 'Quota B', importoCent: 20_000 },
        { unitaId: 'u3', descrizione: 'Quota C', importoCent: 30_000 },
      ],
      35_000,
    );
    assert.equal(
      righeRipartite.reduce((acc, r) => acc + r.importoCent, 0),
      35_000,
    );

    // 3. B-12: isBollettinoScaduto
    assert.equal(isBollettinoScaduto({ stato: 'EMESSO', data_scadenza: '2026-01-10' }, '2026-01-11'), true);
    assert.equal(isBollettinoScaduto({ stato: 'PARZIALMENTE_PAGATO', data_scadenza: '2026-01-10' }, '2026-01-11'), true);
    assert.equal(isBollettinoScaduto({ stato: 'PAGATO', data_scadenza: '2026-01-10' }, '2026-01-11'), false);
    assert.equal(isBollettinoScaduto({ stato: 'BOZZA', data_scadenza: '2026-01-10' }, '2026-01-11'), false);

    // 4. CSV UTF-8 con escape virgolette/separatore
    const csv = generaCsvTabella(['Col "1"', 'Valore'], [['A;B', '12,50']]);
    assert.ok(csv.startsWith('\uFEFF"Col ""1""";Valore\n'));
    assert.ok(csv.includes('"A;B";12,50'));
  });

  it('auditClientSide=false evita INSERT su audit_logs, emissione in blocco e rettifica multi-riga riallinea rate_dettaglio (B-01, B-02, B-11, B-12)', async () => {
    const { db, store } = creaMockSupabase();
    store.audit_logs = [];
    store.riconciliazioni_log = [
      { id: 'ric-1', condominio_id: 'condo-1', incasso_id: 'inc-1', bollettino_id: 'boll-orig', rata_dettaglio_id: 'rd-1', importo_imputato_centesimi: 5_000 },
    ];
    store.rate_dettaglio = [
      {
        id: 'rd-1',
        rata_testata_id: 'rt-1',
        unita_id: 'u-1',
        bollettino_id: 'boll-orig',
        importo_dovuto: 200,
        importo_dovuto_centesimi: 20_000,
        importo_pagato: 0,
        importo_pagato_centesimi: 0,
        stato: 'DA_PAGARE',
        data_esigibilita: '2026-04-01',
      },
      {
        id: 'rd-2',
        rata_testata_id: 'rt-1',
        unita_id: 'u-2',
        bollettino_id: 'boll-orig',
        importo_dovuto: 100,
        importo_dovuto_centesimi: 10_000,
        importo_pagato: 0,
        importo_pagato_centesimi: 0,
        stato: 'DA_PAGARE',
        data_esigibilita: '2026-04-01',
      },
    ];
    store.bollettini = [
      {
        id: 'boll-orig',
        condominio_id: 'condo-1',
        esercizio_id: 'es-1',
        anno: 2026,
        numero_progressivo: 10,
        destinatario_utente_id: null,
        destinatario_soggetto_id: null,
        intestazione_destinatario: 'Rossi Mario',
        totale_centesimi: 30_000,
        importo_pagato_centesimi: 0,
        data_emissione: '2026-03-20',
        data_scadenza: '2026-04-01',
        stato: 'EMESSO',
        causale_versamento: 'Rata 1',
        versione: 1,
        versione_lock: 1,
      },
      {
        id: 'boll-bozza-1',
        condominio_id: 'condo-1',
        esercizio_id: 'es-1',
        anno: 2026,
        numero_progressivo: 11,
        destinatario_utente_id: 'utente-verdi',
        destinatario_soggetto_id: null,
        intestazione_destinatario: 'Verdi Anna',
        totale_centesimi: 12_000,
        importo_pagato_centesimi: 0,
        data_emissione: null,
        data_scadenza: '2026-04-15',
        stato: 'BOZZA',
        causale_versamento: 'Rata 1',
        versione: 1,
        versione_lock: 1,
      },
    ];
    store.bollettini_righe = [
      { id: 'br-10a', condominio_id: 'condo-1', bollettino_id: 'boll-orig', rata_dettaglio_id: 'rd-1', unita_id: 'u-1', descrizione: 'Rata 1 - u1', importo_centesimi: 20_000, data_scadenza: '2026-04-01' },
      { id: 'br-10b', condominio_id: 'condo-1', bollettino_id: 'boll-orig', rata_dettaglio_id: 'rd-2', unita_id: 'u-2', descrizione: 'Rata 1 - u2', importo_centesimi: 10_000, data_scadenza: '2026-04-01' },
      { id: 'br-11', condominio_id: 'condo-1', bollettino_id: 'boll-bozza-1', rata_dettaglio_id: null, unita_id: 'u-3', descrizione: 'Rata 1 - u3', importo_centesimi: 12_000, data_scadenza: '2026-04-15' },
    ];

    const serviceNoClientAudit = createContabilitaService(db, { auditClientSide: false });

    // B-12: emissione in blocco senza audit INSERT
    const blocco = await serviceNoClientAudit.emettiBollettiniInBlocco({
      condominioId: 'condo-1',
      bollettinoIds: ['boll-bozza-1'],
      confermatoDa: 'admin-1',
      dataEmissione: '2026-03-25',
    });
    assert.equal(blocco.emessi.length, 1);
    assert.equal(blocco.falliti.length, 0);
    assert.equal(blocco.emessi[0]!.stato, 'EMESSO');
    assert.equal(store.audit_logs.length, 0);

    // B-11: rettifica con stato RETTIFICATO + ridistribuzione multi-riga + riallineamento rate_dettaglio e riconciliazioni
    const rett = await serviceNoClientAudit.rettificaBollettinoEmesso({
      bollettinoOriginaleId: 'boll-orig',
      condominioId: 'condo-1',
      nuovoTotaleCent: 24_000,
      nuovaDataScadenza: '2026-04-20',
      motivoRettifica: 'Accordo assemblea riduzione quota',
      statoOriginalePostRettifica: 'RETTIFICATO',
      autoreId: 'admin-1',
    });
    assert.equal(rett.bollettinoOriginaleAnnullato.stato, 'RETTIFICATO');
    assert.equal(rett.nuovoBollettino.totale_centesimi, 24_000);
    assert.equal(
      rett.nuoveRighe.reduce((acc, r) => acc + r.importo_centesimi, 0),
      24_000,
    );
    assert.equal(store.rate_dettaglio[0]!.bollettino_id, rett.nuovoBollettino.id);
    assert.equal(store.rate_dettaglio[0]!.importo_dovuto_centesimi, 16_000);
    assert.equal(store.rate_dettaglio[1]!.importo_dovuto_centesimi, 8_000);
    assert.equal(store.rate_dettaglio[0]!.data_esigibilita, '2026-04-20');
    assert.equal(store.riconciliazioni_log[0]!.bollettino_id, rett.nuovoBollettino.id);
    assert.equal(store.audit_logs.length, 0);
  });

  it('calcolaScadenzePianoRate usa etichette ordinali (1ª Rata, 2ª Rata, Rata unica) e prefisso per spese straordinarie', () => {
    assert.equal(formattaNumeroOrdinaleRata(1, 1), 'Rata unica');
    assert.equal(formattaNumeroOrdinaleRata(2, 4), '2ª Rata');

    const pianoOrd = calcolaScadenzePianoRate({
      primaScadenzaIso: '2026-01-31',
      numeroRate: 4,
      cadenzaMesi: 3,
      annoEsercizio: 2026,
    });
    assert.deepEqual(
      pianoOrd.scadenze.map((s) => s.descrizione),
      [
        '1ª Rata (1/4) Esercizio 2026',
        '2ª Rata (2/4) Esercizio 2026',
        '3ª Rata (3/4) Esercizio 2026',
        '4ª Rata (4/4) Esercizio 2026',
      ],
    );

    const unica = calcolaScadenzePianoRate({
      primaScadenzaIso: '2026-05-01',
      numeroRate: 1,
      annoEsercizio: 2026,
    });
    assert.equal(unica.scadenze[0]!.descrizione, 'Rata unica Esercizio 2026');

    const straord = calcolaScadenzePianoRate({
      primaScadenzaIso: '2026-06-30',
      numeroRate: 2,
      cadenzaMesi: 2,
      prefissoDescrizione: 'Spesa Straordinaria — Rifacimento tetto',
    });
    assert.deepEqual(
      straord.scadenze.map((s) => s.descrizione),
      [
        'Spesa Straordinaria — Rifacimento tetto — 1ª Rata (1/2)',
        'Spesa Straordinaria — Rifacimento tetto — 2ª Rata (2/2)',
      ],
    );
  });

  it('classificaERaggruppaBollettini separa 1ª Rata, 2ª Rata, 3ª Rata e Spesa Straordinaria collegando le bozze tramite bollettini_righe', () => {
    const rateTestate = [
      { id: 'rt-1', gestione_id: 'gest-ord', numero_rata: 1, data_scadenza: '2026-03-31', descrizione: '1ª Rata (1/3) Esercizio 2026' },
      { id: 'rt-2', gestione_id: 'gest-ord', numero_rata: 2, data_scadenza: '2026-06-30', descrizione: '2ª Rata (2/3) Esercizio 2026' },
      { id: 'rt-3', gestione_id: 'gest-ord', numero_rata: 3, data_scadenza: '2026-09-30', descrizione: '3ª Rata (3/3) Esercizio 2026' },
      { id: 'rt-str', gestione_id: 'gest-str', numero_rata: 1, data_scadenza: '2026-07-15', descrizione: 'Spesa Straordinaria — Facciata (Rata unica)' },
    ];
    const rateDettagli = [
      { id: 'rd-1a', rata_testata_id: 'rt-1', bollettino_id: null },
      { id: 'rd-2a', rata_testata_id: 'rt-2', bollettino_id: null },
      { id: 'rd-3a', rata_testata_id: 'rt-3', bollettino_id: null },
      { id: 'rd-stra', rata_testata_id: 'rt-str', bollettino_id: null },
    ];
    const gestioni = [
      { id: 'gest-ord', tipo: 'ORDINARIA', nome: 'Gestione Ordinaria' },
      { id: 'gest-str', tipo: 'STRAORDINARIA', nome: 'Rifacimento Facciata' },
    ];
    const bollettini = [
      { id: 'b-3', stato: 'BOZZA', totale_centesimi: 10_000, data_scadenza: '2026-09-30', causale_versamento: 'Avviso 3' },
      { id: 'b-str', stato: 'BOZZA', totale_centesimi: 50_000, data_scadenza: '2026-07-15', causale_versamento: 'Spesa Straordinaria — Facciata' },
      { id: 'b-1', stato: 'EMESSO', totale_centesimi: 10_000, data_scadenza: '2026-03-31', causale_versamento: 'Avviso 1' },
      { id: 'b-2', stato: 'VERIFICATO', totale_centesimi: 10_000, data_scadenza: '2026-06-30', causale_versamento: 'Avviso 2' },
    ];
    const righeBollettini = [
      { bollettino_id: 'b-1', rata_dettaglio_id: 'rd-1a', gestione_id: 'gest-ord', descrizione: '1ª Rata' },
      { bollettino_id: 'b-2', rata_dettaglio_id: 'rd-2a', gestione_id: 'gest-ord', descrizione: '2ª Rata' },
      { bollettino_id: 'b-3', rata_dettaglio_id: 'rd-3a', gestione_id: 'gest-ord', descrizione: '3ª Rata' },
      { bollettino_id: 'b-str', rata_dettaglio_id: 'rd-stra', gestione_id: 'gest-str', descrizione: 'Spesa Straordinaria — Facciata' },
    ];

    const res = classificaERaggruppaBollettini({
      bollettini,
      righeBollettini,
      rateTestate,
      rateDettagli,
      gestioni,
    });

    assert.equal(res.gruppi.length, 4);
    assert.deepEqual(
      res.gruppi.map((g) => g.titolo),
      [
        '1ª Rata (1/3) Esercizio 2026',
        '2ª Rata (2/3) Esercizio 2026',
        'Spesa Straordinaria — Facciata (Rata unica)',
        '3ª Rata (3/3) Esercizio 2026',
      ],
    );
    assert.equal(res.gruppi[0]!.tipo, 'ORDINARIA');
    assert.equal(res.gruppi[0]!.bollettiniInBozza.length, 0);
    assert.equal(res.gruppi[0]!.bollettiniEmessi.length, 1);

    assert.equal(res.gruppi[1]!.bollettiniInBozza.length, 1);
    assert.equal(res.gruppi[1]!.totaleBozzeCent, 10_000);

    assert.equal(res.gruppi[2]!.tipo, 'STRAORDINARIA');
    assert.equal(res.gruppi[2]!.bollettiniInBozza.length, 1);
    assert.equal(res.gruppi[2]!.totaleBozzeCent, 50_000);

    assert.equal(res.perBollettino.get('b-str')?.tipo, 'STRAORDINARIA');
    assert.equal(res.perBollettino.get('b-2')?.numeroRata, 2);
  });

  it('generaPianoRateSpesaStraordinaria supporta quote esplicite, millesimi, più unità dello stesso proprietario e usufrutto -> nudo proprietario (RC-I5)', () => {
    // Caso 1: quote esplicite su 2 rate, 2 unità dello stesso proprietario e 1 unità in usufrutto
    const esplicito = generaPianoRateSpesaStraordinaria({
      titoloSpesa: 'Rifacimento lastrico solare',
      importoTotaleCent: 300_003, // 3.000,03 € non divisibile esattamente per 2
      unita: [
        {
          unitaId: 'u-1',
          interno: 'Int. 1',
          millesimi: 300,
          utenteId: 'prop-rossi',
          soggettoId: 'sogg-rossi',
          intestazione: 'Mario Rossi',
        },
        {
          unitaId: 'u-2',
          interno: 'Box 1',
          millesimi: 100,
          utenteId: 'prop-rossi',
          soggettoId: 'sogg-rossi',
          intestazione: 'Mario Rossi',
        },
        {
          unitaId: 'u-3',
          interno: 'Int. 2',
          millesimi: 600,
          titolarita: [
            {
              utenteId: 'usuf-verdi',
              soggettoId: 'sogg-usuf',
              intestazione: 'Usufruttuario Verdi',
              ruoloTitolarita: 'USUFRUTTUARIO',
              dataInizio: '2020-01-01',
            },
            {
              utenteId: 'nudo-verdi',
              soggettoId: 'sogg-nudo',
              intestazione: 'Nudo Prop. Verdi',
              ruoloTitolarita: 'NUDO_PROPRIETARIO',
              dataInizio: '2020-01-01',
            },
          ],
        },
      ],
      quoteEsplicitePerUnita: [
        { unitaId: 'u-1', quotaTotaleCent: 100_001 },
        { unitaId: 'u-2', quotaTotaleCent: 50_001 },
        { unitaId: 'u-3', quotaTotaleCent: 150_001 },
      ],
      scadenze: [
        { numeroRata: 1, dataScadenza: '2026-05-31', percentuale: 50 },
        { numeroRata: 2, dataScadenza: '2026-08-31', percentuale: 50 },
      ],
    });

    assert.equal(esplicito.rateTestata.length, 2);
    // Quadratura complessiva al centesimo
    const sommaRate = esplicito.rateTestata.reduce((acc, r) => acc + r.sommaQuoteUnitaCent, 0);
    assert.equal(sommaRate, 300_003);

    // Multi-unità di Mario Rossi raggruppata in 1 bollettino per scadenza (totale 2 bollettini per Rossi, 2 per Verdi)
    assert.equal(esplicito.bollettiniProposti.length, 4);
    const bollRossi = esplicito.bollettiniProposti.filter(
      (b) => b.destinatarioSoggettoId === 'sogg-rossi',
    );
    assert.equal(bollRossi.length, 2);
    assert.equal(bollRossi[0]!.isMultiUnita, true);
    assert.equal(
      bollRossi.reduce((acc, b) => acc + b.totaleCent, 0),
      150_002,
    );

    // RC-I5: su spesa straordinaria paga il nudo proprietario, non l'usufruttuario
    const bollVerdi = esplicito.bollettiniProposti.filter(
      (b) => b.destinatarioSoggettoId === 'sogg-nudo',
    );
    assert.equal(bollVerdi.length, 2);
    assert.equal(
      bollVerdi.reduce((acc, b) => acc + b.totaleCent, 0),
      150_001,
    );

    // Caso 2: ripartizione per millesimi in rata unica
    const daMillesimi = generaPianoRateSpesaStraordinaria({
      titoloSpesa: 'Spesa Straordinaria — Adeguamento ascensore',
      importoTotaleCent: 100_000,
      unita: [
        { unitaId: 'u-1', interno: 'Int. 1', millesimi: 400, utenteId: 'prop-1', intestazione: 'Prop 1' },
        { unitaId: 'u-2', interno: 'Int. 2', millesimi: 600, utenteId: 'prop-2', intestazione: 'Prop 2' },
      ],
      dataScadenzaDefault: '2026-07-15',
    });
    assert.equal(daMillesimi.titoloPulito, 'Adeguamento ascensore');
    assert.equal(daMillesimi.rateTestata[0]!.descrizione, 'Spesa Straordinaria — Adeguamento ascensore (Rata unica)');
    assert.equal(daMillesimi.bollettiniProposti[0]!.totaleCent, 40_000);
    assert.equal(daMillesimi.bollettiniProposti[1]!.totaleCent, 60_000);
  });

  it('service: genera piano 2 rate + spesa straordinaria ed emette selettivamente SOLO la 1ª Rata lasciando in bozza 2ª Rata e Straordinaria', async () => {
    const { db, store } = creaMockSupabase();
    store.gestioni_esercizio = [];
    store.riparti_spese = [
      { id: 'rip-1', condominio_id: 'condo-1', movimento_id: 'mov-str-1', unita_id: 'u-1', importo_quota_centesimi: 60_000 },
      { id: 'rip-2', condominio_id: 'condo-1', movimento_id: 'mov-str-1', unita_id: 'u-2', importo_quota_centesimi: 40_000 },
    ];
    const service = createContabilitaService(db, { auditClientSide: false });

    // Preventivo approvato da 200,00 € in 2 rate con pubblicazione differita all'emissione
    const { preventivo } = await service.creaPreventivo({
      condominioId: 'condo-1',
      esercizioId: 'es-2026',
      voci: [{ descrizione: 'Gestione ordinaria', importoPrevistoCent: 20_000 }],
      autoreId: 'admin-1',
    });
    await service.approvaPreventivo({
      preventivoId: preventivo.id,
      condominioId: 'condo-1',
      dataAssemblea: '2026-02-10',
      deliberaRiferimento: 'Delibera 1/2026',
      autoreId: 'admin-1',
    });

    const unita = [
      { unitaId: 'u-1', unitaInterno: 'Int. 1', millesimi: 600, utenteId: 'u-rossi', intestazioneDestinatario: 'Mario Rossi' },
      { unitaId: 'u-2', unitaInterno: 'Int. 2', millesimi: 400, utenteId: 'u-verdi', intestazioneDestinatario: 'Luigi Verdi' },
    ];

    const pianoOrd = await service.generaPianoRateEBozzeBollettini({
      condominioId: 'condo-1',
      esercizioId: 'es-2026',
      preventivoId: preventivo.id,
      scadenzeRate: [
        { numeroRata: 1, dataScadenza: '2026-03-31', descrizione: '1ª Rata (1/2) Esercizio 2026', percentuale: 50 },
        { numeroRata: 2, dataScadenza: '2026-09-30', descrizione: '2ª Rata (2/2) Esercizio 2026', percentuale: 50 },
      ],
      unita,
      pubblicaSubitoRate: false,
      autoreId: 'admin-1',
    });

    assert.equal(pianoOrd.rateTestata.length, 2);
    assert.equal(pianoOrd.rateTestata[0]!.pubblicata, false);
    assert.equal(pianoOrd.rateTestata[1]!.pubblicata, false);
    assert.equal(pianoOrd.bollettiniBozza.length, 4);

    // Genera inoltre bollettini dedicati per una Spesa Straordinaria (usando riparti_spese del movimento)
    const strRes = await service.generaBollettiniSpesaStraordinaria({
      condominioId: 'condo-1',
      esercizioId: 'es-2026',
      titoloSpesa: 'Impermeabilizzazione terrazzo',
      importoTotaleCent: 100_000,
      movimentoId: 'mov-str-1',
      deliberaRiferimento: 'Delibera straord. n. 5/2026',
      scadenzeRate: [{ numeroRata: 1, dataScadenza: '2026-07-15', percentuale: 100 }],
      unita,
      pubblicaSubitoRate: false,
      autoreId: 'admin-1',
    });

    assert.equal(strRes.gestione.tipo, 'STRAORDINARIA');
    assert.equal(strRes.bollettiniBozza.length, 2);
    assert.match(strRes.bollettiniBozza[0]!.bollettino.causale_versamento ?? '', /Spesa Straordinaria/);

    // Classifica tutto: devono risultare 3 gruppi distinti (1ª Rata, Spesa Straordinaria, 2ª Rata)
    const tuttiBollettini = await service.listBollettini('condo-1', { esercizioId: 'es-2026' });
    const tutteRighe = await service.listBollettiniRighe(
      'condo-1',
      tuttiBollettini.map((b) => b.id),
    );
    const gestioni = await service.listGestioniEsercizio('condo-1', 'es-2026');
    const classif = classificaERaggruppaBollettini({
      bollettini: tuttiBollettini,
      righeBollettini: tutteRighe,
      rateTestate: store.rate_testata as Array<{
        id: string;
        gestione_id?: string | null;
        numero_rata?: number | null;
        data_scadenza: string;
        descrizione: string;
      }>,
      rateDettagli: store.rate_dettaglio as Array<{
        id: string;
        rata_testata_id: string;
        bollettino_id?: string | null;
      }>,
      gestioni,
    });

    assert.equal(classif.gruppi.length, 3);
    assert.equal(classif.gruppi[0]!.titolo, '1ª Rata (1/2) Esercizio 2026');
    assert.equal(classif.gruppi[1]!.tipo, 'STRAORDINARIA');
    assert.equal(classif.gruppi[2]!.titolo, '2ª Rata (2/2) Esercizio 2026');

    // Emette selettivamente SOLO la 1ª Rata
    const idsPrimaRata = classif.gruppi[0]!.bollettiniInBozza.map((b) => b.id);
    assert.equal(idsPrimaRata.length, 2);

    const esitoEmissione = await service.emettiBollettiniInBlocco({
      condominioId: 'condo-1',
      bollettinoIds: idsPrimaRata,
      confermatoDa: 'admin-1',
      dataEmissione: '2026-03-01',
    });
    assert.equal(esitoEmissione.emessi.length, 2);
    assert.equal(esitoEmissione.falliti.length, 0);

    // Verifica: 1ª Rata pubblicata & bollettini EMESSI; 2ª Rata & Straordinaria ancora non pubblicati & in BOZZA
    const rt1 = store.rate_testata!.find((r) => r.id === pianoOrd.rateTestata[0]!.id)!;
    const rt2 = store.rate_testata!.find((r) => r.id === pianoOrd.rateTestata[1]!.id)!;
    const rtStr = store.rate_testata!.find((r) => r.id === strRes.rateTestata[0]!.id)!;
    assert.equal(rt1.pubblicata, true);
    assert.equal(rt2.pubblicata, false);
    assert.equal(rtStr.pubblicata, false);

    const bollsDopo = await service.listBollettini('condo-1', { esercizioId: 'es-2026' });
    const emessiIds = new Set(bollsDopo.filter((b) => b.stato === 'EMESSO').map((b) => b.id));
    const bozzeCount = bollsDopo.filter((b) => b.stato === 'BOZZA').length;
    assert.equal(emessiIds.size, 2);
    assert.ok(idsPrimaRata.every((id) => emessiIds.has(id)));
    assert.equal(bozzeCount, 4);
  });

  it('service: accorpa una Spesa Straordinaria dentro i bollettini in bozza della 2ª Rata e crea bollettino separato solo per eventuale nudo proprietario mancante', async () => {
    const { db, store } = creaMockSupabase();
    store.gestioni_esercizio = [];
    store.rate_testata = [
      {
        id: 'rt-2',
        condominio_id: 'condo-1',
        esercizio_id: 'es-2026',
        gestione_id: null,
        numero_rata: 2,
        data_scadenza: '2026-06-30',
        descrizione: '2ª Rata (2/2) Esercizio 2026',
        pubblicata: false,
      },
    ];
    store.rate_dettaglio = [
      {
        id: 'rd-2-u1',
        condominio_id: 'condo-1',
        rata_testata_id: 'rt-2',
        unita_id: 'u-1',
        utente_id: 'prop-rossi',
        soggetto_id: 'sogg-rossi',
        importo_dovuto: 100,
        importo_dovuto_centesimi: 10_000,
        bollettino_id: 'boll-2-rossi',
      },
      {
        id: 'rd-2-u2',
        condominio_id: 'condo-1',
        rata_testata_id: 'rt-2',
        unita_id: 'u-2',
        utente_id: 'usuf-verdi',
        soggetto_id: 'sogg-usuf-verdi',
        importo_dovuto: 150,
        importo_dovuto_centesimi: 15_000,
        bollettino_id: 'boll-2-usuf',
      },
    ];
    store.bollettini = [
      {
        id: 'boll-2-rossi',
        condominio_id: 'condo-1',
        esercizio_id: 'es-2026',
        anno: 2026,
        numero_progressivo: 5,
        destinatario_utente_id: 'prop-rossi',
        destinatario_soggetto_id: 'sogg-rossi',
        intestazione_destinatario: 'Mario Rossi',
        totale_centesimi: 10_000,
        importo_pagato_centesimi: 0,
        data_scadenza: '2026-06-30',
        stato: 'BOZZA',
        causale_versamento: '2ª Rata (2/2) Esercizio 2026 — Avviso n. 5/2026',
        versione_lock: 1,
      },
      {
        id: 'boll-2-usuf',
        condominio_id: 'condo-1',
        esercizio_id: 'es-2026',
        anno: 2026,
        numero_progressivo: 6,
        destinatario_utente_id: 'usuf-verdi',
        destinatario_soggetto_id: 'sogg-usuf-verdi',
        intestazione_destinatario: 'Usufruttuario Verdi',
        totale_centesimi: 15_000,
        importo_pagato_centesimi: 0,
        data_scadenza: '2026-06-30',
        stato: 'BOZZA',
        causale_versamento: '2ª Rata (2/2) Esercizio 2026 — Avviso n. 6/2026',
        versione_lock: 1,
      },
    ];
    store.bollettini_righe = [
      {
        id: 'br-2-rossi',
        condominio_id: 'condo-1',
        bollettino_id: 'boll-2-rossi',
        rata_dettaglio_id: 'rd-2-u1',
        unita_id: 'u-1',
        gestione_id: null,
        descrizione: '2ª Rata — Int. 1',
        importo_centesimi: 10_000,
        data_scadenza: '2026-06-30',
      },
      {
        id: 'br-2-usuf',
        condominio_id: 'condo-1',
        bollettino_id: 'boll-2-usuf',
        rata_dettaglio_id: 'rd-2-u2',
        unita_id: 'u-2',
        gestione_id: null,
        descrizione: '2ª Rata — Int. 2',
        importo_centesimi: 15_000,
        data_scadenza: '2026-06-30',
      },
    ];

    const service = createContabilitaService(db, { auditClientSide: false });
    const esito = await service.generaBollettiniSpesaStraordinaria({
      condominioId: 'condo-1',
      esercizioId: 'es-2026',
      titoloSpesa: 'Ripristino cornicione',
      importoTotaleCent: 100_000, // 1.000,00 € (400 € Rossi, 600 € Nudo Prop Verdi)
      modalitaBollettino: 'ACCORPA_IN_RATA',
      rataTestataTargetId: 'rt-2',
      unita: [
        {
          unitaId: 'u-1',
          interno: 'Int. 1',
          millesimi: 400,
          utenteId: 'prop-rossi',
          soggettoId: 'sogg-rossi',
          intestazione: 'Mario Rossi',
        },
        {
          unitaId: 'u-2',
          interno: 'Int. 2',
          millesimi: 600,
          titolarita: [
            {
              utenteId: 'usuf-verdi',
              soggettoId: 'sogg-usuf-verdi',
              intestazione: 'Usufruttuario Verdi',
              ruoloTitolarita: 'USUFRUTTUARIO',
              dataInizio: '2020-01-01',
            },
            {
              utenteId: 'nudo-verdi',
              soggettoId: 'sogg-nudo-verdi',
              intestazione: 'Nudo Prop. Verdi',
              ruoloTitolarita: 'NUDO_PROPRIETARIO',
              dataInizio: '2020-01-01',
            },
          ],
        },
      ],
      autoreId: 'admin-1',
    });

    // Mario Rossi accorpato sul suo bollettino di 2ª rata (100 + 400 = 500 €)
    assert.equal(esito.bollettiniAggiornati?.length, 1);
    const bollRossi = store.bollettini.find((b) => b.id === 'boll-2-rossi')!;
    assert.equal(bollRossi.totale_centesimi, 50_000);
    assert.match(String(bollRossi.causale_versamento), /Ripristino cornicione/);

    // Il Nudo Proprietario (diverso dall'usufruttuario di 2ª rata) ottiene un bollettino separato da 600 €
    assert.equal(esito.bollettiniBozza.length, 1);
    assert.equal(esito.bollettiniBozza[0]!.bollettino.totale_centesimi, 60_000);
    assert.equal(esito.bollettiniBozza[0]!.bollettino.destinatario_soggetto_id, 'sogg-nudo-verdi');

    // Verifica classificazione: boll-2-rossi resta nel gruppo 2ª Rata ma con flag contieneStraordinaria = true
    const tuttiBoll = await service.listBollettini('condo-1', { esercizioId: 'es-2026' });
    const tutteRighe = await service.listBollettiniRighe(
      'condo-1',
      tuttiBoll.map((b) => b.id),
    );
    const classif = classificaERaggruppaBollettini({
      bollettini: tuttiBoll,
      righeBollettini: tutteRighe,
      rateTestate: store.rate_testata as Array<{
        id: string;
        gestione_id?: string | null;
        numero_rata?: number | null;
        data_scadenza: string;
        descrizione: string;
      }>,
      rateDettagli: store.rate_dettaglio as Array<{
        id: string;
        rata_testata_id: string;
        bollettino_id?: string | null;
      }>,
      gestioni: store.gestioni_esercizio as Array<{ id: string; tipo: string; nome?: string | null }>,
    });

    const cRossi = classif.perBollettino.get('boll-2-rossi')!;
    assert.equal(cRossi.tipo, 'ORDINARIA');
    assert.equal(cRossi.contieneStraordinaria, true);
    assert.equal(cRossi.titolo, '2ª Rata (2/2) Esercizio 2026');
  });

  it('preparaBollettiniConguaglio e service.generaBollettiniConguaglio creano bollettini a parte solo per unità a debito', async () => {
    const pura = preparaBollettiniConguaglio({
      annoEsercizio: 2026,
      dataScadenza: '2027-01-31',
      conguagliDebito: [
        {
          conguaglioId: 'c-1',
          unitaId: 'u-1',
          interno: 'Int. 1',
          utenteId: 'prop-rossi',
          soggettoId: 'sogg-rossi',
          intestazioneDestinatario: 'Mario Rossi',
          saldoDebitoCent: 12_000,
        },
        {
          conguaglioId: 'c-2',
          unitaId: 'u-2',
          interno: 'Box 1',
          utenteId: 'prop-rossi',
          soggettoId: 'sogg-rossi',
          intestazioneDestinatario: 'Mario Rossi',
          saldoDebitoCent: 3_000,
        },
        {
          conguaglioId: 'c-3',
          unitaId: 'u-3',
          interno: 'Int. 2',
          utenteId: 'prop-verdi',
          soggettoId: 'sogg-verdi',
          intestazioneDestinatario: 'Luigi Verdi',
          saldoDebitoCent: -5_000, // in credito: va ignorato
        },
      ],
    });
    assert.equal(pura.bollettiniProposti.length, 1);
    assert.equal(pura.bollettiniProposti[0]!.totaleCent, 15_000);
    assert.equal(pura.bollettiniProposti[0]!.righe.length, 2);

    const { db, store } = creaMockSupabase();
    store.esercizi_contabili = [
      { id: 'es-2026', condominio_id: 'condo-1', anno: 2026, data_inizio: '2026-01-01', data_fine: '2026-12-31' },
    ];
    store.palazzi = [{ id: 'pal-1', condominio_id: 'condo-1' }];
    store.unita_immobiliari = [
      { id: 'u-1', palazzo_id: 'pal-1', interno: 'Int. 1' },
      { id: 'u-2', palazzo_id: 'pal-1', interno: 'Int. 2' },
    ];
    store.anagrafiche_unita = [
      { id: 'au-1', unita_id: 'u-1', utente_id: 'u-rossi', soggetto_id: 'sogg-rossi', ruolo_titolarita: 'PROPRIETARIO', is_referente_bollettino: true, data_fine: null },
      { id: 'au-2', unita_id: 'u-2', utente_id: 'u-verdi', soggetto_id: 'sogg-verdi', ruolo_titolarita: 'PROPRIETARIO', is_referente_bollettino: true, data_fine: null },
    ];
    store.soggetti_contabili = [
      { id: 'sogg-rossi', condominio_id: 'condo-1', nome_denominazione: 'Mario Rossi' },
      { id: 'sogg-verdi', condominio_id: 'condo-1', nome_denominazione: 'Luigi Verdi' },
    ];
    store.utenti = [];
    store.conguagli_unita = [
      {
        id: 'cg-deb',
        condominio_id: 'condo-1',
        esercizio_id: 'es-2026',
        gestione_id: null,
        unita_id: 'u-1',
        utente_id: 'u-rossi',
        soggetto_id: 'sogg-rossi',
        periodo_da: '2026-01-01',
        periodo_a: '2026-12-31',
        quota_consuntivo_centesimi: 64_000,
        rate_versate_centesimi: 50_000,
        saldo_conguaglio_centesimi: 14_000, // Debito 140 €
        modalita_regolazione: 'DA_REGOLARE',
      },
      {
        id: 'cg-cred',
        condominio_id: 'condo-1',
        esercizio_id: 'es-2026',
        gestione_id: null,
        unita_id: 'u-2',
        utente_id: 'u-verdi',
        soggetto_id: 'sogg-verdi',
        periodo_da: '2026-01-01',
        periodo_a: '2026-12-31',
        quota_consuntivo_centesimi: 40_000,
        rate_versate_centesimi: 48_000,
        saldo_conguaglio_centesimi: -8_000, // Credito 80 €
        modalita_regolazione: 'DA_REGOLARE',
      },
    ];

    const service = createContabilitaService(db, { auditClientSide: false });
    const res = await service.generaBollettiniConguaglio({
      condominioId: 'condo-1',
      esercizioId: 'es-2026',
      dataScadenza: '2027-01-31',
      autoreId: 'admin-1',
    });

    assert.equal(res.bollettiniBozza.length, 1);
    assert.equal(res.bollettiniBozza[0]!.bollettino.totale_centesimi, 14_000);
    assert.match(String(res.bollettiniBozza[0]!.bollettino.causale_versamento), /Conguaglio Esercizio 2026/);
    assert.equal(res.conguagliAggiornati.length, 1);
    assert.equal(res.conguagliAggiornati[0]!.modalita_regolazione, 'COMPENSATO_RATA');
    assert.ok(res.conguagliAggiornati[0]!.rata_compensazione_id);
    // Il conguaglio a credito resta DA_REGOLARE
    const cred = store.conguagli_unita.find((c) => c.id === 'cg-cred')!;
    assert.equal(cred.modalita_regolazione, 'DA_REGOLARE');
  });

  it('service: riportaConguaglioNuovoEsercizio registra saldi_pregressi con centesimi sincronizzati', async () => {
    const { db, store } = creaMockSupabase();
    store.esercizi_contabili = [
      { id: 'es-2026', condominio_id: 'condo-1', anno: 2026, data_inizio: '2026-01-01', data_fine: '2026-12-31' },
      { id: 'es-2027', condominio_id: 'condo-1', anno: 2027, data_inizio: '2027-01-01', data_fine: '2027-12-31' },
    ];
    store.saldi_pregressi = [];
    store.conguagli_unita = [
      {
        id: 'cg-deb-1',
        condominio_id: 'condo-1',
        esercizio_id: 'es-2026',
        gestione_id: null,
        unita_id: 'u-1',
        utente_id: 'u-rossi',
        soggetto_id: 'sogg-rossi',
        saldo_conguaglio_centesimi: 14_050,
        modalita_regolazione: 'DA_REGOLARE',
      },
      {
        id: 'cg-cred-2',
        condominio_id: 'condo-1',
        esercizio_id: 'es-2026',
        gestione_id: null,
        unita_id: 'u-2',
        utente_id: 'u-verdi',
        soggetto_id: 'sogg-verdi',
        saldo_conguaglio_centesimi: -8_525,
        modalita_regolazione: 'DA_REGOLARE',
      },
    ];

    const service = createContabilitaService(db, { auditClientSide: false });
    const res1 = await service.riportaConguaglioNuovoEsercizio({
      conguaglioId: 'cg-deb-1',
      condominioId: 'condo-1',
      esercizioDestinazioneId: 'es-2027',
      autoreId: 'admin-1',
    });
    assert.equal(res1.conguaglio.modalita_regolazione, 'RIPORTATO_NUOVO_ESERCIZIO');
    assert.equal(res1.saldoPregresso?.importo_centesimi, 14_050);
    assert.equal(res1.saldoPregresso?.importo, 140.5);

    const res2 = await service.riportaConguaglioNuovoEsercizio({
      conguaglioId: 'cg-cred-2',
      condominioId: 'condo-1',
      esercizioDestinazioneId: 'es-2027',
      autoreId: 'admin-1',
    });
    assert.equal(res2.conguaglio.modalita_regolazione, 'RIPORTATO_NUOVO_ESERCIZIO');
    assert.equal(res2.saldoPregresso?.importo_centesimi, -8_525);
    assert.equal(res2.saldoPregresso?.importo, -85.25);
  });
});
