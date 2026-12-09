// POST /functions/v1/invia-coda-email
// Worker batch per l'invio delle email accodate in `public.coda_email` tramite SMTP Gmail.
// Protetto con service_role (cron / webhook / accoda-email) oppure admin del condominio (azioni manuali UI).
import { HttpError, isUuid, json, serve } from '../_shared/http.ts';
import { adminClient, isServiceCaller, requireUser, type Db } from '../_shared/auth.ts';
import {
  calcolaProssimoTentativoIso,
  inviaViaGmail,
  leggiCredenzialiGmail,
  type GmailAllegatoPdf,
  type TipoEventoEmail,
} from '../_shared/email.ts';
import {
  generaPdfBollettinoEmesso,
  generaPdfConvocazioneAssemblea,
  isPdfBinarioValido,
  nomeFilePdfBollettino,
  nomeFilePdfConvocazione,
  pulisciDatiAssemblea,
  sanitizzaNomeFileAllegato,
} from '../_shared/pdfAllegati.ts';

interface InviaCodaPayload {
  condominio_id?: string;
  limit?: number;
  action?: 'process' | 'retry_failed';
}

interface RigaCodaRow {
  id: string;
  condominio_id: string;
  amministratore_id: string | null;
  destinatario_utente_id: string | null;
  destinatario_email: string;
  destinatario_nome: string | null;
  tipo_evento: TipoEventoEmail;
  riferimento_tabella: string | null;
  riferimento_id: string | null;
  idempotency_key: string;
  from_email: string;
  reply_to_email: string | null;
  oggetto: string;
  html_body: string;
  text_body: string;
  tentativi: number;
  max_tentativi: number;
}

const MAX_PDF_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const BUCKET_DOCUMENTI_CONDOMINIO = 'documenti-condominio';

interface CondominioInfoCache {
  nome: string;
  indirizzo: string | null;
  codiceFiscale: string | null;
  adminNome: string | null;
}

interface AssembleaCache {
  id: string;
  tipo: string;
  data: string;
  titoloRisolto: string | null;
  luogoPulito: string | null;
  secondaConvIso: string | null;
  puntiOdg: Array<{ ordine: number; titolo: string; descrizione: string | null }>;
}

interface CacheAllegatiBatch {
  condomini: Map<string, CondominioInfoCache>;
  assemblee: Map<string, AssembleaCache>;
}

function estraiSecondaConvDaTextBody(textBody: string): string | null {
  const match = /^-\s*2ª\s*Convocazione:\s*(.+)$/m.exec(textBody);
  return match?.[1]?.trim() || null;
}

async function caricaCondominioInfo(
  db: Db,
  condominioId: string,
  cache: CacheAllegatiBatch,
): Promise<CondominioInfoCache> {
  const cached = cache.condomini.get(condominioId);
  if (cached) return cached;

  const { data: condo } = await db
    .from('condomini')
    .select('id, nome, indirizzo, citta, cap, provincia, codice_fiscale, admin_id')
    .eq('id', condominioId)
    .maybeSingle();

  if (!condo) {
    throw new Error('Condominio non trovato per generazione allegato PDF');
  }

  let adminNome: string | null = null;
  if (condo.admin_id) {
    const { data: u } = await db
      .from('utenti')
      .select('nome_cognome')
      .eq('id', condo.admin_id)
      .maybeSingle();
    adminNome = u?.nome_cognome ?? null;
  }

  const partiIndirizzo = [
    condo.indirizzo?.trim() || null,
    [condo.cap?.trim(), condo.citta?.trim(), condo.provincia?.trim() ? `(${condo.provincia.trim()})` : null]
      .filter(Boolean)
      .join(' ') || null,
  ].filter((x): x is string => Boolean(x));

  const info: CondominioInfoCache = {
    nome: condo.nome,
    indirizzo: partiIndirizzo.join(', ') || null,
    codiceFiscale: condo.codice_fiscale ?? null,
    adminNome,
  };
  cache.condomini.set(condominioId, info);
  return info;
}

