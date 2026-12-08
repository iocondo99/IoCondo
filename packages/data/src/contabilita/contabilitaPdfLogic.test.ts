import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filtraEstrattoContoPerUnita,
  generaHtmlEstrattoContoCondomino,
  generaHtmlRendicontoGenerale,
  generaPdfBinarioEstrattoContoCondomino,
  generaPdfBinarioRendicontoGenerale,
  nomeFileEstrattoContoCondomino,
  nomeFileRendicontoGenerale,
  type EstrattoContoCondominoPdfInput,
  type RendicontoGeneralePdfInput,
} from './contabilitaPdfLogic.ts';
import { costruisciRiepilogoFinanziario } from './rendicontoLogic.ts';

function decodificaPdf(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += String.fromCharCode(b);
  return out;
}

function creaDatiGeneraliDiProva(): RendicontoGeneralePdfInput {
  const riepilogo = costruisciRiepilogoFinanziario({
    saldoInizialeContoCent: 100000,
    saldoInizialeCassaCent: 5000,
    movimenti: [
      { importoCent: 200000, segno: '+', mezzo: 'CONTO' },
      { importoCent: 150000, segno: '-', mezzo: 'CONTO' },
    ],
    creditiVersoCondomini: [{ unitaId: 'u1', importoCent: 25000 }],
    debitiVersoFornitori: [{ fornitoreId: 'f1', importoCent: 10000 }],
    fondi: [{ id: 'fd1', nome: 'Fondo TFR', tipo: 'SPECIALE', saldoCent: 50000 }],
  });

  return {
    condominio: {
      id: 'cond-1',
      nome: 'Condominio Parco Verde',
      codiceFiscale: '90012345678',
      indirizzo: 'Via Roma 10',
      citta: 'Milano',
      cap: '20121',
      provincia: 'MI',
      iban: 'IT60X0542811101000000123456',
      amministratoreNome: 'Dott. Marco Bianchi',
      amministratoreEmail: 'studio@bianchi.it',
    },
    esercizio: {
      id: 'es-2026',
      anno: 2026,
      dataInizio: '2026-01-01',
      dataFine: '2026-12-31',
      stato: 'CONSUNTIVO',
      statoRendiconto: 'COMPLETO',
      notaSintetica: 'Gestione regolare con manutenzione ascensore.',
      registroCompleto: true,
      deliberaApprovazione: 'Delibera n. 12/2026',
    },
    riepilogoFinanziario: riepilogo,
    fondi: [
      {
        id: 'fd1',
        nome: 'Fondo TFR',
        tipo: 'SPECIALE',
        stato: 'ATTIVO',
        saldoAttualeCent: 50000,
        obiettivoCent: 100000,
      },
    ],
    spesePerCategoria: [
      {
        codice: 'PUL',
        categoriaNome: 'Pulizie Scale',
        tabellaNome: 'Tabella Scale',
        importoPreventivoCent: 120000,
        importoConsuntivoCent: 150000,
        movimenti: [
          {
            id: 'm1',
            numeroProgressivo: 1,
            data: '2026-03-15',
            descrizione: 'Pulizie primo trimestre <script>alert(1)</script>',
            fornitoreNome: 'Pulizie Srl',
            tabellaNome: 'Tabella Scale',
            tagSpesa: 'ORDINARIA',
            importoCent: 150000,
            numeroFattura: 'FT-22',
          },
        ],
      },
    ],
    tabelloneRiparto: [
      {
        unitaId: 'u1',
        unitaLabel: 'Palazzo A - Int. 1',
        titolareNome: 'Mario Rossi',
        millesimiGenerali: 250,
        quotaOrdinariaCent: 50000,
        quotaStraordinariaCent: 0,
        totaleConsuntivoCent: 50000,
        rateVersateCent: 45000,
        saldoConguaglioCent: 5000,
      },
      {
        unitaId: 'u2',
        unitaLabel: 'Palazzo A - Int. 2',
        titolareNome: 'Luigi Verdi',
        millesimiGenerali: 750,
        quotaOrdinariaCent: 100000,
        quotaStraordinariaCent: 0,
        totaleConsuntivoCent: 100000,
        rateVersateCent: 110000,
        saldoConguaglioCent: -10000,
      },
    ],
    registroCronologico: [
      {
        numeroProgressivo: 1,
        data: '2026-03-15',
        descrizione: 'Pulizie primo trimestre',
        categoria: 'Pulizie Scale',
        mezzo: 'CONTO',
        segno: '-',
        importoCent: 150000,
        saldoProgressivoCent: -150000,
        allegatoPresente: true,
      },
    ],
    pianoRate: [
      {
        numeroRata: 1,
        descrizione: '1a Rata Ordinaria',
        dataScadenza: '2026-04-30',
        pubblicata: true,
        totaleEmessoCent: 155000,
        totaleIncassatoCent: 155000,
        residuoCent: 0,
      },
    ],
    sintesiMorosita: {
      numeroPosizioniScadute: 0,
      totaleScadutoCent: 0,
      posizioniOltre180gg: 0,
    },
    dataGenerazione: new Date('2026-12-08T10:00:00Z'),
  };
}

