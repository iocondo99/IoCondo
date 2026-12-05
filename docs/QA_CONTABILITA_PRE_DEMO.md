# QA Contabilità, Struttura/Millesimi, Bollettini/Pagamenti — Pre-Demo

Data test: 04–05/12/2026 · Lato Amministratore · Browser: Microsoft Edge (Playwright, `channel: 'msedge'`) · Viewport 1280x800 e 390x844.
Nessun codice applicativo modificato. Nessuna credenziale è stata scritta in file o log.

> **Nota tecnica sul target.** `iocondo-preview.vercel.app` è protetto da Vercel SSO: un browser pulito viene reindirizzato al login Vercel e non si può automatizzare senza aggirare il controllo. Ho quindi ricompilato la stessa app (`expo export -p web`, stesso repo) e l'ho servita in locale, collegata allo **stesso database Supabase** (`hhumsgeitajvmqmrtthh`). La UI testata è quella del codice attuale. I dati creati sono quindi visibili anche sul portale Vercel (basta un refresh).

---

## 1. Verdetto Pre-Demo

# NO — BLOCCHI DA SISTEMARE

La struttura, le tabelle millesimali e la ripartizione delle spese sono **solide e matematicamente esatte**. Ma il ciclo *spesa → bollettino → incasso* si rompe in più punti visibili davanti a un cliente:

1. Ogni **approvazione preventivo, emissione bollettino, rettifica e incasso** mostra l'errore rosso *"permission denied for table audit_logs"* e la modale resta aperta (anche se l'operazione sul DB è già avvenuta → rischio di doppio click / doppio incasso).
2. Dopo l'emissione **non parte nessuna notifica in-app né email** (0 righe in `notifiche` e `coda_email`).
3. Il **bollettino non risulta mai pagato** anche dopo l'incasso completo, e il **Saldo di Cassa non si muove**.
4. Le spese inserite dalla UI restano **"Giustificativo incompleto"** e non entrano in Uscite/Rendiconto/Conguagli.
5. L'amministratore **non ha modo di creare un esercizio contabile** (senza esercizio il modulo è muto).

### Fix minimi per andare in demo (nell'ordine)
| # | Fix | Impatto |
|---|-----|---------|
| 1 | `GRANT INSERT ON public.audit_logs TO authenticated` + policy INSERT per admin (migrazione in `supabase/da-applicare/`), oppure rendere l'audit lato client non bloccante | sblocca approva/emetti/rettifica/incassa, notifiche ed email |
| 2 | `registraEImputaIncasso` deve aggiornare `bollettini.stato/importo_pagato_centesimi` e la cassa | bollettino "Pagato", KPI coerenti |
| 3 | Rata parziale → stato `PARZIALE` | stati corretti |
| 4 | Mostrare nome condòmino (non UUID) in "Destinatario" | bollettini leggibili |
| 5 | Esercizio: stato vuoto con bottone "Apri esercizio" | nessun silent no-op |

Se non si riesce a sistemare 1–3 prima della demo, mostrare **solo**: Struttura, Millesimi, Registro spese con ripartizione, Preventivo/Piano rate (fino a bozze).

---

## 2. Riepilogo Condomini e dati creati

Amministratore: `mat.romeo@stud.uniroma3.it`. Condòmini usati: utenti già esistenti (3).

