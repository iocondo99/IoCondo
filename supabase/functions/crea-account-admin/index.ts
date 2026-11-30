// POST /functions/v1/crea-account-admin
// Solo il super amministratore. Crea l'account dell'amministratore di un nuovo condominio (in attesa
// di conferma) spedendo l'email di invito, e restituisce il suo id: il condominio viene intestato
// subito a lui, senza passare dal super amministratore.
//
// Se l'indirizzo ha gia' un account (anche non confermato) restituisce quello, senza duplicarlo.
// La service_role e' quella iniettata da Supabase nella funzione: mai nel codice.
import { HttpError, json, serve } from '../_shared/http.ts';
import { adminClient, requireUser } from '../_shared/auth.ts';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function appUrl(): string {
  const raw = Deno.env.get('APP_URL') ?? '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('protocollo');
    return url.origin;
  } catch {
    console.error('APP_URL mancante o non valido');
    throw new HttpError(500, 'Servizio non configurato (APP_URL). Riprova più tardi.');
  }
}

serve(async (req) => {
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL.test(email)) throw new HttpError(400, 'L’indirizzo email non è valido.');
  const nome = typeof b.nome_cognome === 'string' ? b.nome_cognome.trim().slice(0, 120) : '';
  if (nome.length < 2) throw new HttpError(400, 'Inserisci nome e cognome dell’amministratore.');
  const telefono = typeof b.telefono === 'string' && b.telefono.trim() ? b.telefono.trim().slice(0, 30) : null;

  const { user, db } = await requireUser(req);
  const admin = adminClient();

  // Solo il super amministratore (controllo sul database, non sui dati dell'app).
  const { data: chiamante } = await admin.from('utenti').select('is_superadmin').eq('id', user.id).maybeSingle();
  if (!chiamante?.is_superadmin) throw new HttpError(403, 'Solo il super amministratore può creare amministratori.');
  void db;

  // Account gia' presente (es. invito precedente non ancora accettato): si riusa.
  const { data: esistente } = await admin.from('utenti').select('id').eq('email', email).maybeSingle();
  if (esistente?.id) return json({ ok: true, utente_id: esistente.id });

  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${appUrl()}/imposta-password`,
    // handle_new_user legge questi metadati e crea la riga in public.utenti.
    data: { nome_cognome: nome, ...(telefono ? { telefono } : {}) },
  });
  if (error || !data?.user?.id) {
    const code = (error as { code?: string } | null)?.code ?? '';
    const status = (error as { status?: number } | null)?.status;
    console.error('crea-account-admin: invito non riuscito', code || status || 'sconosciuto');
    if (code === 'over_email_send_rate_limit' || status === 429) {
      throw new HttpError(429, 'Troppe email inviate in poco tempo. Riprova tra qualche minuto.');
    }
    throw new HttpError(502, 'Non è stato possibile spedire l’email di invito all’amministratore.');
  }

  // La riga in public.utenti la crea il trigger; se mancasse, la si crea qui.
  await admin
    .from('utenti')
    .upsert({ id: data.user.id, email, nome_cognome: nome, telefono }, { onConflict: 'id', ignoreDuplicates: true });

  await admin
    .rpc('registra_evento_sicurezza', {
      p_evento: 'INVITO_INVIATO',
      p_utente: user.id,
      p_email: email,
      p_dettagli: { ruolo: 'ADMIN' },
    })
    .then(() => undefined, () => undefined);

  return json({ ok: true, utente_id: data.user.id });
});
