import React, { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  manualiUtentePerRuolo,
  validaModificaNumeroEmergenza,
  type DatiAssistenza,
  type ManualeUtenteId,
  type ManualeUtenteVoce,
  type ModalitaAperturaManuale,
  type NumeroEmergenza,
} from '@iocondo/data';
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  Input,
  LoadingState,
  Modal,
  ModalActions,
  PageHeader,
  Switch,
  borderWidths,
  colors,
  feedbackSizes,
  radii,
  space,
  textStyle,
  useBreakpoint,
  useToast,
} from '@iocondo/ui';
import { useAppAttivo } from '@/components/layout/AppShell';
import { useAccessoConsentito } from '@/components/layout/GuardiaVista';
import { useProfilo } from '@/context/ProfiloContext';
import { apriUrlManualeFirmato, scaricaUrlManualeFirmato } from '@/lib/manualiUtente';
import { services } from '@/services';

const FAQ_ITEMS = [
  {
    id: 'guasti',
    domanda: '1. Come posso segnalare un guasto urgente?',
    risposta:
      'In caso di guasto urgente alle parti comuni (blocco ascensore, perdite idriche o cancelli bloccati), utilizza direttamente i recapiti di reperibilità telefonica riportati in questa pagina. Per tutte le altre richieste puoi aprire un ticket con foto nella sezione Segnalazioni.',
  },
  {
    id: 'rate',
    domanda: '2. Dove posso trovare le rate e verificare i pagamenti?',
    risposta:
      'Nella sezione Pagamenti trovi il riepilogo di tutte le rate condominiali dell’esercizio, la data di scadenza, le coordinate bancarie per il bonifico e lo stato di saldo aggiornato dall’amministrazione.',
  },
  {
    id: 'assemblee',
    domanda: '3. Come partecipo a un’assemblea di persona o consulto il verbale?',
    risposta:
      'Nella sezione Assemblee trovi l’elenco delle riunioni convocate con data, orario, luogo e ordine del giorno dettagliato. Le assemblee si svolgono di persona. Al termine della riunione potrai consultare e scaricare il verbale ufficiale approvato in formato PDF protetto.',
  },
  {
    id: 'ascensore',
    domanda: '4. Cosa fare in caso di blocco dell’ascensore con persone all’interno?',
    risposta:
      'Contatta subito il numero verde H24 del pronto intervento ascensori indicato in questa schermata. Rassicura le persone in cabina e non tentare mai manovre di sblocco manuale fai-da-te.',
  },
];

export function AssistenzaScreen() {
  const appAttivo = useAppAttivo();
  const consentito = useAccessoConsentito();
  const { profilo, condominio } = useProfilo();

  if (!appAttivo || !consentito || !profilo?.id || !condominio?.id) {
    return null;
  }

  return <AssistenzaContenuto />;
}