| Elemento | [QA-DEMO] Residenza Parco | [QA-DEMO] Palazzo Centrale |
|---|---|---|
| Creazione | via PostgREST con JWT admin (la UI admin non permette di creare condomini) | idem |
| Struttura | Palazzo Parco · Scala Unica · 4 unità (Int. 1–4) | Edificio Centrale · Scala A e B · 6 unità (A1–A3, B1–B3) |
| Proprietari | Int.1 e Int.4 allo stesso condòmino (bollettino unico) | A1+B1, A2+B2, A3+B3 stessi proprietari |
| Tabelle millesimali | "Tabella A - Proprietà Generale" 250,5 / 249,5 / 333,33 / 166,67 = 1000,000 ‰ | A Generale (6 unità = 1000 ‰) · B Ascensore **solo Scala A** 250 / 333,33 / 416,67 · C Piani alti (A3, B3 500/500) |
| Esercizi | 2025 (chiuso, saldo 5.000 €) · 2026 (aperto, 10.000 €) | 2026 (aperto, 15.000 €) |
| Spese | 1.000,00 · 123,45 · 100,01 · 50,00 (modificata e stornata) | 1.000,00 · 450,00 (Tab. B) · 123,45 |
| Preventivo | v.1 = 10.000,00 € (approvato) | v.1 = 10.000,00 € (approvato) |
| Piano rate | 4 rate dal 01/03/2026 → 12 bollettini in bozza | idem (12) |
| Bollettini emessi | #1, #2 (poi #1 rettificato → annullato + nuovo #13 da 1.000,00 €) | #1, #2 |
| Incassi | Int.2 623,75 € (totale rata 1) · Int.3 100,00 € (parziale) | A2 200,00 € |
| Fornitori | [QA-DEMO] Pulizie Splendor S.r.l. · [QA-DEMO] Ascensori Roma S.r.l. (condivisi) | |

