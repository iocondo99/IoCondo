import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, usePathname, useRouter, type Href } from 'expo-router';
import {
  CHIAVE_PREFERENZE,
  PREFERENZE_NOTIFICHE_DEFAULT,
  classifyPasswordError,
  isEmailValida,
  normalizzaPreferenzeNotifiche,
  passwordFailureMessage,
  validaNomeCognome,
  validaTelefono,
  validateCurrentPassword,
  validateNewPassword,
  validatePasswordConfirm,
  validatePasswordDifferent,
  weakPasswordReasons,
  type PreferenzeNotifiche,
} from '@iocondo/data';
import { platformStorage } from '@iocondo/supabase-client/storage';
import {
  Avatar,
  Breadcrumbs,
  Button,
  Card,
  ConfirmDialog,
  Icon,
  Input,
  ListRow,
  ListRows,
  PageHeader,
  Switch,
  borderWidths,
  colors,
  dataSizes,
  feedbackSizes,
  radii,
  space,
  textStyle,
  useBreakpoint,
  useToast,
} from '@iocondo/ui';
import { useAppAttivo } from '@/components/layout/AppShell';
import { useAccessoConsentito } from '@/components/layout/GuardiaVista';
import { useAuth } from '@/context/AuthContext';
import { useProfilo } from '@/context/ProfiloContext';
import { services } from '@/services';

type SezioneImpostazioni = 'sicurezza' | 'password' | 'email' | 'elimina' | null;

export function ImpostazioniScreen() {
  const appAttivo = useAppAttivo();
  const consentito = useAccessoConsentito();
  const { profilo } = useProfilo();

  if (!appAttivo || !consentito || !profilo?.id) {
    return null;
  }

  return <ImpostazioniContenuto />;
}