async function caricaAssembleaInfo(
  db: Db,
  condominioId: string,
  assembleaId: string,
  cache: CacheAllegatiBatch,
): Promise<AssembleaCache> {
  const cacheKey = `${condominioId}:${assembleaId}`;
  const cached = cache.assemblee.get(cacheKey);
  if (cached) return cached;

  let { data: assemblea, error: assembleaErr } = await db
    .from('assemblee_testata')
    .select('id, condominio_id, data, luogo, tipo, titolo')
    .eq('id', assembleaId)
    .eq('condominio_id', condominioId)
    .maybeSingle();

  if (assembleaErr && assembleaErr.message?.toLowerCase().includes('titolo')) {
    const resFallback = await db
      .from('assemblee_testata')
      .select('id, condominio_id, data, luogo, tipo')
      .eq('id', assembleaId)
      .eq('condominio_id', condominioId)
      .maybeSingle();
    assemblea = resFallback.data ? { ...resFallback.data, titolo: null } : null;
  }

  if (!assemblea) {
    throw new Error('Assemblea non trovata per generazione allegato PDF');
  }

  const { data: punti } = await db
    .from('assemblee_punti_odg')
    .select('ordine, titolo_punto, descrizione')
    .eq('assemblea_id', assembleaId)
    .order('ordine', { ascending: true });

  const puliti = pulisciDatiAssemblea({
    titolo: (assemblea as { titolo?: string | null }).titolo ?? null,
    luogo: assemblea.luogo,
  });

  const info: AssembleaCache = {
    id: assemblea.id,
    tipo: assemblea.tipo,
    data: assemblea.data,
    titoloRisolto: puliti.titoloRisolto,
    luogoPulito: puliti.luogoPulito,
    secondaConvIso: puliti.secondaConvIso,
    puntiOdg: (punti ?? []).map((p) => ({
      ordine: p.ordine,
      titolo: p.titolo_punto,
      descrizione: p.descrizione ?? null,
    })),
  };
  cache.assemblee.set(cacheKey, info);
  return info;
}

async function verificaAppartenenzaUtenteAUnita(
  db: Db,
  utenteId: string,
  unitaId: string,
): Promise<boolean> {
  const oggi = new Date().toISOString().slice(0, 10);
  const [anagRes, ruoliRes] = await Promise.all([
    db
      .from('anagrafiche_unita')
      .select('id')
      .eq('utente_id', utenteId)
      .eq('unita_id', unitaId)
      .or(`data_fine.is.null,data_fine.gte.${oggi}`)
      .limit(1),
    db
      .from('utente_entita_ruolo')
      .select('id')
      .eq('utente_id', utenteId)
      .eq('unita_id', unitaId)
      .limit(1),
  ]);
  return Boolean((anagRes.data && anagRes.data.length > 0) || (ruoliRes.data && ruoliRes.data.length > 0));
}