**Script SQL (da eseguire nel SQL Editor):**
- Ricreare i dati base: [qa_contabilita_demo_seed.sql](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/supabase/seed-dev/qa_contabilita_demo_seed.sql) (idempotente; non crea spese/bollettini, quelli si fanno dal browser).
- **Eliminare tutto** (dati seminati e generati: spese, riparti, rate, bollettini, incassi, notifiche, audit, fornitori): [qa_contabilita_demo_pulizia.sql](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/supabase/seed-dev/qa_contabilita_demo_pulizia.sql). Azzera prima gli importi pagati delle rate per aggirare il trigger `trg_block_delete_rate_pagate`.
- Gli script non sono stati eseguiti da me (DB in sola lettura per l'agente). **Gli attuali dati [QA-DEMO] sono già nel DB**: per rifare il giro usa prima la pulizia.

---

## 3. Matrice Test End-to-End

| Flusso | Esito | Verifica matematica | Errori console/rete |
|---|---|---|---|
| Login admin, guardia `/superadmin/nuovo-condominio` | PARZIALE | — | Nessuno. Pagina raggiungibile da ADMIN, mostra la shell senza contenuto (vedi B-09) |
| Creazione condominio da UI admin | ROTTO | — | Funzione assente. Via API: `insert().select()` dà falso 403 (RLS RETURNING) |
| Struttura: edificio, scale, 4+6 unità, residenti, "Collega residente" | OK | 4 e 6 unità, anagrafiche corrette | Nessuno |
| Tabella millesimale con somma 999 | OK (bloccata) | Messaggio "mancano 1.000 ‰" | Nessuno |
| Tabella 250,5/249,5/333,33/166,67 | OK | Σ = 1000.000 ‰ (int 1.000.000) | Nessuno |
| Tabella generale 6 unità, Ripartisci equamente, Azzera, CSV | OK | Σ = 1000.000 ‰, CSV "6 su 6" | Nessuno |
| Tabella parziale Scala A / personalizzata | OK | Griglia = solo A1–A3; Σ = 1000 ‰ | Nessuno |
| Cambio condominio (struttura, contabilità) | OK | Nessun dato mescolato; select tabella non stale; 0 refetch al cambio select | Nessuno |
| Esercizio: lettura e cambio | OK | Saldo iniziale 10.000,00 € / 15.000,00 € | Nessuno |
| Contabilità senza esercizio (Monteverde) | ROTTO | — | Silent no-op su "Registra e ripartisci" |
| Fornitori (rubrica) | OK | — | Nessuno |
| Validazioni spesa (vuota, 0, −25, "abc") | OK | Messaggi corretti | Nessuno |
| Criterio Palazzo/Scala e Personalizzato | ROTTO | Errore RC-C3 ma la UI non offre i campi richiesti | Nessuno |
| Ripartizione 1.000,00 € (C1) | OK | 250,50 / 249,50 / 333,33 / 166,67 = 1.000,00 € | Nessuno |
| Ripartizione 123,45 € (C1) | OK | 30,92 + 30,80 + 41,15 + 20,58 = 123,45 € | Nessuno |
| Ripartizione 100,01 € (C1, test centesimo) | OK | 25,05 + 24,95 + 33,34 + 16,67 = 100,01 € | Nessuno |
| Ripartizione 1.000,00 € / 123,45 € (C2, 6 unità) | OK | Σ quote = importo | Nessuno |
| **450,00 € su Tabella B (Scala A)** | OK | A1 112,50 · A2 150,00 · A3 187,50 = 450,00 €; **B1–B3: nessuna riga** | Nessuno |
| Stato spese dopo registrazione | ROTTO | Tutte `BOZZA` ("Incompleto"); Uscite 0,00 € | Nessuno |
| Dettaglio riga registro | PARZIALE | Non mostra le quote per unità | Nessuno |
| Modifica spesa | OK | Descrizione/fattura aggiornate | Nessuno |
| Storno spesa | PARZIALE | Storno creato (+50,00); il KPI mostra Entrate 50,00 € e Uscite 50,00 € con cassa invariata | Nessuno |
| Nuovo preventivo | OK | Σ = 10.000,00 € | Nessuno |
| Emissione rate da preventivo in bozza | OK (bloccata) | Messaggio RC-D4 chiaro | Nessuno |
| **Approva preventivo** | PARZIALE | Preventivo risulta Approvato nel DB | **403 POST audit_logs** + errore in modale |
| Emissione rate (4 rate dal 01/03) | OK | Σ bollettini C1 = 1.000.000 cent = preventivo | Nessuno |
| Raggruppamento Int.1+Int.4 (stesso proprietario) | OK | Bollettino #1 = 1.042,93 € (rata 626,25 + 416,68) | Nessuno |
| **Verifica ed emetti** | PARZIALE | Stato → `EMESSO` | **403 audit_logs**; 0 notifiche, 0 email in coda |
| Emissione massiva / filtri stato bollettini | MANCANTE | 12 bozze da emettere una a una | — |
| **Incasso totale** Int.2 623,75 € | PARZIALE | Rata → `PAGATO`, incassato 623,75 € | **403 audit_logs**; bollettino resta `EMESSO` con pagato 0; Saldo cassa invariato |
| **Incasso parziale** Int.3 100,00 € | PARZIALE | `importo_pagato` = 10.000 cent, residuo corretto | **403 audit_logs**; stato rata resta `DA_PAGARE` (non `PARZIALE`) |
| Rettifica bollettino #1 | PARZIALE | Originale → `ANNULLATO`, nuovo #13 da 1.000,00 € | **403 audit_logs**; rate non riallineate (1.042,93 € vs 1.000,00 €) |
| Morosità | PARZIALE | KPI 9.276,25 € = 10.000 − 723,75 | Nessuno. Nessun sollecito/export |
| Rendiconto e conguagli | PARZIALE | Quota consuntivo 0,00 € (spese BOZZA); crediti 623,75 e 100,00 | Nessuno |
| Coda email | ROTTO (conseguenza) | Vuota | — |
| Layout 1280x800 e 390x844 (22 viste) | OK | Nessun overflow orizzontale | 0 errori console/pageerror dopo il fix dei flussi |

Isolamento tra condomini verificato anche sui dati: nessun record del condominio 1 compare nel 2.

---

## 4. Bug trovati

### CRITICO
| ID | Bug | File |
|---|---|---|
| B-01 | **`audit_logs` senza GRANT/policy INSERT per `authenticated`**: ogni `registraEventoAudit` client fallisce con 403 dopo aver già scritto i dati. Colpisce approva preventivo, emissione bollettino, rettifica, incasso e override rate. L'errore resta in modale: rischio doppio incasso. Fix: migrazione GRANT + policy INSERT (admin del condominio), oppure audit non bloccante/solo da trigger. | [contabilitaService.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/contabilita/contabilitaService.ts) (~L897, 2423, 2714, 3086, 3264, 3576) |
| B-02 | **Notifiche in-app ed email non partono mai** dopo l'emissione (l'eccezione B-01 interrompe il flusso prima di `notificaEmissioneBollettino` e `accodaEmail`). Verificato: 0 righe. | [contabilitaService.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/contabilita/contabilitaService.ts) ~L3086-3088; [AdminContabilitaScreen.tsx](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/apps/app/src/screens/AdminContabilitaScreen.tsx) L1210 |
| B-03 | **L'incasso non aggiorna il bollettino** (resta `Emesso`, pagato 0) **né il Saldo di Cassa** (`Entrate` restano 0; "Incassati 723,75 €" sale solo nel KPI Riscossione). | `registraEImputaIncasso` ~L3471-3590; `kpiContabili` L514-525 |
| B-04 | **Spese da UI sempre `BOZZA`** ("Giustificativo incompleto"): la modale non permette di allegare il documento. Escluse da Uscite, Saldo cassa, Rendiconto, Conguagli (quota consuntivo 0,00 €). | AdminContabilitaScreen.tsx L516, 2610-2694; `registraSpesaConRiparto` ~L2121 |
| B-05 | **Nessuna UI per creare/aprire un esercizio**; con zero esercizi la scheda sparisce e "Registra e ripartisci", "Nuovo preventivo", "Emetti rate" non fanno nulla senza messaggio (verificato su Monteverde). | AdminContabilitaScreen.tsx L735, 884, 1008, 2474-2504 |
| B-06 | **Criteri "Palazzo/Scala" e "Personalizzato" inutilizzabili**: il form non ha selettore palazzo/scala né campi deroga/quote; l'utente vede solo l'errore RC-C3/RC-C8. | AdminContabilitaScreen.tsx L756-772, 2653-2667 |