function AssistenzaContenuto() {
  const router = useRouter();
  const { condominio, vista, ruoli, profilo } = useProfilo();
  const { breakpoint, isDesktop } = useBreakpoint();
  const toast = useToast();

  const puoModificareNumeri =
    vista === 'ADMIN' && (ruoli.has('ADMIN') || Boolean(profilo?.isSuperAdmin));
  const manualiVisibili = manualiUtentePerRuolo({
    vista,
    ruoli,
    isSuperAdmin: profilo?.isSuperAdmin,
  });

  const [dati, setDati] = useState<DatiAssistenza | null>(null);
  const [caricamento, setCaricamento] = useState(true);
  const [errore, setErrore] = useState(false);
  const [faqAperta, setFaqAperta] = useState(false);
  const [manualiAperti, setManualiAperti] = useState(false);
  const [manualeInAzione, setManualeInAzione] = useState<{
    id: ManualeUtenteId;
    modalita: ModalitaAperturaManuale;
  } | null>(null);

  const [cardInModifica, setCardInModifica] = useState<NumeroEmergenza | null>(null);
  const [titoloModifica, setTitoloModifica] = useState('');
  const [numeroModifica, setNumeroModifica] = useState('');
  const [visibileModifica, setVisibileModifica] = useState(true);
  const [erroreTitolo, setErroreTitolo] = useState<string | undefined>(undefined);
  const [erroreNumero, setErroreNumero] = useState<string | undefined>(undefined);
  const [salvataggioInCorso, setSalvataggioInCorso] = useState(false);

  const caricaDati = useCallback(async () => {
    if (!condominio?.id) {
      setCaricamento(false);
      return;
    }
    setCaricamento(true);
    setErrore(false);
    try {
      const res = await services.assistenza.caricaDatiAssistenza(condominio.id);
      setDati(res);
    } catch {
      setErrore(true);
    } finally {
      setCaricamento(false);
    }
  }, [condominio?.id]);

  useEffect(() => {
    void caricaDati();
  }, [caricaDati]);

  const handleChiama = (numero: string) => {
    const pulito = numero.replace(/[\s().-]+/g, '');
    if (!/^\+?[\d#*]{2,25}$/.test(pulito)) {
      toast.show({ tone: 'error', message: 'Numero telefonico non valido.' });
      return;
    }
    void Linking.openURL(`tel:${pulito}`).catch(() => undefined);
  };

  const handleEmail = (email: string) => {
    const pulito = email.trim();
    if (/[\r\n\0]/.test(pulito) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pulito)) {
      toast.show({ tone: 'error', message: 'Indirizzo email non valido.' });
      return;
    }
    void Linking.openURL(`mailto:${pulito}`).catch(() => undefined);
  };

  const apriModificaNumero = (item: NumeroEmergenza) => {
    setCardInModifica(item);
    setTitoloModifica(item.titolo);
    setNumeroModifica(item.numero);
    setVisibileModifica(item.visibile !== false);
    setErroreTitolo(undefined);
    setErroreNumero(undefined);
  };

  const chiudiModificaNumero = () => {
    if (salvataggioInCorso) return;
    setCardInModifica(null);
    setErroreTitolo(undefined);
    setErroreNumero(undefined);
  };

  const handleSalvaNumero = async () => {
    if (!condominio?.id || !cardInModifica) return;
    const validazione = validaModificaNumeroEmergenza({
      titolo: titoloModifica,
      numero: numeroModifica,
    });
    if (!validazione.valido) {
      setErroreTitolo(validazione.erroreTitolo);
      setErroreNumero(validazione.erroreNumero);
      return;
    }

    setSalvataggioInCorso(true);
    setErroreTitolo(undefined);
    setErroreNumero(undefined);
    try {
      const numeriAggiornati = await services.assistenza.aggiornaNumeroEmergenza(condominio.id, {
        id: cardInModifica.id,
        titolo: titoloModifica,
        numero: numeroModifica,
        visibile: visibileModifica,
      });
      setDati((prev) => (prev ? { ...prev, numeriEmergenza: numeriAggiornati } : prev));
      setCardInModifica(null);
      toast.show({ tone: 'success', message: 'Recapito aggiornato con successo.' });
    } catch (err) {
      toast.show({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Errore durante il salvataggio del recapito.',
      });
    } finally {
      setSalvataggioInCorso(false);
    }
  };

  const handleAzioneManuale = async (
    manuale: ManualeUtenteVoce,
    modalita: ModalitaAperturaManuale,
  ) => {
    if (manualeInAzione !== null) return;
    setManualeInAzione({ id: manuale.id, modalita });
    try {
      const esito = await services.assistenza.creaLinkFirmatoManuale(manuale.id, modalita);
      if (!esito.disponibile) {
        toast.show({ tone: 'error', message: esito.messaggio });
        return;
      }

      if (modalita === 'visualizza') {
        const aperto = await apriUrlManualeFirmato(esito.signedUrl);
        if (!aperto) {
          toast.show({
            tone: 'error',
            message: 'Impossibile aprire il manuale. Verifica le impostazioni del browser e riprova.',
          });
        }
        return;
      }

      const avviato = await scaricaUrlManualeFirmato(esito.signedUrl, esito.nomeFile);
      if (avviato) {
        toast.show({
          tone: 'success',
          message: `Download di "${manuale.titolo}" avviato.`,
        });
      } else {
        toast.show({
          tone: 'error',
          message: 'Impossibile avviare il download del manuale.',
        });
      }
    } catch {
      toast.show({
        tone: 'error',
        message:
          modalita === 'visualizza'
            ? 'Impossibile aprire il manuale. Verifica le impostazioni del browser e riprova.'
            : 'Impossibile avviare il download del manuale.',
      });
    } finally {
      setManualeInAzione(null);
    }
  };

  const breadcrumbs = [
    { label: 'Home', onPress: () => router.push('/') },
    { label: 'Assistenza' },
  ];

  if (!condominio) {
    return (
      <View style={styles.pagina}>
        <Breadcrumbs items={breadcrumbs} />
        <PageHeader
          title="Assistenza e contatti"
          subtitle="Recapiti dell'amministrazione e numeri di pronto intervento."
        />
        <EmptyState
          icon="circle-help"
          title="Nessun condominio selezionato"
          description="Seleziona un condominio per consultare i contatti dell'amministrazione e i numeri utili."
        />
      </View>
    );
  }

  if (caricamento) {
    return (
      <View style={styles.pagina}>
        <Breadcrumbs items={breadcrumbs} />
        <PageHeader
          title="Assistenza e contatti"
          subtitle="Recapiti dell'amministrazione e numeri di pronto intervento."
        />
        <LoadingState message="Caricamento dei contatti e dei numeri utili in corso…" />
      </View>
    );
  }

  if (errore || !dati) {
    return (
      <View style={styles.pagina}>
        <Breadcrumbs items={breadcrumbs} />
        <PageHeader
          title="Assistenza e contatti"
          subtitle="Recapiti dell'amministrazione e numeri di pronto intervento."
        />
        <ErrorState
          title="Non è stato possibile caricare i contatti di assistenza"
          description="Controlla la connessione e riprova tra qualche istante."
          onRetry={caricaDati}
        />
      </View>
    );
  }

  const { amministrazione, numeriEmergenza } = dati;
  const numeriVisibili = puoModificareNumeri
    ? numeriEmergenza
    : numeriEmergenza.filter((item) => item.visibile !== false);

  return (
    <View style={styles.pagina}>
      <Breadcrumbs items={breadcrumbs} />

      <PageHeader
        title="Assistenza e contatti"
        subtitle={`Recapiti dell'amministrazione, numeri utili per urgenze e supporto per ${condominio.nome}.`}
      />

      {/* 1. Amministrazione del condominio a tutta larghezza */}
      <Card title="Amministrazione del condominio">
        <View style={styles.bloccoAmministrazione}>
          <View style={styles.rigaIntestazioneStudio}>
            <View style={[styles.cerchioStudio, { backgroundColor: colors.tile.navy.background }]}>
              <Icon name="building-2" size="card" color={colors.tile.navy.foreground} />
            </View>
            <View style={styles.infoStudio}>
              <Text style={[textStyle('h4', breakpoint), styles.nomeStudio]}>
                {amministrazione.nomeStudio}
              </Text>
              <Text style={[textStyle('secondary', breakpoint), styles.amministratoreReferente]}>
                Amministratore referente: {amministrazione.amministratore}
              </Text>
              <Text style={[textStyle('secondary', breakpoint), styles.indirizzoStudio]}>
                {amministrazione.indirizzoStudio}
              </Text>
            </View>
          </View>

          <View style={styles.dettagliRecapiti}>
            {amministrazione.telefono ? (
              <View style={styles.rigaRecapito}>
                <Icon name="phone" size="action" color={colors.text.secondary} />
                <View style={styles.datiRecapito}>
                  <Text style={[textStyle('secondary', breakpoint), styles.etichettaRecapito]}>
                    Telefono studio
                  </Text>
                  <Text style={[textStyle('body', breakpoint), styles.valoreRecapito]}>
                    {amministrazione.telefono}
                  </Text>
                </View>
                <Button
                  variant="secondary"
                  label="Chiama"
                  icon="phone"
                  onPress={() => handleChiama(amministrazione.telefono!)}
                />
              </View>
            ) : null}

            {amministrazione.email ? (
              <View style={styles.rigaRecapito}>
                <Icon name="mail" size="action" color={colors.text.secondary} />
                <View style={styles.datiRecapito}>
                  <Text style={[textStyle('secondary', breakpoint), styles.etichettaRecapito]}>
                    Email di contatto
                  </Text>
                  <Text style={[textStyle('body', breakpoint), styles.valoreRecapito]}>
                    {amministrazione.email}
                  </Text>
                </View>
                <Button
                  variant="text"
                  label="Scrivi"
                  icon="mail"
                  onPress={() => handleEmail(amministrazione.email!)}
                />
              </View>
            ) : null}

            <View style={styles.rigaOrari}>
              <Icon name="clock" size="action" color={colors.text.secondary} />
              <View style={styles.datiRecapito}>
                <Text style={[textStyle('secondary', breakpoint), styles.etichettaRecapito]}>
                  Orari di reperibilità
                </Text>
                <Text style={[textStyle('body', breakpoint), styles.valoreRecapito]}>
                  {amministrazione.orariReperibilita}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </Card>

      {/* 2. Guida e FAQ a tutta larghezza */}
      <Card title="Guida e FAQ">
        <View style={styles.bloccoGuidaFaq}>
          <View style={styles.rigaIntestazioneStudio}>
            <View style={[styles.cerchioStudio, { backgroundColor: colors.tile.blue.background }]}>
              <Icon name="circle-help" size="card" color={colors.tile.blue.foreground} />
            </View>
            <View style={styles.infoStudio}>
              <Text style={[textStyle('h4', breakpoint), styles.nomeStudio]}>
                Domande frequenti
              </Text>
              <Text style={[textStyle('secondary', breakpoint), styles.descrizioneFaqCard]}>
                Risposte rapide ai dubbi più comuni su gestione del condominio, rate e servizi.
              </Text>
            </View>
          </View>

          <View style={[styles.elencoFaqAnteprima, isDesktop && styles.elencoFaqAnteprimaDesktop]}>
            {FAQ_ITEMS.map((item) => (
              <View
                key={item.id}
                style={[styles.itemFaqAnteprima, isDesktop && styles.itemFaqAnteprimaDesktop]}
              >
                <Text style={[textStyle('label', breakpoint), styles.domandaAnteprima]}>
                  {item.domanda}
                </Text>
                <Text
                  style={[textStyle('secondary', breakpoint), styles.rispostaAnteprima]}
                  numberOfLines={2}
                >
                  {item.risposta}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.bloccoAzioneFaq}>
            <Button
              variant="secondary"
              label="Consulta guida completa"
              icon="circle-help"
              onPress={() => setFaqAperta(true)}
            />
            {manualiVisibili.length > 0 ? (
              <Button
                variant="primary"
                label={manualiVisibili.length > 1 ? 'Manuali utente' : 'Manuale utente'}
                icon="file-text"
                onPress={() => setManualiAperti(true)}
              />
            ) : null}
          </View>
        </View>
      </Card>

      {/* Sezione Inferiore: Pronto intervento e numeri utili a tutta larghezza */}
      <Card title="Pronto intervento e numeri utili">
        <View style={styles.bloccoNumeri}>
          <Text style={[textStyle('secondary', breakpoint), styles.descrizioneNumeri]}>
            In caso di guasto urgente alle parti comuni (blocco ascensore, perdite idriche o cancelli bloccati), utilizza i seguenti recapiti dedicati:
          </Text>

          {numeriVisibili.length === 0 ? (
            <Text style={[textStyle('secondary', breakpoint), styles.descrizioneNumeri]}>
              Nessun recapito di pronto intervento pubblicato dall’amministrazione.
            </Text>
          ) : (
          <View style={[styles.elencoNumeri, isDesktop && styles.elencoNumeriDesktop]}>
            {numeriVisibili.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.cardNumeroEmergenza,
                  isDesktop && styles.cardNumeroEmergenzaDesktop,
                  !item.visibile && styles.cardNumeroNascosta,
                ]}
              >
                <View style={styles.rigaNumeroSuperiore}>
                  <Icon name={item.icona} size="action" color={colors.brand.navy} />
                  <View style={styles.badgesNumero}>
                    {!item.visibile ? (
                      <Badge status="scaduto" label="Nascosta ai residenti" />
                    ) : null}
                    <Badge
                      status={
                        item.categoria === 'emergenza'
                          ? 'scaduto'
                          : item.categoria === 'ascensore'
                            ? 'aperto'
                            : 'in-corso'
                      }
                      label={item.disponibilita}
                    />
                  </View>
                </View>

                <Text style={[textStyle('h4', breakpoint), styles.titoloNumero]}>
                  {item.titolo}
                </Text>

                <Text style={[textStyle('secondary', breakpoint), styles.descrizioneNumero]}>
                  {item.descrizione}
                </Text>

                <View style={styles.rigaNumeroInferiore}>
                  <Text style={[textStyle('h3', breakpoint), styles.cifraNumero]}>
                    {item.numero}
                  </Text>
                  <View style={styles.azioniNumero}>
                    {puoModificareNumeri ? (
                      <Button
                        variant="text"
                        label="Modifica"
                        icon="pencil"
                        onPress={() => apriModificaNumero(item)}
                      />
                    ) : null}
                    <Button
                      variant="secondary"
                      label="Chiama ora"
                      icon="phone"
                      onPress={() => handleChiama(item.numero)}
                    />
                  </View>
                </View>
              </View>
            ))}
          </View>
          )}
        </View>
      </Card>

      {/* Modale FAQ Completa */}
      <Modal
        visible={faqAperta}
        title="Guida rapida e domande frequenti"
        onClose={() => setFaqAperta(false)}
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Chiudi guida"
              onPress={() => setFaqAperta(false)}
            />
          </ModalActions>
        }
      >
        <View style={styles.bloccoFaq}>
          {FAQ_ITEMS.map((item) => (
            <View key={item.id} style={styles.itemFaq}>
              <Text style={[textStyle('h4', breakpoint), styles.domandaFaq]}>
                {item.domanda}
              </Text>
              <Text style={[textStyle('body', breakpoint), styles.rispostaFaq]}>
                {item.risposta}
              </Text>
            </View>
          ))}
        </View>
      </Modal>

      {/* Modale Manuali Utente (PDF visualizzazione e download per ruolo via Supabase Storage) */}
      <Modal
        visible={manualiAperti}
        title={manualiVisibili.length > 1 ? 'Manuali utente' : 'Manuale utente'}
        description={
          manualiVisibili.length > 1
            ? 'Visualizza online o scarica in formato PDF i manuali ufficiali per amministratore, condòmini e portieri.'
            : 'Visualizza online o scarica in formato PDF il manuale ufficiale per condòmini e portieri.'
        }
        onClose={() => {
          if (manualeInAzione === null) setManualiAperti(false);
        }}
        dismissible={manualeInAzione === null}
        maxWidth={680}
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Chiudi"
              onPress={() => setManualiAperti(false)}
              disabled={manualeInAzione !== null}
            />
          </ModalActions>
        }
      >
        <View style={styles.elencoManuali}>
          {manualiVisibili.map((manuale) => {
            const tile =
              manuale.id === 'amministratore' ? colors.tile.navy : colors.tile.blue;
            const inVisualizzazione =
              manualeInAzione?.id === manuale.id && manualeInAzione.modalita === 'visualizza';
            const inScaricamento =
              manualeInAzione?.id === manuale.id && manualeInAzione.modalita === 'scarica';
            return (
              <View key={manuale.id} style={styles.cardManuale}>
                <View style={styles.intestazioneManuale}>
                  <View style={[styles.iconaManuale, { backgroundColor: tile.background }]}>
                    <Icon name="file-text" size="card" color={tile.foreground} />
                  </View>
                  <View style={styles.infoManuale}>
                    <Text style={[textStyle('h4', breakpoint), styles.titoloManuale]}>
                      {manuale.titolo}
                    </Text>
                    <View style={styles.metaManuale}>
                      <Badge
                        status="info"
                        icon={manuale.id === 'amministratore' ? 'user-cog' : 'users'}
                        label={manuale.destinatari}
                      />
                      <Text style={[textStyle('secondary', breakpoint), styles.versioneManuale]}>
                        PDF · {manuale.versione}
                      </Text>
                    </View>
                  </View>
                </View>

                <Text style={[textStyle('body', breakpoint), styles.descrizioneManuale]}>
                  {manuale.sottotitolo}
                </Text>

                <View style={styles.azioniManuale}>
                  <Button
                    variant="secondary"
                    label="Visualizza"
                    loadingLabel="Apertura…"
                    icon="eye"
                    loading={inVisualizzazione}
                    disabled={manualeInAzione !== null && !inVisualizzazione}
                    onPress={() => void handleAzioneManuale(manuale, 'visualizza')}
                    accessibilityHint={`Genera un link temporaneo e apre ${manuale.titolo} in una nuova scheda`}
                  />
                  <Button
                    variant="primary"
                    label="Scarica PDF"
                    loadingLabel="Preparazione…"
                    icon="download"
                    loading={inScaricamento}
                    disabled={manualeInAzione !== null && !inScaricamento}
                    onPress={() => void handleAzioneManuale(manuale, 'scarica')}
                    accessibilityHint={`Genera un link temporaneo e scarica ${manuale.titolo} in formato PDF`}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </Modal>

      {/* Modale Modifica Card Numero Utile (solo Amministratore) */}
      <Modal
        visible={cardInModifica !== null}
        title="Modifica numero utile"
        onClose={chiudiModificaNumero}
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Annulla"
              onPress={chiudiModificaNumero}
              disabled={salvataggioInCorso}
            />
            <Button
              variant="primary"
              label="Salva"
              onPress={() => void handleSalvaNumero()}
              loading={salvataggioInCorso}
            />
          </ModalActions>
        }
      >
        <View style={styles.formModificaNumero}>
          <Input
            label="Titolo della card"
            value={titoloModifica}
            onChangeText={(val) => {
              setTitoloModifica(val);
              if (erroreTitolo) setErroreTitolo(undefined);
            }}
            placeholder="Es. Pronto Intervento Ascensore"
            error={erroreTitolo}
            maxLength={120}
          />
          <Input
            label="Numero di telefono"
            value={numeroModifica}
            onChangeText={(val) => {
              setNumeroModifica(val);
              if (erroreNumero) setErroreNumero(undefined);
            }}
            placeholder="Es. 800 123 456"
            error={erroreNumero}
            maxLength={40}
          />
          <Switch
            checked={visibileModifica}
            onChange={setVisibileModifica}
            label="Visibile ai residenti"
            helperText="Se disattivata, la card resta visibile solo all'amministratore."
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  pagina: {
    alignSelf: 'stretch',
    gap: space[6],
  },
  bloccoAmministrazione: {
    gap: space[4],
  },
  bloccoGuidaFaq: {
    gap: space[4],
  },
  rigaIntestazioneStudio: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  cerchioStudio: {
    width: 48,
    height: 48,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoStudio: {
    flex: 1,
    gap: space[1],
  },
  nomeStudio: {
    color: colors.text.primary,
  },
  amministratoreReferente: {
    color: colors.text.secondary,
  },
  indirizzoStudio: {
    color: colors.text.muted,
  },
  descrizioneFaqCard: {
    color: colors.text.secondary,
  },
  dettagliRecapiti: {
    gap: space[3],
    paddingTop: space[3],
    borderTopWidth: borderWidths.thin,
    borderTopColor: colors.border,
  },
  rigaRecapito: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2],
  },
  rigaOrari: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2],
  },
  datiRecapito: {
    flex: 1,
  },
  etichettaRecapito: {
    color: colors.text.muted,
  },
  valoreRecapito: {
    color: colors.text.primary,
  },
  elencoFaqAnteprima: {
    gap: space[3],
    paddingTop: space[3],
    borderTopWidth: borderWidths.thin,
    borderTopColor: colors.border,
  },
  elencoFaqAnteprimaDesktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[4],
  },
  itemFaqAnteprima: {
    gap: space[1],
  },
  itemFaqAnteprimaDesktop: {
    flexBasis: '48%',
    flexGrow: 1,
  },
  domandaAnteprima: {
    color: colors.text.primary,
  },
  rispostaAnteprima: {
    color: colors.text.secondary,
  },
  bloccoAzioneFaq: {
    paddingTop: space[2],
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: space[3],
  },
  bloccoNumeri: {
    gap: space[4],
  },
  descrizioneNumeri: {
    color: colors.text.secondary,
  },
  elencoNumeri: {
    gap: space[4],
  },
  elencoNumeriDesktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cardNumeroEmergenza: {
    padding: space[4],
    borderRadius: radii.card,
    borderWidth: borderWidths.thin,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: space[3],
  },
  cardNumeroEmergenzaDesktop: {
    flex: 1,
    minWidth: 380,
  },
  cardNumeroNascosta: {
    backgroundColor: colors.background,
    borderStyle: 'dashed',
  },
  rigaNumeroSuperiore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    flexWrap: 'wrap',
  },
  badgesNumero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    flexWrap: 'wrap',
  },
  titoloNumero: {
    color: colors.brand.navy,
    width: '100%',
  },
  descrizioneNumero: {
    color: colors.text.secondary,
  },
  rigaNumeroInferiore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    flexWrap: 'wrap',
    paddingTop: space[2],
    borderTopWidth: borderWidths.thin,
    borderTopColor: colors.border,
  },
  azioniNumero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  cifraNumero: {
    color: colors.text.primary,
  },
  formModificaNumero: {
    gap: space[4],
  },
  bloccoFaq: {
    gap: space[4],
  },
  itemFaq: {
    gap: space[2],
    paddingBottom: space[3],
    borderBottomWidth: borderWidths.thin,
    borderBottomColor: colors.border,
  },
  domandaFaq: {
    color: colors.brand.navy,
  },
  rispostaFaq: {
    color: colors.text.primary,
  },
  elencoManuali: {
    gap: space[4],
    paddingBottom: space[2],
  },
  cardManuale: {
    padding: space[4],
    borderRadius: radii.card,
    borderWidth: borderWidths.thin,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: space[3],
  },
  intestazioneManuale: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
  },
  iconaManuale: {
    width: feedbackSizes.tile,
    height: feedbackSizes.tile,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoManuale: {
    flex: 1,
    gap: space[2],
  },
  titoloManuale: {
    color: colors.brand.navy,
  },
  metaManuale: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
  },
  versioneManuale: {
    color: colors.text.muted,
  },
  descrizioneManuale: {
    color: colors.text.secondary,
  },
  azioniManuale: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: space[3],
    paddingTop: space[3],
    borderTopWidth: borderWidths.thin,
    borderTopColor: colors.border,
  },
});