function ImpostazioniContenuto() {
  const router = useRouter();
  const toast = useToast();
  const { user, signOut } = useAuth();
  const { profilo, riprova } = useProfilo();
  const { breakpoint, isDesktop, isMobile } = useBreakpoint();

  // Stato Anagrafica
  const [nome, setNome] = useState(profilo?.nome ?? '');
  const [telefono, setTelefono] = useState(profilo?.telefono ?? '');
  const [erroreNome, setErroreNome] = useState<string | undefined>();
  const [erroreTelefono, setErroreTelefono] = useState<string | undefined>();
  const [salvataggioAnagrafica, setSalvataggioAnagrafica] = useState(false);

  // Sincronizza stato anagrafica se cambia il profilo
  useEffect(() => {
    if (profilo) {
      setNome(profilo.nome ?? '');
      setTelefono(profilo.telefono ?? '');
    }
  }, [profilo]);

  // Stato Password
  const [passwordAttuale, setPasswordAttuale] = useState('');
  const [nuovaPassword, setNuovaPassword] = useState('');
  const [confermaPassword, setConfermaPassword] = useState('');
  const [errorePasswordAttuale, setErrorePasswordAttuale] = useState<string | undefined>();
  const [errorePassword, setErrorePassword] = useState<string | undefined>();
  const [erroreConferma, setErroreConferma] = useState<string | undefined>();
  const [salvataggioPassword, setSalvataggioPassword] = useState(false);
  const passwordAttualeRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const nuovaPasswordRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const confermaPasswordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Stato Cambio email
  const [nuovaEmail, setNuovaEmail] = useState('');
  const [erroreEmail, setErroreEmail] = useState<string | undefined>();
  const [salvataggioEmail, setSalvataggioEmail] = useState(false);
  const [emailInviata, setEmailInviata] = useState<string | null>(null);

  // Stato Preferenze Notifiche
  const [notifiche, setNotifiche] = useState<PreferenzeNotifiche>(PREFERENZE_NOTIFICHE_DEFAULT);
  const [caricatePreferenze, setCaricatePreferenze] = useState(false);

  // Stato Dialog di Disconnessione
  const [dialogDisconnessione, setDialogDisconnessione] = useState(false);

  // Eliminazione account (GDPR): visibile solo a chi puo' eliminarlo (non amministratori).
  const [statoEliminazione, setStatoEliminazione] = useState<string | null>(null);
  const [statoEliminazioneCaricato, setStatoEliminazioneCaricato] = useState(false);
  const [dialogEliminazione, setDialogEliminazione] = useState(false);
  const [testoConfermaEliminazione, setTestoConfermaEliminazione] = useState('');
  const [erroreEliminazione, setErroreEliminazione] = useState<string | null>(null);

  useEffect(() => {
    let attivo = true;
    services.profilo
      .statoEliminazioneAccount()
      .then((stato) => attivo && setStatoEliminazione(stato))
      .catch(() => attivo && setStatoEliminazione(null))
      .finally(() => attivo && setStatoEliminazioneCaricato(true));
    return () => {
      attivo = false;
    };
  }, [profilo?.id]);

  const apriEliminazione = () => {
    setTestoConfermaEliminazione('');
    setErroreEliminazione(null);
    setDialogEliminazione(true);
  };

  const handleEliminaAccount = async () => {
    if (testoConfermaEliminazione.trim().toUpperCase() !== 'ELIMINA') {
      setErroreEliminazione('Scrivi ELIMINA per confermare.');
      throw new Error('conferma mancante');
    }
    setErroreEliminazione(null);
    try {
      await services.profilo.eliminaMioAccount();
    } catch (err) {
      setErroreEliminazione(
        err instanceof Error && err.message
          ? err.message
          : 'Non è stato possibile eliminare l’account. Riprova più tardi.',
      );
      throw err;
    }
    setDialogEliminazione(false);
    toast.show({ tone: 'success', message: 'Il tuo account è stato eliminato.' });
    await signOut();
  };

  // Caricamento preferenze da memoria locale (iocondo.preferenze.v1)
  useEffect(() => {
    let attivo = true;
    platformStorage
      .getItem(CHIAVE_PREFERENZE)
      .then((grezzo) => {
        if (!attivo) return;
        if (grezzo) {
          try {
            const parsed = JSON.parse(grezzo) as { notifiche?: unknown };
            setNotifiche(normalizzaPreferenzeNotifiche(parsed.notifiche));
          } catch {
            setNotifiche(PREFERENZE_NOTIFICHE_DEFAULT);
          }
        }
        setCaricatePreferenze(true);
      })
      .catch(() => {
        if (attivo) setCaricatePreferenze(true);
      });
    return () => {
      attivo = false;
    };
  }, []);

  // Salvataggio preferenze notifiche
  const aggiornaNotifica = useCallback(
    async (chiave: keyof PreferenzeNotifiche, valore: boolean) => {
      const prossime: PreferenzeNotifiche = { ...notifiche, [chiave]: valore };
      setNotifiche(prossime);

      try {
        const grezzo = await platformStorage.getItem(CHIAVE_PREFERENZE);
        const correnti = grezzo ? (JSON.parse(grezzo) as Record<string, unknown>) : {};
        const salvate = { ...correnti, notifiche: prossime };
        await platformStorage.setItem(CHIAVE_PREFERENZE, JSON.stringify(salvate));
        toast.show({
          tone: 'success',
          message: 'Preferenze di notifica aggiornate con successo.',
        });
      } catch {
        toast.show({
          tone: 'error',
          message: 'Impossibile memorizzare le preferenze sul dispositivo.',
        });
      }
    },
    [notifiche, toast],
  );

  // Salvataggio Anagrafica
  const handleSalvaAnagrafica = async () => {
    if (!profilo) return;
    const errN = validaNomeCognome(nome);
    const errT = validaTelefono(telefono);
    setErroreNome(errN);
    setErroreTelefono(errT);

    if (errN || errT) return;

    setSalvataggioAnagrafica(true);
    try {
      await services.profilo.aggiornaAnagrafica(profilo.id, {
        nome_cognome: nome,
        telefono: telefono.trim() ? telefono.trim() : null,
      });
      riprova();
      toast.show({
        tone: 'success',
        message: 'Dati personali aggiornati con successo.',
      });
    } catch {
      toast.show({
        tone: 'error',
        message: 'Non è stato possibile aggiornare i tuoi dati. Riprova tra poco.',
      });
    } finally {
      setSalvataggioAnagrafica(false);
    }
  };

  // Cambio Password con verifica della password attuale
  const handleCambiaPassword = async () => {
    const errAttuale = validateCurrentPassword(passwordAttuale);
    const errP =
      validateNewPassword(nuovaPassword) ?? validatePasswordDifferent(passwordAttuale, nuovaPassword);
    const errC = validatePasswordConfirm(nuovaPassword, confermaPassword);
    setErrorePasswordAttuale(errAttuale);
    setErrorePassword(errP);
    setErroreConferma(errC);

    if (errAttuale) {
      passwordAttualeRef.current?.focus();
      return;
    }
    if (errP) {
      nuovaPasswordRef.current?.focus();
      return;
    }
    if (errC) {
      confermaPasswordRef.current?.focus();
      return;
    }

    const emailUtente = (user?.email ?? profilo?.email ?? '').trim();
    if (!emailUtente) {
      toast.show({
        tone: 'error',
        message: 'Impossibile verificare l’account attuale. Riaccedi e riprova.',
      });
      return;
    }

    setSalvataggioPassword(true);
    try {
      await services.profilo.cambiaPassword(nuovaPassword, {
        email: emailUtente,
        passwordAttuale,
      });
      setPasswordAttuale('');
      setNuovaPassword('');
      setConfermaPassword('');
      setErrorePasswordAttuale(undefined);
      setErrorePassword(undefined);
      setErroreConferma(undefined);
      toast.show({
        tone: 'success',
        message: 'Password aggiornata con successo.',
      });
    } catch (error) {
      const kind = classifyPasswordError(error);
      const msg = passwordFailureMessage(kind, weakPasswordReasons(error));
      if (kind === 'password-attuale-errata') {
        setErrorePasswordAttuale(msg);
        passwordAttualeRef.current?.focus();
      } else {
        setErrorePassword(msg);
        nuovaPasswordRef.current?.focus();
      }
      toast.show({
        tone: 'error',
        message: msg,
      });
    } finally {
      setSalvataggioPassword(false);
    }
  };

  // Cambio email: parte la conferma su vecchio e nuovo indirizzo; l'account cambia solo dopo entrambe.
  const handleCambiaEmail = async () => {
    const pulita = nuovaEmail.trim().toLowerCase();
    if (!isEmailValida(pulita)) {
      setErroreEmail('Inserisci un indirizzo email valido.');
      return;
    }
    if (pulita === (profilo?.email ?? '').toLowerCase()) {
      setErroreEmail('Questo è già il tuo indirizzo email.');
      return;
    }
    setErroreEmail(undefined);
    setSalvataggioEmail(true);
    try {
      const origine = typeof window !== 'undefined' && window.location ? window.location.origin : '';
      await services.auth.requestEmailChange(pulita, `${origine}/conferma-email`);
      setEmailInviata(pulita);
      setNuovaEmail('');
    } catch {
      const msg = 'Non è stato possibile avviare il cambio email. Controlla l’indirizzo e riprova.';
      setErroreEmail(msg);
      toast.show({ tone: 'error', message: msg });
    } finally {
      setSalvataggioEmail(false);
    }
  };

  // Disconnessione
  const handleDisconnetti = async () => {
    const res = await signOut();
    setDialogDisconnessione(false);
    if (res.ok) {
      router.replace('/login');
    } else {
      toast.show({
        tone: 'error',
        message: res.message,
      });
    }
  };

  // Sottosezioni di Impostazioni: ?sezione=sicurezza | password | email | elimina
  const parametri = useLocalSearchParams<{ sezione?: string }>();
  const percorso = usePathname();
  const sezione: SezioneImpostazioni =
    parametri.sezione === 'sicurezza' ||
    parametri.sezione === 'password' ||
    parametri.sezione === 'email' ||
    parametri.sezione === 'elimina'
      ? parametri.sezione
      : null;

  const vaiA = (prossima: SezioneImpostazioni) =>
    router.push((prossima ? `${percorso}?sezione=${prossima}` : percorso) as Href);

  const breadcrumbs = [
    { label: 'Home', onPress: () => router.push('/') },
    sezione ? { label: 'Impostazioni', onPress: () => vaiA(null) } : { label: 'Impostazioni' },
    ...(sezione === 'sicurezza' ? [{ label: 'Accesso e sicurezza' }] : []),
    ...(sezione === 'password'
      ? [{ label: 'Cambia password' }]
      : sezione === 'email'
        ? [{ label: 'Cambia email' }]
        : sezione === 'elimina'
          ? [{ label: 'Elimina account' }]
          : []),
  ];

  const emailUtente = profilo?.email ?? 'Indirizzo email non disponibile';

  return (
    <View style={styles.pagina}>
      {sezione !== null ? <Breadcrumbs items={breadcrumbs} /> : null}

      {sezione === null ? (
        <>
          <PageHeader
            title="Impostazioni"
            subtitle="Gestisci il profilo, le credenziali di accesso e le notifiche."
          />

          <View style={[styles.contenitore, isDesktop && styles.contenitoreDesktop]}>
            {/* Colonna Sinistra: Profilo personale */}
            <View style={styles.colonnaImpostazioni}>
              <Card title="Profilo personale" style={isDesktop ? styles.cardTopDesktop : undefined}>
                <View style={[styles.sezioneDati, isDesktop && styles.sezioneDatiDesktop]}>
                  <View style={styles.rigaIntestazioneProfilo}>
                    <Avatar
                      size="lg"
                      name={profilo?.nome || profilo?.email || 'Utente'}
                      imageUri={profilo?.avatarUrl ?? undefined}
                      accessibilityLabel="Foto profilo o iniziali"
                    />
                    <View style={styles.infoProfilo}>
                      <Text style={[textStyle('h4', breakpoint), styles.testoPrimario]}>
                        {profilo?.nome || 'Nominativo non inserito'}
                      </Text>
                      <Text style={[textStyle('secondary', breakpoint), styles.testoSecondario]}>
                        Le tue informazioni personali
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.formCampi, isDesktop && styles.formCampiProfiloDesktop]}>
                    <Input
                      label="Nome e cognome"
                      placeholder="es. Mario Rossi"
                      value={nome}
                      onChangeText={(val) => {
                        setNome(val);
                        if (erroreNome) setErroreNome(undefined);
                      }}
                      error={erroreNome}
                      autoCapitalize="words"
                      autoComplete="name"
                      disabled={salvataggioAnagrafica}
                    />

                    <Input
                      label="Recapito telefonico"
                      placeholder="+39 06 1234567 o 333 1234567"
                      helperText="Utilizzato per comunicazioni di servizio o urgenze."
                      value={telefono}
                      onChangeText={(val) => {
                        setTelefono(val);
                        if (erroreTelefono) setErroreTelefono(undefined);
                      }}
                      error={erroreTelefono}
                      keyboardType="phone-pad"
                      autoComplete="tel"
                      disabled={salvataggioAnagrafica}
                    />

                    <View style={[styles.bloccoAzioneForm, isDesktop && styles.bloccoAzioneProfiloDesktop]}>
                      <Button
                        variant="primary"
                        label="Salva modifiche"
                        icon="check"
                        onPress={handleSalvaAnagrafica}
                        loading={salvataggioAnagrafica}
                      />
                    </View>
                  </View>
                </View>
              </Card>
            </View>

            {/* Colonna Destra: Accesso e sicurezza */}
            <View style={styles.colonnaImpostazioni}>
              <Card title="Accesso e sicurezza" style={isDesktop ? styles.cardTopDesktop : undefined}>
                <View style={styles.listaSicurezza}>
                  <View style={styles.rigaSicurezza}>
                    <View aria-hidden style={styles.tileSicurezza}>
                      <Icon name="mail" size="action" color={colors.tile.blue.foreground} />
                    </View>
                    <View style={styles.contenutoSicurezza}>
                      <View style={styles.intestazioneVoceSicurezza}>
                        <Text style={[textStyle('h4', breakpoint), styles.testoPrimario]}>
                          Email di accesso
                        </Text>
                        <Text selectable style={[textStyle('secondary', breakpoint), styles.testoSecondario]}>
                          {emailUtente}
                        </Text>
                      </View>
                      <View style={styles.azioneSicurezza}>
                        <Button
                          variant="secondary"
                          label="Cambia email"
                          onPress={() => vaiA('email')}
                        />
                      </View>
                      <Text style={[textStyle('secondary', breakpoint), styles.testoMuted]}>
                        La nuova email dovrà essere verificata.
                      </Text>
                    </View>
                  </View>

                  <View style={styles.divisore} />

                  <View style={styles.rigaSicurezza}>
                    <View aria-hidden style={styles.tileSicurezza}>
                      <Icon name="lock" size="action" color={colors.tile.blue.foreground} />
                    </View>
                    <View style={styles.contenutoSicurezza}>
                      <View style={styles.intestazioneVoceSicurezza}>
                        <Text style={[textStyle('h4', breakpoint), styles.testoPrimario]}>
                          Password
                        </Text>
                        <Text
                          accessibilityLabel="Password impostata"
                          style={[textStyle('body', breakpoint), styles.puntiPassword]}
                        >
                          ••••••••••
                        </Text>
                      </View>
                      <View style={styles.azioneSicurezza}>
                        <Button
                          variant="secondary"
                          label="Cambia password"
                          onPress={() => vaiA('password')}
                        />
                      </View>
                      <Text style={[textStyle('secondary', breakpoint), styles.testoMuted]}>
                        Per modificarla ti chiederemo la password attuale.
                      </Text>
                    </View>
                  </View>

                  {statoEliminazione === 'OK' ? (
                    <>
                      <View style={styles.divisore} />
                      <View style={styles.rigaSicurezza}>
                        <View aria-hidden style={[styles.tileSicurezza, styles.tileErrore]}>
                          <Icon
                            name="trash-2"
                            size="action"
                            color={colors.semantic.error.foreground}
                          />
                        </View>
                        <View style={styles.contenutoSicurezza}>
                          <View style={styles.intestazioneVoceSicurezza}>
                            <Text style={[textStyle('h4', breakpoint), styles.testoPrimario]}>
                              Elimina account
                            </Text>
                            <Text style={[textStyle('secondary', breakpoint), styles.testoSecondario]}>
                              Cancella il tuo accesso e i tuoi dati personali.
                            </Text>
                          </View>
                          <View style={styles.azioneSicurezza}>
                            <Button
                              variant="secondary"
                              label="Elimina account"
                              onPress={() => vaiA('elimina')}
                            />
                          </View>
                        </View>
                      </View>
                    </>
                  ) : null}
                </View>
              </Card>
            </View>
          </View>

          {/* Preferenze notifiche a tutta larghezza */}
          <Card title="Preferenze notifiche">
            <View style={styles.sezionePreferenze}>
              {caricatePreferenze ? (
                <View style={styles.listaPreferenze}>
                  <View style={styles.rigaPreferenza}>
                    <View style={styles.testoPreferenza}>
                      <Text style={[textStyle('h4', breakpoint), styles.testoPrimario]}>
                        Notifiche email
                      </Text>
                      <Text style={[textStyle('secondary', breakpoint), styles.testoSecondario]}>
                        Ricevi convocazioni e comunicazioni ufficiali.
                      </Text>
                    </View>
                    <View style={styles.controlloPreferenza}>
                      <Switch
                        checked={notifiche.email}
                        onChange={(val) => aggiornaNotifica('email', val)}
                        accessibilityLabel="Notifiche email"
                        accessibilityHint="Ricevi convocazioni e comunicazioni ufficiali."
                      />
                    </View>
                  </View>

                  <View style={[styles.rigaPreferenza, styles.rigaPreferenzaSeparata]}>
                    <View style={styles.testoPreferenza}>
                      <Text style={[textStyle('h4', breakpoint), styles.testoPrimario]}>
                        Avvisi bacheca e messaggi
                      </Text>
                      <Text style={[textStyle('secondary', breakpoint), styles.testoSecondario]}>
                        Ricevi un avviso per nuovi post e messaggi.
                      </Text>
                    </View>
                    <View style={styles.controlloPreferenza}>
                      <Switch
                        checked={notifiche.bacheca}
                        onChange={(val) => aggiornaNotifica('bacheca', val)}
                        accessibilityLabel="Avvisi bacheca e messaggi"
                        accessibilityHint="Ricevi un avviso per nuovi post e messaggi."
                      />
                    </View>
                  </View>

                  <View style={[styles.rigaPreferenza, styles.rigaPreferenzaSeparata]}>
                    <View style={styles.testoPreferenza}>
                      <Text style={[textStyle('h4', breakpoint), styles.testoPrimario]}>
                        Promemoria scadenze rate
                      </Text>
                      <Text style={[textStyle('secondary', breakpoint), styles.testoSecondario]}>
                        Ricevi un promemoria prima delle scadenze.
                      </Text>
                    </View>
                    <View style={styles.controlloPreferenza}>
                      <Switch
                        checked={notifiche.scadenzeRate}
                        onChange={(val) => aggiornaNotifica('scadenzeRate', val)}
                        accessibilityLabel="Promemoria scadenze rate"
                        accessibilityHint="Ricevi un promemoria prima delle scadenze."
                      />
                    </View>
                  </View>
                </View>
              ) : null}

              <View style={styles.notaSalvataggioPreferenze}>
                <Icon name="check" size="action" color={colors.action.default} />
                <Text style={[textStyle('secondary', breakpoint), styles.testoNotaPreferenze]}>
                  Le preferenze vengono salvate automaticamente su questo dispositivo.
                </Text>
              </View>
            </View>
          </Card>

          {/* Sessione a tutta larghezza */}
          <Card>
            <View style={[styles.rigaSessione, !isMobile && styles.rigaSessioneOrizzontale]}>
              <View style={styles.infoSessione}>
                <Text
                  accessibilityRole="header"
                  aria-level={2}
                  style={[textStyle('h3', breakpoint), styles.titoloSessione]}
                >
                  Sessione
                </Text>
                <Text style={[textStyle('secondary', breakpoint), styles.testoSecondario]}>
                  Disconnettiti da questo dispositivo.
                </Text>
              </View>

              <View style={styles.bloccoAzioneSessione}>
                <Button
                  variant="destructive"
                  label="Esci dall'account"
                  icon="log-out"
                  fullWidth={isMobile}
                  onPress={() => setDialogDisconnessione(true)}
                />
              </View>
            </View>
          </Card>
        </>
      ) : null}

      {sezione === 'sicurezza' ? (
        <>
          <PageHeader
            title="Accesso e sicurezza"
            subtitle="Scegli cosa vuoi gestire."
            onBack={() => vaiA(null)}
          />
          <View style={styles.sottoPagina}>
            <Card>
              <ListRows label="Opzioni di accesso e sicurezza">
                <ListRow
                  icon="lock"
                  tile="blue"
                  title="Cambia password"
                  description="Cambia la password con cui accedi all’app."
                  onPress={() => vaiA('password')}
                />
                <ListRow
                  icon="mail"
                  tile="blue"
                  title="Cambia email"
                  description="Cambia l’indirizzo email con cui accedi all’app."
                  onPress={() => vaiA('email')}
                />
                {statoEliminazione === 'OK' ? (
                  <ListRow
                    icon="trash-2"
                    tile="error"
                    title="Elimina account"
                    description="Cancella il tuo accesso e i tuoi dati personali."
                    onPress={() => vaiA('elimina')}
                  />
                ) : null}
              </ListRows>
            </Card>
          </View>
        </>
      ) : null}

      {sezione === 'password' ? (
        <>
          <PageHeader
            title="Cambia password"
            subtitle="Inserisci la password attuale e scegli una nuova password per accedere alla piattaforma."
            onBack={() => vaiA(null)}
          />
          <View style={styles.sottoPagina}>
            <Card title="Nuova password">
              <View style={styles.sezioneDati}>
                <Text style={[textStyle('body', breakpoint), styles.descrizioneSezione]}>
                  Per modificare la password inserisci quella attuale e scegli una nuova password robusta di almeno 8 caratteri.
                </Text>

                <View style={styles.formCampi}>
                  <Input
                    label="Password attuale"
                    placeholder="Inserisci la password attuale"
                    variant="password"
                    value={passwordAttuale}
                    onChangeText={(val) => {
                      setPasswordAttuale(val);
                      if (errorePasswordAttuale) setErrorePasswordAttuale(undefined);
                    }}
                    error={errorePasswordAttuale}
                    inputRef={passwordAttualeRef}
                    autoComplete="current-password"
                    returnKeyType="next"
                    onSubmitEditing={() => nuovaPasswordRef.current?.focus()}
                    disabled={salvataggioPassword}
                  />

                  <Input
                    label="Nuova password"
                    placeholder="Almeno 8 caratteri"
                    variant="password"
                    value={nuovaPassword}
                    onChangeText={(val) => {
                      setNuovaPassword(val);
                      if (errorePassword) setErrorePassword(undefined);
                    }}
                    error={errorePassword}
                    inputRef={nuovaPasswordRef}
                    autoComplete="new-password"
                    returnKeyType="next"
                    onSubmitEditing={() => confermaPasswordRef.current?.focus()}
                    disabled={salvataggioPassword}
                  />

                  <Input
                    label="Conferma nuova password"
                    placeholder="Ripeti la nuova password scelta"
                    variant="password"
                    value={confermaPassword}
                    onChangeText={(val) => {
                      setConfermaPassword(val);
                      if (erroreConferma) setErroreConferma(undefined);
                    }}
                    error={erroreConferma}
                    inputRef={confermaPasswordRef}
                    autoComplete="new-password"
                    returnKeyType="go"
                    onSubmitEditing={() => void handleCambiaPassword()}
                    disabled={salvataggioPassword}
                  />

                  <View style={styles.bloccoAzioneForm}>
                    <Button
                      variant="primary"
                      label="Aggiorna password"
                      icon="lock"
                      onPress={handleCambiaPassword}
                      loading={salvataggioPassword}
                      disabled={!passwordAttuale || !nuovaPassword || !confermaPassword}
                    />
                  </View>
                </View>
              </View>
            </Card>
          </View>
        </>
      ) : null}

      {sezione === 'email' ? (
        <>
          <PageHeader
            title="Cambia email"
            subtitle="Scegli il nuovo indirizzo con cui accedere alla piattaforma."
            onBack={() => vaiA(null)}
          />
          <View style={styles.sottoPagina}>
            <Card title="Nuovo indirizzo email">
              <View style={styles.sezioneDati}>
                <Text style={[textStyle('body', breakpoint), styles.descrizioneSezione]}>
                  Email attuale: {profilo?.email ?? 'non disponibile'}. Ti mandiamo un’email di conferma sia
                  all’indirizzo attuale sia a quello nuovo: il cambio vale dopo che hai aperto entrambi i link. Fino a
                  quel momento accedi con l’indirizzo attuale.
                </Text>
                {emailInviata ? (
                  <Text style={[textStyle('body', breakpoint), styles.testoPrimario]}>
                    Richiesta inviata. Controlla le email di {emailInviata} e dell’indirizzo attuale e conferma
                    entrambe.
                  </Text>
                ) : null}
                <View style={styles.formCampi}>
                  <Input
                    label="Nuova email"
                    placeholder="nome.cognome@esempio.it"
                    value={nuovaEmail}
                    onChangeText={(val) => {
                      setNuovaEmail(val);
                      if (erroreEmail) setErroreEmail(undefined);
                    }}
                    error={erroreEmail}
                    keyboardType="email-address"
                    autoComplete="email"
                    autoCapitalize="none"
                    disabled={salvataggioEmail}
                  />
                  <View style={styles.bloccoAzioneForm}>
                    <Button
                      variant="primary"
                      label="Cambia email"
                      icon="mail"
                      onPress={handleCambiaEmail}
                      loading={salvataggioEmail}
                      disabled={!nuovaEmail.trim()}
                    />
                  </View>
                </View>
              </View>
            </Card>
          </View>
        </>
      ) : null}

      {sezione === 'elimina' ? (
        <>
          <PageHeader
            title="Elimina account"
            subtitle="Cancella in modo definitivo il tuo accesso all’app."
            onBack={() => vaiA(null)}
          />
          <View style={styles.sottoPagina}>
            {statoEliminazione === 'OK' ? (
              <Card title="Elimina il mio account">
                <View style={[styles.rigaSessione, isDesktop && styles.rigaSessioneOrizzontale]}>
                  <View style={styles.infoSessione}>
                    <Text style={[textStyle('body', breakpoint), styles.descrizioneSezione]}>
                      Cancella il tuo accesso e i tuoi dati personali dall’app. I dati del condominio (contabilità, rate,
                      segnalazioni, assemblee e storico della tua unità) restano all’amministratore, come previsto dalla legge.
                      L’operazione non si può annullare.
                    </Text>
                  </View>
                  <View style={styles.bloccoAzioneSessione}>
                    <Button variant="destructive" label="Elimina account" icon="trash-2" onPress={apriEliminazione} />
                  </View>
                </View>
              </Card>
            ) : statoEliminazioneCaricato ? (
              <Card>
                <Text style={[textStyle('body', breakpoint), styles.descrizioneSezione]}>
                  L’eliminazione dell’account non è disponibile per il tuo profilo. Per assistenza contatta l’amministratore.
                </Text>
              </Card>
            ) : null}
          </View>
        </>
      ) : null}

      {/* Modale di conferma Disconnessione */}
      <ConfirmDialog
        visible={dialogDisconnessione}
        title="Disconnettersi dall'applicazione?"
        description="Dovrai inserire nuovamente indirizzo email e password per accedere ai servizi del condominio."
        confirmLabel="Esci"
        confirmLoadingLabel="Uscita in corso…"
        cancelLabel="Annulla"
        destructive
        onConfirm={handleDisconnetti}
        onCancel={() => setDialogDisconnessione(false)}
      />

      {/* Conferma eliminazione account */}
      <ConfirmDialog
        visible={dialogEliminazione}
        title="Eliminare definitivamente il tuo account?"
        description="Verranno cancellati il tuo accesso, il profilo, le notifiche e le preferenze. I dati del condominio collegati a te restano all’amministratore, senza collegamento al tuo account. Non potrai più accedere con questa email."
        confirmLabel="Elimina account"
        confirmLoadingLabel="Eliminazione in corso…"
        cancelLabel="Annulla"
        destructive
        onConfirm={handleEliminaAccount}
        onCancel={() => setDialogEliminazione(false)}
      >
        <Input
          label="Per confermare scrivi ELIMINA"
          value={testoConfermaEliminazione}
          onChangeText={(t) => {
            setTestoConfermaEliminazione(t);
            if (erroreEliminazione) setErroreEliminazione(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          error={erroreEliminazione ?? undefined}
        />
      </ConfirmDialog>
    </View>
  );
}

const styles = StyleSheet.create({
  sottoPagina: {
    width: '100%',
    maxWidth: feedbackSizes.modalMaxWidth,
    gap: space[6],
  },
  pagina: {
    alignSelf: 'stretch',
    gap: space[6],
  },
  contenitore: {
    gap: space[6],
    width: '100%',
  },
  contenitoreDesktop: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  colonnaImpostazioni: {
    flex: 1,
    minWidth: 0,
    gap: space[6],
  },
  cardTopDesktop: {
    flex: 1,
  },
  sezioneDati: {
    gap: space[4],
  },
  sezioneDatiDesktop: {
    flex: 1,
  },
  descrizioneSezione: {
    color: colors.text.secondary,
  },
  rigaIntestazioneProfilo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  infoProfilo: {
    flex: 1,
    minWidth: 0,
    gap: space[1],
  },
  testoPrimario: {
    color: colors.text.primary,
  },
  testoSecondario: {
    color: colors.text.secondary,
  },
  testoMuted: {
    color: colors.text.muted,
  },
  formCampi: {
    gap: space[4],
  },
  formCampiProfiloDesktop: {
    flex: 1,
  },
  bloccoAzioneForm: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginTop: space[2],
  },
  bloccoAzioneProfiloDesktop: {
    marginTop: 'auto',
    paddingTop: space[2],
  },
  listaSicurezza: {
    gap: space[4],
  },
  rigaSicurezza: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
  },
  tileSicurezza: {
    width: dataSizes.listTile,
    height: dataSizes.listTile,
    borderRadius: radii.control,
    backgroundColor: colors.tile.blue.background,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tileErrore: {
    backgroundColor: colors.semantic.error.background,
  },
  contenutoSicurezza: {
    flex: 1,
    minWidth: 0,
    gap: space[2],
  },
  intestazioneVoceSicurezza: {
    gap: space[1],
  },
  azioneSicurezza: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: space[1],
  },
  puntiPassword: {
    color: colors.text.primary,
    letterSpacing: space[1],
  },
  divisore: {
    height: borderWidths.thin,
    backgroundColor: colors.border,
  },
  sezionePreferenze: {
    gap: 0,
  },
  listaPreferenze: {
    alignSelf: 'stretch',
  },
  rigaPreferenza: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[4],
    paddingVertical: space[3],
  },
  rigaPreferenzaSeparata: {
    borderTopWidth: borderWidths.thin,
    borderTopColor: colors.border,
  },
  testoPreferenza: {
    flex: 1,
    minWidth: 0,
    gap: space[1],
  },
  controlloPreferenza: {
    flexShrink: 0,
  },
  notaSalvataggioPreferenze: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingTop: space[4],
    marginTop: space[1],
    borderTopWidth: borderWidths.thin,
    borderTopColor: colors.border,
  },
  testoNotaPreferenze: {
    color: colors.text.muted,
    flex: 1,
  },
  rigaSessione: {
    flexDirection: 'column',
    gap: space[4],
  },
  rigaSessioneOrizzontale: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[6],
  },
  infoSessione: {
    flex: 1,
    minWidth: 0,
    gap: space[1],
  },
  titoloSessione: {
    color: colors.brand.navy,
  },
  bloccoAzioneSessione: {
    flexShrink: 0,
  },
});