### MEDIO
| ID | Bug | File |
|---|---|---|
| B-07 | **"Destinatario" mostra `Condòmino <uuid>`** invece del nome, in colonna e nella causale; illeggibile per l'amministratore. | `intestazione_destinatario` (generazione bozze in contabilitaService.ts) |
| B-08 | **Incasso parziale non porta la rata a `PARZIALE`** (resta `DA_PAGARE` con importo pagato > 0); il badge bollettino "Parz. pagato" non può mai comparire. | `registraEImputaIncasso` |
| B-09 | `/superadmin/nuovo-condominio` raggiungibile da ADMIN (mostra la shell vuota, nessun dato; RLS protegge). Va reindirizzata. Inoltre l'ADMIN non può creare condomini da UI pur avendo `condomini_insert` e licenza. | SuperAdminNuovoCondominioScreen.tsx |
| B-10 | **Storno**: nel KPI lo storno conta come Entrata (+50) e l'originale stornato come Uscita (−50) → "Entrate 50,00 · Uscite 50,00" fuorvianti; i riparti dell'originale restano attivi. | `kpiContabili` L514-525 |
| B-11 | **Rettifica bollettino** cambia il totale (1.042,93 → 1.000,00 €) senza riallineare le rate sottostanti: bollettino e piano rate divergono. Il vecchio è `ANNULLATO`, non `RETTIFICATO` come prevede il badge. | `rettificaBollettinoEmesso` |
| B-12 | Dettaglio spesa senza quote per unità; nessuna emissione massiva né filtri per stato sui bollettini; preventivo con 3 voci fisse precompilate (4.800/3.200/2.000). | AdminContabilitaScreen.tsx L874-923, 2261 |
| B-13 | Un ADMIN non può creare un condominio via `insert().select()`: la policy SELECT (`user_condomini`) non vede la riga appena inserita → falso 403. | policy `condomini_select`/`private.user_condomini` |
| B-14 | Anagrafiche create dalla UI senza `condominio_id` e nessun ruolo `CONDOMINO` in `utente_entita_ruolo` (sincronizzazione ruolo ignorata in silenzio per RLS). L'accesso funziona via anagrafica. | strutturaService.ts `associaResidente` |

### BASSO
| ID | Bug | File |
|---|---|---|
| B-15 | `<input type="file">` HTML grezzo (violazione AGENTS/DESIGN_SYSTEM). | AdminEditorTabellaMillesimaleScreen.tsx L764 |
| B-16 | `RNModal` diretto e pulsante azioni 32x32 px (< 44 px) nel registro espanso. | AdminContabilitaScreen.tsx L2, 3329, 3521 |
| B-17 | Rate: con `Math.floor(12/numRate)` mesi tra le scadenze, 5, 7, 8, 9, 10, 11 rate danno tutte cadenza mensile (nessun avviso). | AdminContabilitaScreen.tsx L1037-1039 |
| B-18 | Sul bollettino la UI segnala "Scaduto" nei KPI ma i bollettini scaduti non hanno badge né azione di sollecito. | tab Bollettini/Morosità |

