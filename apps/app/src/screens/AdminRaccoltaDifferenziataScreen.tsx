import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  type PressableStateCallbackType,
  StyleSheet,
  Text,
  type TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import type { IRaccoltaDifferenziata } from '@iocondo/shared-types';
import {
  GIORNI_SETTIMANA,
  SUGGERIMENTI_TIPI_RIFIUTO,
  badgeGiornoRelativo,
  contestoGiorniRaccolta,
  metadatiTipoRifiuto,
  nomeBreveGiornoSettimana,
  nomeGiornoSettimana,
  normalizzaGiorniSettimana,
  ordinaTurniRaccolta,
  statisticheRaccolta,
  validaTurnoRaccolta,
  validaTurniRaccoltaMultipli,
  type ErroriFormRaccolta,
  type GiornoSettimana,
} from '@iocondo/data';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
  Input,
  Modal,
  ModalActions,
  NonAutorizzato,
  PageHeader,
  Select,
  Textarea,
  borderWidths,
  colors,
  focusRing,
  radii,
  space,
  tabularNumbers,
  textStyle,
  touchTarget,
  useBreakpoint,
  useToast,
  type SelectOption,
} from '@iocondo/ui';
import { useAccessoConsentito } from '@/components/layout/GuardiaVista';
import { useProfilo } from '@/context/ProfiloContext';
import { Bidone, SettimanaRaccolta, coloreBidone } from '@/components/raccolta/SettimanaRaccolta';
import { services } from '@/services';

const TIPI_RIFIUTO_RAPIDI: readonly string[] = [
  ...SUGGERIMENTI_TIPI_RIFIUTO,
  'Sfalci e potature',
];

const OPZIONI_SELECT_GIORNI: readonly SelectOption[] = GIORNI_SETTIMANA.map((g) => ({
  value: String(g.numero),
  label: g.nome,
}));

/**
 * Schermata Amministratore per la gestione CRUD della Raccolta Differenziata
 * (`/admin/raccolta-differenziata`), protetta da guardia ADMIN.
 */
export function AdminRaccoltaDifferenziataScreen() {
  const consentito = useAccessoConsentito();
  const { profilo, condominio, ruoli } = useProfilo();

  if (!consentito || !profilo || !condominio) return null;

  if (!ruoli.has('ADMIN')) {
    return (
      <View style={styles.pagina}>
        <PageHeader
          title="Raccolta differenziata"
          subtitle="Gestisci i turni settimanali di esposizione dei rifiuti."
        />
        <NonAutorizzato />
      </View>
    );
  }

  return <AdminRaccoltaDifferenziataContenuto />;
}