async function preparaAllegatiPdfPerRiga(
  db: Db,
  row: RigaCodaRow,
  cache: CacheAllegatiBatch,
): Promise<GmailAllegatoPdf[]> {
  if (row.tipo_evento === 'COMUNICAZIONE_IMPORTANTE') {
    return [];
  }

  if (!row.riferimento_id) {
    throw new Error(`Riferimento documento mancante per ${row.tipo_evento}`);
  }

  if (row.tipo_evento === 'ESTRATTO_CONTO_CONDOMINO') {
    const { data: doc } = await db
      .from('documenti_metadata')
      .select('id, nome_file, url_storage, tipo_mime, unita_id, cartelle_documenti!inner(condominio_id)')
      .eq('id', row.riferimento_id)
      .maybeSingle();

    const cartellaRel = doc?.cartelle_documenti as { condominio_id?: string } | null;
    if (!doc || cartellaRel?.condominio_id !== row.condominio_id) {
      throw new Error('Documento estratto conto non trovato nel condominio');
    }
    if (!doc.unita_id) {
      throw new Error('Documento estratto conto privo di unità riservata');
    }
    if (row.destinatario_utente_id) {
      const autorizzato = await verificaAppartenenzaUtenteAUnita(
        db,
        row.destinatario_utente_id,
        doc.unita_id,
      );
      if (!autorizzato) {
        throw new Error('Destinatario non autorizzato a ricevere il PDF riservato dell’unità');
      }
    }

    const { data: fileBlob, error: downloadErr } = await db.storage
      .from(BUCKET_DOCUMENTI_CONDOMINIO)
      .download(doc.url_storage);

    if (downloadErr || !fileBlob) {
      throw new Error('Impossibile scaricare il PDF estratto conto dallo storage');
    }

    const bytes = new Uint8Array(await fileBlob.arrayBuffer());
    if (bytes.length > MAX_PDF_ATTACHMENT_BYTES) {
      throw new Error('Allegato PDF estratto conto oltre il limite consentito');
    }
    if (!isPdfBinarioValido(bytes)) {
      throw new Error('Il file scaricato dallo storage non è un PDF binario valido');
    }

    return [
      {
        filename: sanitizzaNomeFileAllegato(doc.nome_file, 'estratto-conto.pdf'),
        content: bytes,
        contentType: 'application/pdf',
      },
    ];
  }

  if (row.tipo_evento === 'BOLLETTINO_EMESSO') {
    const { data: boll } = await db
      .from('bollettini')
      .select(
        'id, condominio_id, anno, numero_progressivo, intestazione_destinatario, totale_centesimi, importo_pagato_centesimi, data_emissione, data_scadenza, iban_accredito, causale_versamento',
      )
      .eq('id', row.riferimento_id)
      .eq('condominio_id', row.condominio_id)
      .maybeSingle();

    if (!boll) {
      throw new Error('Bollettino non trovato per generazione allegato PDF');
    }

    const [condoInfo, righeRes] = await Promise.all([
      caricaCondominioInfo(db, row.condominio_id, cache),
      db
        .from('bollettini_righe')
        .select('descrizione, importo_centesimi, unita_immobiliari(interno, palazzi(nome_identificativo))')
        .eq('bollettino_id', boll.id),
    ]);

    const unitaSet = new Set<string>();
    const righePdf = (righeRes.data ?? []).map((rb) => {
      const u = rb.unita_immobiliari as {
        interno?: string;
        palazzi?: { nome_identificativo?: string } | null;
      } | null;
      let label: string | null = null;
      if (u?.interno) {
        const pal = u.palazzi?.nome_identificativo ? `${u.palazzi.nome_identificativo} - ` : '';
        label = `${pal}Int. ${u.interno}`;
        unitaSet.add(label);
      }
      return {
        descrizione: rb.descrizione || 'Quota condominiale',
        unitaLabel: label,
        importoCentesimi: Number(rb.importo_centesimi ?? 0),
      };
    });

    const bytes = generaPdfBollettinoEmesso({
      condominioNome: condoInfo.nome,
      condominioIndirizzo: condoInfo.indirizzo,
      condominioCodiceFiscale: condoInfo.codiceFiscale,
      numeroProgressivo: Number(boll.numero_progressivo),
      anno: Number(boll.anno),
      dataEmissione: boll.data_emissione ?? null,
      dataScadenza: boll.data_scadenza,
      totaleCentesimi: Number(boll.totale_centesimi ?? 0),
      importoPagatoCentesimi: Number(boll.importo_pagato_centesimi ?? 0),
      destinatarioNome: row.destinatario_nome ?? boll.intestazione_destinatario ?? null,
      unitaLabel: unitaSet.size > 0 ? [...unitaSet].join(', ') : null,
      causale: boll.causale_versamento ?? null,
      ibanAccredito: boll.iban_accredito ?? null,
      amministratoreNome: condoInfo.adminNome,
      righe: righePdf,
    });

    if (!isPdfBinarioValido(bytes)) {
      throw new Error('PDF bollettino generato non valido');
    }

    return [
      {
        filename: nomeFilePdfBollettino(Number(boll.anno), Number(boll.numero_progressivo)),
        content: bytes,
        contentType: 'application/pdf',
      },
    ];
  }

  if (row.tipo_evento === 'CONVOCAZIONE_ASSEMBLEA') {
    const [condoInfo, assemblea] = await Promise.all([
      caricaCondominioInfo(db, row.condominio_id, cache),
      caricaAssembleaInfo(db, row.condominio_id, row.riferimento_id, cache),
    ]);

    const secondaConv =
      assemblea.secondaConvIso ?? estraiSecondaConvDaTextBody(row.text_body);

    const bytes = generaPdfConvocazioneAssemblea({
      condominioNome: condoInfo.nome,
      condominioIndirizzo: condoInfo.indirizzo,
      destinatarioNome: row.destinatario_nome ?? null,
      titolo: assemblea.titoloRisolto,
      tipo: assemblea.tipo,
      dataPrimaConvocazione: assemblea.data,
      dataSecondaConvocazione: secondaConv,
      dataPrincipale: assemblea.data,
      luogo: assemblea.luogoPulito,
      amministratoreNome: condoInfo.adminNome,
      puntiOdg: assemblea.puntiOdg,
    });

    if (!isPdfBinarioValido(bytes)) {
      throw new Error('PDF convocazione assemblea generato non valido');
    }

    return [
      {
        filename: nomeFilePdfConvocazione(assemblea.data, assemblea.tipo),
        content: bytes,
        contentType: 'application/pdf',
      },
    ];
  }

  return [];
}

const RATE_LIMIT_DELAY_MS = 550;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