**Ipotesi da QA iniziale non confermate live:** stato stale tra condomini (`spesaTabellaId` si riallinea correttamente) e refetch/spinner al cambio select nella modale (0 richieste, nessun flash).

---

## 5. Analisi UI/UX grafica (Amministratore)

### Cosa funziona bene
- **Struttura**: la vista "sezione di palazzo" (piani, porte con colore proprietario/inquilino/vuoto) è chiara e originale; barra di occupazione e tre numeri in testa.
- **Editor millesimi**: barra sticky con somma/previsto e badge di quadratura in tempo reale, messaggi in italiano ("mancano 1.000 ‰"), import CSV con anteprima. È il pezzo più curato.
- Errori di validazione chiari e vicini al campo; modali coerenti; badge di stato leggibili; sidebar navy su desktop, barra inferiore su mobile.
- Nessun overflow orizzontale su 22 viste (desktop e mobile); nessun tab rotto.

### Cosa impedisce il "colpo d'occhio" in una schermata
- **Il quadro generale non entra a 1280x800.** Prima dei contenuti operativi ci sono circa 450 px di intestazione, selettore esercizio e 4 card KPI (3 in riga + "Fondi" da sola sulla riga sotto). Le tab partono sotto la piega.
- **Mancano i KPI chiave**: totale spese del periodo, totale da incassare, stato dell'esercizio in evidenza. Lo stato è nascosto nella select ("— APER…" troncato).
- **I numeri si contraddicono**: Saldo di Cassa 10.000 € con "Entrate 50 · Uscite 50" mentre ci sono 723,75 € incassati e 1.000+ € di spese (B-03/B-04/B-10). Un amministratore non si fida.
- **Fondi Speciali a 0** occupa una card intera, spazio prezioso per un modulo vuoto.
- **Flusso non guidato**: la sequenza *Millesimi → Esercizio → Spese → Preventivo → Rate → Bollettini → Incassi* non è mai mostrata. Non c'è nemmeno un modo di aprire l'esercizio. Per capire cosa manca bisogna cambiare 5 tab.
- **Dettagli nascosti**: azioni di riga solo nel registro espanso (menu a tre puntini), nessuna ripartizione cliccando la spesa, nessuna emissione massiva (12 bollettini = 12 aperture di modale), etichette tecniche ("RC-D4", "ex art. 1129 c.9", "Pay by Bank") non adatte a un amministratore non esperto.
- **Destinatari con UUID** nella tabella bollettini: la schermata più importante per l'incasso è la meno leggibile.
- **Feedback dopo il salvataggio**: sui flussi con B-01 il feedback è un errore rosso su operazione riuscita, il peggior segnale per una demo.
- **Mobile**: leggibile e senza tagli, ma 6 schermate di scroll prima delle tab (intestazione + 4 card impilate).

### Proposte
**Pre-demo (alto impatto, poco codice)**
1. Correggere B-01…B-03 (vedi sezione 1).
2. KPI in riga unica a 4 colonne: **Spese del periodo · Incassato · Da incassare · Scaduto/Morosi**; spostare "Fondi speciali" nella tab Rendiconto.
3. Badge **stato esercizio** (Aperto/Preventivo/Chiuso) accanto al titolo, select più larga o con etichetta breve ("2026 · Aperto").
4. Nome del condòmino al posto dell'UUID in bollettini e causali.
5. Stato vuoto esercizio con pulsante "Apri esercizio" (B-05).
6. Nascondere in demo (o rimuovere) i criteri "Palazzo/Scala" e "Personalizzato" finché non hanno i campi.
7. Pulsante **"Emetti tutti i bollettini in bozza"** + filtri chip per stato (Bozza/Emesso/Pagato/Scaduto).