function creaEstrattoDiProvaContaminato(): EstrattoContoCondominoPdfInput {
  return {
    condominio: {
      id: 'cond-1',
      nome: 'Condominio Parco Verde',
      iban: 'IT60X0542811101000000123456',
      amministratoreNome: 'Dott. Marco Bianchi',
    },
    esercizio: {
      id: 'es-2026',
      anno: 2026,
      dataInizio: '2026-01-01',
      dataFine: '2026-12-31',
      stato: 'CONSUNTIVO',
      registroCompleto: true,
    },
    unita: {
      id: 'unita-A',
      palazzoNome: 'Palazzo A',
      scalaNome: 'Scala A',
      interno: '1',
      piano: 1,
      etichetta: 'Palazzo A - Int. 1',
    },
    titolare: {
      utenteId: 'user-A',
      nome: 'Mario Rossi',
      email: 'mario.rossi@example.com',
      periodoDa: '2026-01-01',
      periodoA: '2026-12-31',
    },
    quoteMillesimali: [
      { tabellaNome: 'Tabella Generale', tipoTabella: 'PROPRIETA', millesimi: 250 },
    ],
    conguaglio: {
      quotaConsuntivoCent: 50000,
      rateVersateCent: 45000,
      saldoConguaglioCent: 5000,
      modalitaRegolazione: 'DA_REGOLARE',
    },
    ripartiSpese: [
      {
        movimentoId: 'm1',
        unitaId: 'unita-A',
        utenteId: 'user-A',
        data: '2026-03-15',
        categoria: 'Pulizie Scale',
        descrizione: 'Pulizie trimestrali',
        tagSpesa: 'ORDINARIA',
        tabellaNome: 'Tabella Generale',
        totaleSpesaCondominioCent: 200000,
        valoreMillesimale: 250,
        sommaMillesimiPartecipanti: 1000,
        quotaPersonaleCent: 50000,
      },
      // Riga CONTAMINATA di un altro condomino (unita-B) che NON deve comparire!
      {
        movimentoId: 'm-altro',
        unitaId: 'unita-B',
        utenteId: 'user-B',
        data: '2026-03-20',
        categoria: 'Spese Luigi Verdi',
        descrizione: 'Spesa riservata Luigi Verdi',
        tagSpesa: 'STRAORDINARIA',
        tabellaNome: 'Tabella B',
        totaleSpesaCondominioCent: 99999,
        valoreMillesimale: 500,
        sommaMillesimiPartecipanti: 1000,
        quotaPersonaleCent: 99999,
      },
    ],
    bollettiniERate: [
      {
        id: 'r1',
        unitaId: 'unita-A',
        tipo: 'RATA',
        descrizione: 'Rata 1/2026',
        dataScadenza: '2026-04-30',
        dataPagamento: '2026-04-28',
        importoDovutoCent: 45000,
        importoVersatoCent: 45000,
        residuoCent: 0,
        stato: 'PAGATO',
      },
      // Bollettino CONTAMINATO di unita-B!
      {
        id: 'b-altro',
        unitaId: 'unita-B',
        tipo: 'BOLLETTINO',
        descrizione: 'Bollettino segreto Luigi Verdi',
        dataScadenza: '2026-05-30',
        importoDovutoCent: 99999,
        importoVersatoCent: 0,
        residuoCent: 99999,
        stato: 'SCADUTO',
      },
    ],
    dataGenerazione: new Date('2026-12-08T10:00:00Z'),
  };
}