serve(async (req) => {
  const payload = ((await req.json().catch(() => ({}))) ?? {}) as InviaCodaPayload;

  const db = adminClient();
  const callerService = isServiceCaller(req);
  const scopedCondominioId = isUuid(payload.condominio_id) ? payload.condominio_id : null;

  if (!callerService) {
    if (!scopedCondominioId) {
      throw new HttpError(401, 'Chiamante non autorizzato');
    }
    const { db: userDb } = await requireUser(req);
    const { data: isAdmin } = await userDb.rpc('is_admin_of', { p_cond: scopedCondominioId });
    if (isAdmin !== true) {
      throw new HttpError(403, 'Permesso negato: richiesto ruolo Amministratore');
    }
  }

  // Verifica anticipata delle credenziali Gmail: se mancano, niente batch.
  let gmail: ReturnType<typeof leggiCredenzialiGmail>;
  try {
    gmail = leggiCredenzialiGmail();
  } catch {
    throw new HttpError(500, 'Configurazione email (Gmail) incompleta lato server');
  }

  if (payload.action === 'retry_failed') {
    if (!scopedCondominioId) {
      throw new HttpError(400, 'condominio_id obbligatorio per riprova fallite');
    }
    const { error: resetErr } = await db
      .from('coda_email')
      .update({
        stato: 'PENDING',
        tentativi: 0,
        prossimo_tentativo_at: new Date().toISOString(),
        ultimo_errore: null,
        updated_at: new Date().toISOString(),
      })
      .eq('condominio_id', scopedCondominioId)
      .eq('stato', 'FAILED');

    if (resetErr) {
      console.error('Errore ripristino email fallite:', resetErr.message);
      throw new HttpError(500, 'Errore ripristino email fallite');
    }
  }

  const requestedLimit = typeof payload.limit === 'number' && Number.isFinite(payload.limit) ? payload.limit : 25;
  const limit = Math.min(Math.max(Math.floor(requestedLimit), 1), 25);

  let { data: claimedRows, error: claimErr } = await db.rpc('claim_coda_email_batch', {
    p_limit: limit,
    p_condominio_id: scopedCondominioId,
  });

  // Fallback solo prima dell'applicazione SQL della firma a 2 argomenti su Postgres remoto.
  if (claimErr && /claim_coda_email_batch/i.test(claimErr.message ?? '') && !callerService) {
    throw new HttpError(503, 'Aggiornamento schema coda email richiesto sul database');
  }

  if (claimErr) {
    console.error('Errore prelievo batch coda email:', claimErr.message);
    throw new HttpError(500, 'Errore prelievo batch coda email');
  }

  const rows = ((claimedRows ?? []) as RigaCodaRow[]).filter(
    (r) => !scopedCondominioId || r.condominio_id === scopedCondominioId,
  );
  const cacheAllegati: CacheAllegatiBatch = {
    condomini: new Map(),
    assemblee: new Map(),
  };
  let sent = 0;
  let retried = 0;
  let failed = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    if (i > 0) await sleep(RATE_LIMIT_DELAY_MS);

    try {
      const attachments = await preparaAllegatiPdfPerRiga(db, row, cacheAllegati);

      // Invio tramite SMTP Gmail con eventuali allegati PDF binari reali.
      await inviaViaGmail(
        {
          from: row.from_email,
          to: row.destinatario_email,
          subject: row.oggetto,
          html: row.html_body,
          text: row.text_body,
          replyTo: row.reply_to_email,
          attachments,
        },
        gmail,
      );

      await db
        .from('coda_email')
        .update({
          stato: 'SENT',
          // SMTP non restituisce un id messaggio del provider.
          provider_message_id: null,
          inviata_at: new Date().toISOString(),
          ultimo_errore: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id);
      sent++;
      continue;
    } catch (err) {
      const msg = err instanceof Error ? err.message.slice(0, 500) : 'Errore di rete';
      const nextAttempt = (row.tentativi ?? 0) + 1;
      const exhausted = nextAttempt >= (row.max_tentativi ?? 5);

      await db
        .from('coda_email')
        .update({
          stato: exhausted ? 'FAILED' : 'PENDING',
          tentativi: nextAttempt,
          prossimo_tentativo_at: exhausted
            ? new Date().toISOString()
            : calcolaProssimoTentativoIso(nextAttempt),
          ultimo_errore: msg,
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id);

      if (exhausted) failed++;
      else retried++;
    }
  }

  return json({
    claimed: rows.length,
    sent,
    retried,
    failed,
  });
});