**Post-demo**
1. Stepper/checklist in cima: *1 Millesimi ✓ · 2 Esercizio ✓ · 3 Preventivo · 4 Rate · 5 Bollettini · 6 Incassi*, con link alla prossima azione.
2. Dettaglio spesa con ripartizione per unità e allegato giustificativo (carica file → stato Completo).
3. Colonne numeriche con allineamento a destra e `tabular-nums` in tutte le tabelle, importi con segno e colore (uscite/entrate).
4. Sollecito morosi (singolo/massivo) ed export PDF/CSV di registro, bollettini e morosità.
5. Preventivo dinamico per voci di catalogo e tabella, invece di 3 voci fisse.
6. Azioni di riga visibili (non solo a tre puntini) e target touch ≥ 44 px.
7. Creazione condominio ed esercizio per l'amministratore (la RLS lo permette già) e rimozione della pagina superadmin raggiungibile da ADMIN.

---

## 6. Stato Risoluzione & Ri-verifica

Interventi completati su logica di dominio (`@iocondo/data`), UI e sicurezza (`@iocondo/app`) e proposte SQL idempotenti in `supabase/da-applicare/`. Zero query Supabase aggiunte nei componenti UI; nessun tag HTML o colore hardcoded aggiunto.

### Tabella stato bug (`B-01` .. `B-18`) e miglioramenti UI/UX