test('generaHtmlRendicontoGenerale produce tutti e 6 i fogli ed esegue escape HTML', () => {
  const input = creaDatiGeneraliDiProva();
  const html = generaHtmlRendicontoGenerale(input);

  assert.equal((html.match(/<section class="foglio">/g) ?? []).length, 6);
  assert.ok(html.includes('Foglio 1 di 6'));
  assert.ok(html.includes('Foglio 6 di 6'));
  assert.ok(html.includes('Mario Rossi'));
  assert.ok(html.includes('Luigi Verdi'));
  assert.ok(!html.includes('<script>alert(1)</script>'), 'XSS deve essere escapato');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});

test('generaPdfBinarioRendicontoGenerale genera un PDF binario a 6+ fogli valido', () => {
  const input = creaDatiGeneraliDiProva();
  const bytes = generaPdfBinarioRendicontoGenerale(input);
  const txt = decodificaPdf(bytes);

  assert.ok(txt.startsWith('%PDF-1.4'));
  assert.ok(txt.trimEnd().endsWith('%%EOF'));
  const pages = txt.match(/\/Type \/Page\b/g) ?? [];
  assert.ok(pages.length >= 6, `attese almeno 6 pagine, trovate ${pages.length}`);
});

test('sicurezza negativo: estratto conto individuale isola rigorosamente la singola unita (HTML e binario)', () => {
  const contaminato = creaEstrattoDiProvaContaminato();
  const filtrato = filtraEstrattoContoPerUnita(contaminato);

  assert.equal(filtrato.ripartiSpese.length, 1);
  assert.equal(filtrato.bollettiniERate.length, 1);
  assert.equal(filtrato.ripartiSpese[0]!.unitaId, 'unita-A');
  assert.equal(filtrato.bollettiniERate[0]!.unitaId, 'unita-A');

  const html = generaHtmlEstrattoContoCondomino(contaminato);
  assert.equal((html.match(/<section class="foglio">/g) ?? []).length, 3);
  assert.ok(html.includes('RISERVATO AL SOLO CONDÒMINO'));
  assert.ok(html.includes('Mario Rossi'));
  assert.ok(!html.includes('Luigi Verdi'), 'dati altro condomino non devono comparire in HTML');
  assert.ok(!html.includes('999,99'), 'importi altro condomino non devono comparire in HTML');
  assert.ok(!html.includes('unita-B'));

  const bytes = generaPdfBinarioEstrattoContoCondomino(contaminato);
  const txt = decodificaPdf(bytes);
  assert.ok(txt.startsWith('%PDF-1.4'));
  assert.ok(txt.trimEnd().endsWith('%%EOF'));
  const pages = txt.match(/\/Type \/Page\b/g) ?? [];
  assert.equal(pages.length, 3);
  assert.ok(txt.includes('Mario Rossi'));
  assert.ok(!txt.includes('Luigi Verdi'), 'dati altro condomino non devono comparire nel PDF binario');
  assert.ok(!txt.includes('999,99'), 'importi altro condomino non devono comparire nel PDF binario');
});

test('nomi file PDF sono sanitizzati e distinguono generale e singolo condomino', () => {
  assert.equal(
    nomeFileRendicontoGenerale({ condominioNome: 'Condominio Parco Verde', anno: 2026 }),
    'rendiconto-generale-condominio-parco-verde-2026.pdf',
  );
  assert.equal(
    nomeFileEstrattoContoCondomino({
      condominioNome: 'Condominio Parco Verde',
      anno: 2026,
      interno: '1/A',
      nominativo: 'Mario Rossi',
    }),
    'estratto-conto-condominio-parco-verde-2026-int-1-a-mario-rossi.pdf',
  );
});