function AdminRaccoltaDifferenziataContenuto() {
  const router = useRouter();
  const { condominio } = useProfilo();
  const { breakpoint, isMobile } = useBreakpoint();
  const toast = useToast();

  const condominioId = condominio?.id ?? '';
  const condominioNome = condominio?.nome ?? '';

  const [turni, setTurni] = useState<IRaccoltaDifferenziata[]>([]);
  const [caricamento, setCaricamento] = useState(true);
  const [errore, setErrore] = useState(false);

  // Modale creazione / modifica
  const [modaleAperta, setModaleAperta] = useState(false);
  const [turnoInModifica, setTurnoInModifica] = useState<IRaccoltaDifferenziata | null>(null);
  const [tipoInput, setTipoInput] = useState('');
  const [giornoInput, setGiornoInput] = useState<string | null>(null);
  const [giorniSelezionati, setGiorniSelezionati] = useState<GiornoSettimana[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [erroriForm, setErroriForm] = useState<ErroriFormRaccolta>({});
  const [erroreSalvataggio, setErroreSalvataggio] = useState<string | null>(null);
  const [salvataggioInCorso, setSalvataggioInCorso] = useState(false);
  const tipoInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Eliminazione con ConfirmDialog
  const [turnoDaEliminare, setTurnoDaEliminare] = useState<IRaccoltaDifferenziata | null>(null);

  // Modale Dettaglio Turno
  const [turnoDettaglio, setTurnoDettaglio] = useState<IRaccoltaDifferenziata | null>(null);
  const [modaleDettaglioAperta, setModaleDettaglioAperta] = useState(false);

  const caricaTurni = useCallback(async () => {
    setCaricamento(true);
    setErrore(false);
    try {
      const lista = await services.raccoltaDifferenziata.elenco(condominioId);
      setTurni(lista);
    } catch (err) {
      console.error('Errore caricamento raccolta differenziata:', err);
      setErrore(true);
    } finally {
      setCaricamento(false);
    }
  }, [condominioId]);

  useEffect(() => {
    void caricaTurni();
  }, [caricaTurni]);

  const adesso = useMemo(() => new Date(), []);
  const contesto = useMemo(() => contestoGiorniRaccolta(adesso), [adesso]);
  const stats = useMemo(() => statisticheRaccolta(turni, adesso), [turni, adesso]);

  const apriNuovoTurno = useCallback((giornoPreselezionato?: GiornoSettimana) => {
    setTurnoInModifica(null);
    setTipoInput('');
    setGiornoInput(giornoPreselezionato ? String(giornoPreselezionato) : '1');
    setGiorniSelezionati(giornoPreselezionato ? [giornoPreselezionato] : []);
    setNoteInput('');
    setErroriForm({});
    setErroreSalvataggio(null);
    setModaleAperta(true);
  }, []);

  const apriModificaTurno = useCallback((turno: IRaccoltaDifferenziata) => {
    setTurnoInModifica(turno);
    setTipoInput(turno.tipo_rifiuto);
    setGiornoInput(String(turno.giorno_settimana));
    setGiorniSelezionati([turno.giorno_settimana as GiornoSettimana]);
    setNoteInput(turno.note ?? '');
    setErroriForm({});
    setErroreSalvataggio(null);
    setModaleAperta(true);
  }, []);

  const toggleGiornoSelezionato = useCallback((giorno: GiornoSettimana) => {
    setGiorniSelezionati((prev) =>
      normalizzaGiorniSettimana(
        prev.includes(giorno) ? prev.filter((g) => g !== giorno) : [...prev, giorno],
      ),
    );
    setErroriForm((prev) =>
      prev.giorno_settimana ? { ...prev, giorno_settimana: undefined } : prev,
    );
  }, []);

  const apriDettaglioTurno = useCallback((turno: IRaccoltaDifferenziata) => {
    setTurnoDettaglio(turno);
    setModaleDettaglioAperta(true);
  }, []);

  const chiudiDettaglio = useCallback(() => {
    setModaleDettaglioAperta(false);
  }, []);

  const apriModificaDaDettaglio = useCallback(() => {
    if (!turnoDettaglio) return;
    const t = turnoDettaglio;
    setModaleDettaglioAperta(false);
    apriModificaTurno(t);
  }, [apriModificaTurno, turnoDettaglio]);

  const chiediEliminazioneDaDettaglio = useCallback(() => {
    if (!turnoDettaglio) return;
    const t = turnoDettaglio;
    setModaleDettaglioAperta(false);
    setTurnoDaEliminare(t);
  }, [turnoDettaglio]);

  const chiudiModale = useCallback(() => {
    if (salvataggioInCorso) return;
    setModaleAperta(false);
  }, [salvataggioInCorso]);

  const salvaTurno = useCallback(async () => {
    if (turnoInModifica) {
      const giornoNumero = giornoInput ? Number(giornoInput) : null;
      const validazione = validaTurnoRaccolta({
        tipo_rifiuto: tipoInput,
        giorno_settimana: giornoNumero,
        note: noteInput,
      });

      if (!validazione.ok) {
        setErroriForm(validazione.errori);
        return;
      }

      setErroriForm({});
      setErroreSalvataggio(null);
      setSalvataggioInCorso(true);

      try {
        const aggiornato = await services.raccoltaDifferenziata.aggiorna(
          turnoInModifica.id,
          condominioId,
          validazione.dati,
        );
        setTurni((prev) =>
          ordinaTurniRaccolta(prev.map((t) => (t.id === aggiornato.id ? aggiornato : t))),
        );
        setTurnoDettaglio((prev) => (prev?.id === aggiornato.id ? aggiornato : prev));
        setModaleAperta(false);
        toast.show({
          tone: 'success',
          title: 'Turno aggiornato',
          message: `${aggiornato.tipo_rifiuto} (${nomeGiornoSettimana(aggiornato.giorno_settimana)}) salvato.`,
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Non è stato possibile salvare il turno di raccolta.';
        setErroreSalvataggio(msg);
      } finally {
        setSalvataggioInCorso(false);
      }
      return;
    }

    const validazione = validaTurniRaccoltaMultipli({
      tipo_rifiuto: tipoInput,
      giorni_settimana: giorniSelezionati,
      note: noteInput,
    });

    if (!validazione.ok) {
      setErroriForm(validazione.errori);
      return;
    }

    setErroriForm({});
    setErroreSalvataggio(null);
    setSalvataggioInCorso(true);

    try {
      const creati = await services.raccoltaDifferenziata.creaMultipli(
        condominioId,
        validazione.dati,
      );
      setTurni((prev) => ordinaTurniRaccolta([...prev, ...creati]));
      setModaleAperta(false);

      const primo = creati[0];
      if (creati.length === 1 && primo) {
        toast.show({
          tone: 'success',
          title: 'Turno inserito',
          message: `${primo.tipo_rifiuto} (${nomeGiornoSettimana(primo.giorno_settimana)}) aggiunto al calendario.`,
        });
      } else {
        const etichetteGiorni = creati
          .map((c) => nomeBreveGiornoSettimana(c.giorno_settimana))
          .join(', ');
        toast.show({
          tone: 'success',
          title: 'Turni inseriti',
          message: `${validazione.dati.tipo_rifiuto} (${etichetteGiorni}) aggiunto al calendario per ${creati.length} giorni.`,
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Non è stato possibile salvare il turno di raccolta.';
      setErroreSalvataggio(msg);
    } finally {
      setSalvataggioInCorso(false);
    }
  }, [condominioId, giorniSelezionati, giornoInput, noteInput, tipoInput, toast, turnoInModifica]);

  const confermaEliminazione = useCallback(async () => {
    if (!turnoDaEliminare) return;
    const target = turnoDaEliminare;
    await services.raccoltaDifferenziata.elimina(target.id, condominioId);
    setTurni((prev) => prev.filter((t) => t.id !== target.id));
    if (turnoDettaglio?.id === target.id) {
      setTurnoDettaglio(null);
    }
    setTurnoDaEliminare(null);
    toast.show({
      tone: 'success',
      title: 'Turno eliminato',
      message: `${target.tipo_rifiuto} (${nomeGiornoSettimana(target.giorno_settimana)}) rimosso dal calendario.`,
    });
  }, [condominioId, toast, turnoDaEliminare, turnoDettaglio?.id]);

  return (
    <View style={styles.pagina}>
      <PageHeader
        title="Raccolta differenziata"
        subtitle={`Calendario settimanale dei contenitori per ${condominioNome}.`}
        breadcrumbs={[
          { label: 'Home', onPress: () => router.push('/admin/dashboard') },
          { label: 'Amministrazione' },
          { label: 'Raccolta differenziata' },
        ]}
        action={{
          label: 'Aggiungi ritiro',
          icon: 'calendar-plus',
          onPress: () => apriNuovoTurno(),
        }}
      />

      {!caricamento && !errore && turni.length > 0 ? (
        <Card style={styles.cardRiepilogo}>
          <View style={[styles.rigaRiepilogo, isMobile && styles.rigaRiepilogoMobile]}>
            <View style={styles.gruppoMetriche}>
              <View style={styles.metricaItem}>
                <View style={[styles.metricaIcona, { backgroundColor: colors.tile.navy.background }]}>
                  <Icon name="recycle" size="indicator" color={colors.tile.navy.foreground} />
                </View>
                <View>
                  <Text style={[textStyle('h4', breakpoint), styles.testoPrimario, tabularNumbers]}>
                    {stats.totaleTurni}
                  </Text>
                  <Text style={[textStyle('support', breakpoint), styles.testoSecondario]}>
                    {stats.totaleTurni === 1 ? 'Ritiro settimanale' : 'Ritiri settimanali'}
                  </Text>
                </View>
              </View>

              <View style={styles.metricaItem}>
                <View style={[styles.metricaIcona, { backgroundColor: colors.tile.blue.background }]}>
                  <Icon name="calendar-days" size="indicator" color={colors.tile.blue.foreground} />
                </View>
                <View>
                  <Text style={[textStyle('h4', breakpoint), styles.testoPrimario, tabularNumbers]}>
                    {stats.giorniCoperti}/7
                  </Text>
                  <Text style={[textStyle('support', breakpoint), styles.testoSecondario]}>
                    Giorni coperti
                  </Text>
                </View>
              </View>

              <View style={styles.metricaItem}>
                <View style={[styles.metricaIcona, { backgroundColor: colors.tile.teal.background }]}>
                  <Icon name="clock" size="indicator" color={colors.tile.teal.foreground} />
                </View>
                <View>
                  <Text style={[textStyle('h4', breakpoint), styles.testoPrimario, tabularNumbers]}>
                    {stats.turniOggi}
                  </Text>
                  <Text style={[textStyle('support', breakpoint), styles.testoSecondario]}>
                    {stats.turniOggi === 1 ? 'Ritiro oggi' : 'Ritiri oggi'}
                  </Text>
                </View>
              </View>
            </View>

            <Text style={[textStyle('secondary', breakpoint), styles.notaOperativa]}>
              Clicca un rifiuto per modificarlo o usa + Aggiungi direttamente sul giorno scelto.
            </Text>
          </View>
        </Card>
      ) : null}

      {caricamento ? <LoadingState message="Caricamento dei turni di raccolta…" /> : null}

      {!caricamento && errore ? <ErrorState onRetry={caricaTurni} /> : null}

      {!caricamento && !errore && turni.length === 0 ? (
        <EmptyState
          icon="calendar-days"
          title="Nessun turno configurato"
          description='Inserisci il primo turno settimanale di raccolta differenziata con "Aggiungi ritiro" in alto.'
        />
      ) : null}

      {!caricamento && !errore && turni.length > 0 ? (
        <SettimanaRaccolta
          turni={turni}
          oggi={contesto.oggi}
          daLunedi
          onPressTurno={apriDettaglioTurno}
          onAggiungi={apriNuovoTurno}
        />
      ) : null}

      {/* Modale Creazione / Modifica turno */}
      <Modal
        visible={modaleAperta}
        onClose={chiudiModale}
        dismissible={!salvataggioInCorso}
        initialFocusRef={tipoInputRef}
        title={turnoInModifica ? 'Modifica turno di raccolta' : 'Nuovo turno di raccolta'}
        description={
          turnoInModifica
            ? 'Imposta la tipologia di rifiuto, il giorno settimanale di ritiro e le eventuali indicazioni per i residenti.'
            : 'Scegli un rifiuto rapido o scrivilo, seleziona uno o più giorni settimanali e aggiungi eventuali indicazioni.'
        }
        actions={
          <ModalActions>
            <Button
              label="Annulla"
              variant="secondary"
              disabled={salvataggioInCorso}
              onPress={chiudiModale}
            />
            <Button
              label={
                turnoInModifica
                  ? 'Salva modifiche'
                  : giorniSelezionati.length > 1
                    ? `Salva ${giorniSelezionati.length} turni`
                    : 'Salva turno'
              }
              loading={salvataggioInCorso}
              loadingLabel="Salvataggio…"
              icon="check"
              onPress={salvaTurno}
            />
          </ModalActions>
        }
      >
        <View style={styles.formModale}>
          {erroreSalvataggio ? (
            <Alert tone="error" title="Salvataggio non riuscito" message={erroreSalvataggio} />
          ) : null}

          <View style={styles.campoGruppo}>
            <Text style={[textStyle('label', breakpoint), styles.etichettaCampo]}>
              Scelta rapida tipologia
            </Text>
            <View style={styles.grigliaGiorni}>
              {TIPI_RIFIUTO_RAPIDI.map((nome) => {
                const c = coloreBidone(nome);
                const meta = metadatiTipoRifiuto(nome);
                const attivo = tipoInput.trim().toLowerCase() === nome.toLowerCase();
                return (
                  <Pressable
                    key={nome}
                    disabled={salvataggioInCorso}
                    onPress={() => {
                      setTipoInput(nome);
                      if (erroriForm.tipo_rifiuto) {
                        setErroriForm((prev) => ({ ...prev, tipo_rifiuto: undefined }));
                      }
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Seleziona ${nome}`}
                    accessibilityState={{ selected: attivo, disabled: salvataggioInCorso }}
                    style={(state) => {
                      const statoWeb = state as PressableStateCallbackType & {
                        hovered?: boolean;
                        focused?: boolean;
                      };
                      return [
                        styles.chipRapido,
                        {
                          backgroundColor: attivo ? c.sfondo : colors.surface,
                          borderColor: attivo ? c.pieno : colors.borderStrong,
                          borderLeftWidth: 4,
                          borderLeftColor: c.pieno,
                        },
                        statoWeb.hovered && !salvataggioInCorso && { backgroundColor: c.sfondo },
                        Platform.OS === 'web' && statoWeb.focused ? focusRing : null,
                      ];
                    }}
                  >
                    <Icon name={meta.icona} size="indicator" color={c.testo} />
                    <Text style={[textStyle('label', breakpoint), { color: c.testo }]}>{nome}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Input
            inputRef={tipoInputRef}
            label="Tipo di rifiuto"
            required
            value={tipoInput}
            onChangeText={(val) => {
              setTipoInput(val);
              if (erroriForm.tipo_rifiuto) {
                setErroriForm((prev) => ({ ...prev, tipo_rifiuto: undefined }));
              }
            }}
            placeholder="Es. Carta e cartone, Umido / Organico, Plastica e metalli"
            error={erroriForm.tipo_rifiuto}
            disabled={salvataggioInCorso}
          />

          {turnoInModifica ? (
            <Select
              label="Giorno della settimana"
              required
              options={OPZIONI_SELECT_GIORNI}
              value={giornoInput}
              onChange={(val) => {
                setGiornoInput(val);
                if (erroriForm.giorno_settimana) {
                  setErroriForm((prev) => ({ ...prev, giorno_settimana: undefined }));
                }
              }}
              placeholder="Seleziona il giorno"
              error={erroriForm.giorno_settimana}
              disabled={salvataggioInCorso}
            />
          ) : (
            <View style={styles.campoGruppo}>
              <Text
                style={[textStyle('label', breakpoint), styles.etichettaCampo]}
                accessibilityLabel="Giorni della settimana (obbligatorio)"
              >
                Giorni della settimana{' '}
                <Text style={styles.asteriscoObbligatorio}>*</Text>
              </Text>

              <View
                style={styles.grigliaGiorni}
                accessibilityLabel="Giorni della settimana (obbligatorio)"
                aria-required
                {...({ role: 'group' } as object)}
              >
                {GIORNI_SETTIMANA.map((g) => {
                  const selezionato = giorniSelezionati.includes(g.numero);
                  return (
                    <Pressable
                      key={g.numero}
                      disabled={salvataggioInCorso}
                      onPress={() => toggleGiornoSelezionato(g.numero)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selezionato, disabled: salvataggioInCorso }}
                      aria-checked={selezionato}
                      accessibilityLabel={g.nome}
                      style={(state) => {
                        const statoWeb = state as PressableStateCallbackType & {
                          hovered?: boolean;
                          focused?: boolean;
                        };
                        const stileDisabilitato = salvataggioInCorso
                          ? selezionato
                            ? styles.chipGiornoAttivoDisabilitato
                            : styles.chipGiornoInattivoDisabilitato
                          : null;
                        const stileHover = !salvataggioInCorso && statoWeb.hovered
                          ? selezionato
                            ? styles.chipGiornoAttivoHover
                            : styles.chipGiornoHover
                          : null;
                        const stilePressed = !salvataggioInCorso && state.pressed
                          ? selezionato
                            ? styles.chipGiornoAttivoPressed
                            : styles.chipGiornoPressed
                          : null;

                        return [
                          styles.chipGiorno,
                          selezionato ? styles.chipGiornoAttivo : styles.chipGiornoInattivo,
                          erroriForm.giorno_settimana && !selezionato
                            ? styles.chipGiornoErrore
                            : null,
                          stileHover,
                          stilePressed,
                          stileDisabilitato,
                          Platform.OS === 'web' && statoWeb.focused ? focusRing : null,
                        ];
                      }}
                    >
                      {selezionato ? (
                        <Icon
                          name="check"
                          size="indicator"
                          color={salvataggioInCorso ? colors.text.muted : colors.text.inverse}
                        />
                      ) : null}
                      <Text
                        style={[
                          textStyle('label', breakpoint),
                          salvataggioInCorso
                            ? styles.testoChipDisabilitato
                            : selezionato
                              ? styles.testoChipAttivo
                              : styles.testoChipInattivo,
                        ]}
                      >
                        {g.breve}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {erroriForm.giorno_settimana ? (
                <View style={styles.rigaErroreCampo} role="alert">
                  <Icon
                    name="circle-alert"
                    size="indicator"
                    color={colors.semantic.error.foreground}
                  />
                  <Text
                    style={[textStyle('secondary', breakpoint), styles.testoErroreCampo]}
                  >
                    {erroriForm.giorno_settimana}
                  </Text>
                </View>
              ) : (
                <Text style={[textStyle('secondary', breakpoint), styles.testoAiutoCampo]}>
                  {giorniSelezionati.length === 0
                    ? 'Seleziona uno o più giorni: verrà creato un ritiro per ciascun giorno scelto.'
                    : `Giorni selezionati (${giorniSelezionati.length}): ${giorniSelezionati.map(nomeGiornoSettimana).join(', ')}.`}
                </Text>
              )}
            </View>
          )}

          <Textarea
            label="Note e orari di esposizione"
            value={noteInput}
            onChangeText={(val) => {
              setNoteInput(val);
              if (erroriForm.note) {
                setErroriForm((prev) => ({ ...prev, note: undefined }));
              }
            }}
            placeholder="Es. Esporre entro le 7:00 nel cortile interno"
            helperText="Facoltativo. Massimo 300 caratteri."
            error={erroriForm.note}
            disabled={salvataggioInCorso}
          />
        </View>
      </Modal>

      {/* Modale Visualizzazione Dettaglio Turno */}
      <Modal
        visible={modaleDettaglioAperta}
        onClose={chiudiDettaglio}
        title="Dettaglio turno di raccolta"
        description="Informazioni del turno visibile a tutti i residenti nel calendario settimanale."
        actions={
          <ModalActions>
            <Button label="Chiudi" variant="secondary" onPress={chiudiDettaglio} />
            <Button label="Modifica" variant="primary" icon="pencil" onPress={apriModificaDaDettaglio} />
            <Button label="Elimina" variant="destructive" icon="trash-2" onPress={chiediEliminazioneDaDettaglio} />
          </ModalActions>
        }
      >
        {turnoDettaglio ? (
          <View style={styles.corpoDettaglio}>
            <Bidone turno={turnoDettaglio} grande />

            <View style={styles.sezioneDettaglio}>
              <Text style={[textStyle('label', breakpoint), styles.etichettaDettaglio]}>
                Giorno della settimana
              </Text>
              <View style={styles.valoreDettaglioRiga}>
                <Icon name="calendar-days" size="action" color={colors.text.secondary} />
                <Text style={[textStyle('h3', breakpoint), styles.testoPrimario]}>
                  {nomeGiornoSettimana(turnoDettaglio.giorno_settimana)}
                </Text>
                {badgeGiornoRelativo(turnoDettaglio.giorno_settimana, adesso) === 'oggi' ? (
                  <Badge status="in-corso" label="Oggi" />
                ) : null}
                {badgeGiornoRelativo(turnoDettaglio.giorno_settimana, adesso) === 'domani' ? (
                  <Badge status="info" label="Domani" />
                ) : null}
              </View>
            </View>

            <View style={styles.sezioneDettaglio}>
              <Text style={[textStyle('label', breakpoint), styles.etichettaDettaglio]}>
                Condominio
              </Text>
              <View style={styles.valoreDettaglioRiga}>
                <Icon name="building-2" size="indicator" color={colors.text.secondary} />
                <Text style={[textStyle('body', breakpoint), styles.testoSecondario]}>
                  {condominioNome}
                </Text>
              </View>
            </View>
          </View>
        ) : null}
      </Modal>

      {/* ConfirmDialog eliminazione sicura */}
      <ConfirmDialog
        visible={Boolean(turnoDaEliminare)}
        title="Eliminare il turno di raccolta?"
        description={
          turnoDaEliminare
            ? `Il turno "${turnoDaEliminare.tipo_rifiuto}" (${nomeGiornoSettimana(turnoDaEliminare.giorno_settimana)}) sarà rimosso dal calendario per tutti i residenti.`
            : ''
        }
        confirmLabel="Elimina turno"
        confirmLoadingLabel="Eliminazione…"
        onConfirm={confermaEliminazione}
        onCancel={() => setTurnoDaEliminare(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  pagina: {
    flex: 1,
    gap: space[6],
  },
  cardRiepilogo: {
    padding: space[4],
  },
  rigaRiepilogo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[4],
  },
  rigaRiepilogoMobile: {
    alignItems: 'flex-start',
  },
  gruppoMetriche: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[5],
  },
  metricaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  metricaIcona: {
    width: space[10],
    height: space[10],
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notaOperativa: {
    flexShrink: 1,
    maxWidth: 360,
  },
  corpoDettaglio: {
    gap: space[4],
  },
  sezioneDettaglio: {
    gap: space[2],
  },
  etichettaDettaglio: {
    color: colors.text.muted,
  },
  valoreDettaglioRiga: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space[2],
  },
  formModale: {
    gap: space[4],
  },
  campoGruppo: {
    gap: space[2],
  },
  etichettaCampo: {
    color: colors.text.primary,
  },
  asteriscoObbligatorio: {
    color: colors.semantic.error.foreground,
  },
  chipRapido: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: touchTarget.control,
    paddingHorizontal: space[3],
    paddingVertical: space[2] - borderWidths.thin,
    borderRadius: radii.control,
    borderWidth: borderWidths.thin,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : {}),
  },
  grigliaGiorni: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  chipGiorno: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
    minHeight: touchTarget.control,
    paddingHorizontal: space[3] - borderWidths.thin,
    paddingVertical: space[2] - borderWidths.thin,
    borderRadius: radii.control,
    borderWidth: borderWidths.thin,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : {}),
  },
  chipGiornoAttivo: {
    backgroundColor: colors.action.default,
    borderColor: colors.action.default,
  },
  chipGiornoAttivoHover: {
    backgroundColor: colors.action.hover,
    borderColor: colors.action.hover,
  },
  chipGiornoAttivoPressed: {
    backgroundColor: colors.action.pressed,
    borderColor: colors.action.pressed,
  },
  chipGiornoInattivo: {
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
  },
  chipGiornoErrore: {
    borderColor: colors.semantic.error.foreground,
  },
  chipGiornoHover: {
    backgroundColor: colors.background,
  },
  chipGiornoPressed: {
    backgroundColor: colors.border,
  },
  chipGiornoAttivoDisabilitato: {
    backgroundColor: colors.border,
    borderColor: colors.border,
  },
  chipGiornoInattivoDisabilitato: {
    backgroundColor: colors.background,
    borderColor: colors.border,
  },
  testoChipAttivo: {
    color: colors.text.inverse,
  },
  testoChipInattivo: {
    color: colors.text.primary,
  },
  testoChipDisabilitato: {
    color: colors.text.muted,
  },
  rigaErroreCampo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  testoErroreCampo: {
    color: colors.semantic.error.foreground,
    flexShrink: 1,
  },
  testoAiutoCampo: {
    color: colors.text.secondary,
  },
  testoPrimario: {
    color: colors.text.primary,
  },
  testoSecondario: {
    color: colors.text.secondary,
    flexShrink: 1,
  },
});