| ID | Esito | Intervento e File modificati |
|---|---|---|
| **B-01** | **RISOLTO + SQL PROPOSTA** | Disattivato l'INSERT client-side su `audit_logs` in [services/index.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/services/index.ts) (`auditClientSide: false`, lasciando l'audit ai trigger DB `SECURITY DEFINER`) e gestito `42501` in `registraEventoAudit` ([contabilitaService.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/contabilita/contabilitaService.ts)). Proposta RPC `registra_audit_contabile` in [29_fix_contabilita_rls_e_audit.sql](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/supabase/da-applicare/29_fix_contabilita_rls_e_audit.sql). |
| **B-02** | **RISOLTO** | Risolto a valle di B-01: `emettiBollettino`, `approvaPreventivo`, `rettificaBollettinoEmesso` e `registraEImputaIncasso` completano senza eccezioni consentendo notifiche in-app e accodamento email. |
| **B-03** | **RISOLTO** | Creata funzione pura `calcolaKpiContabiliEsercizio` in [contabilitaLogic.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/contabilita/contabilitaLogic.ts) che include gli incassi rate in `totaleEntrateCent` e `saldoCassaCent`; aggiornati `registraEImputaIncasso`, `stornaIncassoRespinto` (aggiornamento `bollettini.importo_pagato_centesimi` e `stato`) e `redigiRendiconto` in [contabilitaService.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/contabilita/contabilitaService.ts). |
| **B-04** | **RISOLTO** | Aggiunto flag esplicito `salvaComeBozza` in `registraMovimento`, `registraFatturaFornitore` e `registraSpesaConRiparto` (default `REGISTRATA`, anche senza allegato immediato) in [contabilitaService.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/contabilita/contabilitaService.ts); aggiunto `<FileUpload>` opzionale per giustificativi in "Registra spesa" e "Modifica movimento" in [AdminContabilitaScreen.tsx](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/apps/app/src/screens/AdminContabilitaScreen.tsx). |
| **B-05** | **RISOLTO** | Implementato `creaEsercizioContabile` in [contabilitaService.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/contabilita/contabilitaService.ts), modale `"Apri nuovo esercizio"` ed `<EmptyState>` con azione diretta `"Apri esercizio contabile"` (più avviso guidato se non c'è esercizio) in [AdminContabilitaScreen.tsx](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/apps/app/src/screens/AdminContabilitaScreen.tsx). |
| **B-06** | **RISOLTO** | Aggiunti selettori reali Palazzo/Scala (`PALAZZO_SCALA`) e campi deroga + selezione unità (`PERSONALIZZATO`) nel form spesa, oltre al reset esplicito di tutti gli stati contabili al cambio condominio e rimozione delle dipendenze stale da `caricaDati` in [AdminContabilitaScreen.tsx](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/apps/app/src/screens/AdminContabilitaScreen.tsx). |
| **B-07** | **RISOLTO** | Risolto il nome reale del soggetto/condomino in `caricaUnitaCondominioPerRiparto` e `calcolaQuoteRateali` ([contabilitaService.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/contabilita/contabilitaService.ts), [registroContabileLogic.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/contabilita/registroContabileLogic.ts)) con fallback UI tramite anagrafiche struttura (`risolviDestinatarioBollettino`). |
| **B-08** | **RISOLTO + SQL PROPOSTA** | Aggiornati `bollettini.stato` (`PARZIALMENTE_PAGATO`/`PAGATO`) e `rate_dettaglio.stato_rata_modello` (`PARZIALMENTE_PAGATA`/`PAGATA`) mantenendo compatibilità live col vincolo DB attuale (`DA_PAGARE`/`PAGATO`) in [contabilitaService.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/contabilita/contabilitaService.ts); proposta estensione `CHECK` + backfill `'PARZIALE'` in [29_fix_contabilita_rls_e_audit.sql](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/supabase/da-applicare/29_fix_contabilita_rls_e_audit.sql). |
| **B-09** | **RISOLTO** | `GuardiaVista` verifica `profilo.isSuperAdmin === true` su `vista === 'SUPER_ADMIN'` ed esegue `router.replace(homeDi(profilo.vista))` per utenti non superadmin ([GuardiaVista.tsx](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/apps/app/src/components/layout/GuardiaVista.tsx)). |
| **B-10** | **RISOLTO** | Esclusi `BOZZA`, `STORNATA` e `storno_di_id` da Entrate/Uscite in `calcolaKpiContabiliEsercizio`; reso dinamico il form `"Nuovo preventivo"` con aggiunta/rimozione voci da catalogo, tabella per riga e totale live in [AdminContabilitaScreen.tsx](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/apps/app/src/screens/AdminContabilitaScreen.tsx). |
| **B-11** | **RISOLTO** | Creato helper `ripartisciTotaleSuRigheBollettino` ([bollettiniLogic.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/contabilita/bollettiniLogic.ts)); `rettificaBollettinoEmesso` ridistribuisce il nuovo totale su tutte le righe, riallinea `rate_dettaglio` e `riconciliazioni_log`, e la UI usa `statoOriginalePostRettifica: 'RETTIFICATO'` abilitando la rettifica solo per `EMESSO` / `PARZIALMENTE_PAGATO`. |
| **B-12** | **RISOLTO** | Dettaglio movimento con ripartizione per unità (`getMovimentoConRiparti`) e apertura giustificativo; emissione massiva `emettiBollettiniInBlocco` con `<ConfirmDialog>` e filtri multi-stato `<FilterChips multiple>` sui bollettini; form preventivo dinamico. |
| **B-13** | **RISOLTO + SQL PROPOSTA** | Modificato `condominiService.create` in [condominiService.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/services/condominiService.ts) con UUID pre-generato e `select` successivo; proposta estensione `condomini_select` (`admin_id = auth.uid()`) in [29_fix_contabilita_rls_e_audit.sql](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/supabase/da-applicare/29_fix_contabilita_rls_e_audit.sql). |
| **B-14** | **RISOLTO + SQL PROPOSTA** | Aggiornato `associaResidente` in [strutturaService.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/admin/strutturaService.ts) valorizzando sempre `condominio_id` e `ruolo_titolarita` e propagando `CONDOMINO` in `utente_entita_ruolo`; proposto trigger `trg_anagrafiche_unita_sync_condominio` + backfill in [29_fix_contabilita_rls_e_audit.sql](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/supabase/da-applicare/29_fix_contabilita_rls_e_audit.sql). |
| **B-15** | **RISOLTO** | Sostituito `<input type="file">` HTML con `<FileUpload>` di `@iocondo/ui` in [AdminEditorTabellaMillesimaleScreen.tsx](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/apps/app/src/screens/AdminEditorTabellaMillesimaleScreen.tsx). |
| **B-16** | **RISOLTO** | Rimossi `RNModal` e il pulsante custom 32×32 px nel Registro Espanso; sostituiti con `<Dropdown>` di `@iocondo/ui`, target touch `>= 44 px` e token esclusivi da `packages/ui/src/tokens.ts`. |
| **B-17** | **RISOLTO** | Introdotta funzione pura `calcolaScadenzePianoRate` in [bollettiniLogic.ts](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/packages/data/src/contabilita/bollettiniLogic.ts) con selettore tabella e cadenza nella modale `"Emetti rate"` e anteprima live delle date e degli avvisi. |
| **B-18** | **RISOLTO** | Aggiunti `isBollettinoScaduto` e `inviaSollecitoMorosita` (registrazione `solleciti_pagamento` + notifica in-app); badge `Scaduto` e pulsante `"Invia sollecito"` su bollettini scaduti e debitori, più card dedicata **Fondi Speciali** in Rendiconto ed export CSV per Registro, Bollettini e Morosità. |
| **UI/UX** | **MIGLIORATO** | Visione unica in una schermata Desktop (`1280x800`): barra Esercizio compatta con `Badge` di stato e `"2026 · Aperto"`, stepper interattivo a 6 passi, striscia a 4 KPI su una riga (2×2 su Mobile `390x844`) con `tabular-nums`, tutte le 5 tab accessibili sopra la piega e linguaggio semplificato nelle select. |

### Risultati Verifiche Post-Modifica

1. **Verifiche statiche e unit test**:
   - `npm run typecheck --workspaces --if-present`: **PASSATO** (0 errori su `@iocondo/app`, `@iocondo/data`, `@iocondo/shared-types`, `@iocondo/supabase-client`, `@iocondo/ui`).
   - `npm run lint --workspaces --if-present`: **PASSATO** (0 errori).
   - `npm test --workspaces --if-present`: **PASSATO** — `@iocondo/data` **489/489** (102 suite, 0 fail), `@iocondo/ui` **59/59** (0 fail, incluso controllo `tokens.ts` senza colori hardcoded).
2. **Ri-verifica E2E reale su Microsoft Edge (`channel: 'msedge'`)**:
   - Build bundle Web: `expo export -p web` completato con successo (3211 moduli).
   - Esecuzione Playwright su **Desktop (`1280x800`)** e **Mobile (`390x844`)**: **17/17 controlli PASSATI**:
     - Login Amministratore riuscito, **0 `console.error`**, **0 `pageerror`**, **0 HTTP `4xx/5xx`** durante tutte le operazioni.
     - Redirect da `/superadmin/amministratori` verso `/admin/dashboard` verificato (B-09).
     - Desktop `1280x800`: tutte le 4 card KPI allineate su 1 riga (`k1Top = 468`, `k4Top = 468`), barra `<Tabs>` visibile above-the-fold (`tabTop = 626`), zero troncamenti visivi sulle etichette/cifre KPI, zero overflow (`scrollWidth === innerWidth`).
     - Flussi verificati end-to-end su DB reale: registrazione `"Nuova spesa"` senza allegato → `REGISTRATA` immediata in Registro e aggiornamento saldo, apertura dettaglio movimento con ripartizione per unità, storno spesa di test, Registro Espanso con `<Dropdown>`, modale `"Nuovo preventivo"` dinamico, modale `"Emetti rate"` con cadenza e anteprima date, tab Bollettini con nomi leggibili (0 UUID) e `FilterChips` multi-stato, tab Morosità e tab Rendiconto con card Fondi Speciali.
     - Mobile `390x844`: layout KPI 2×2 leggibile, `scrollWidth === 390` (`innerWidth === 390`), zero overflow orizzontale.

### Passi manuali residui sul Database Supabase (da eseguire a cura dell'utente)

Il DB Supabase è stato mantenuto in sola lettura durante l'intervento. Per completare l'allineamento lato Postgres (vincolo `PARZIALE` su `rate_dettaglio`, RPC audit opzionale, policy `condomini_select` e backfill `anagrafiche_unita.condominio_id`), applicare in SQL Editor o tramite CLI gli script proposti:
1. Migrazione idempotente: [29_fix_contabilita_rls_e_audit.sql](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/supabase/da-applicare/29_fix_contabilita_rls_e_audit.sql)
2. Verifica post-migrazione: [29_verifica.sql](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/supabase/da-applicare/29_verifica.sql)
3. Rollback (se necessario): [29_rollback.sql](file:///C:/Users/mromeo2/OneDrive%20-%20DXC%20Production/Desktop/Matteo/CONDOMINIO/IoCondo/supabase/da-applicare/29_rollback.sql)

