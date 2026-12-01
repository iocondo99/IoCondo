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
  badgeGiornoRelativo,
  contestoGiorniRaccolta,
  filtraTurniRaccolta,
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
  FilterChips,
  Icon,
  IconButton,
  LoadingState,
  Input,
  Modal,
  ModalActions,
  NonAutorizzato,
  PageHeader,
  ResponsiveDataView,
  SearchBar,
  Select,
  Textarea,
  borderWidths,
  colors,
  focusRing,
  radii,
  space,
  textStyle,
  touchTarget,
  useBreakpoint,
  useToast,
  type DataColumn,
  type FilterOption,
  type SelectOption,
} from '@iocondo/ui';
import { useAccessoConsentito } from '@/components/layout/GuardiaVista';
import { useProfilo } from '@/context/ProfiloContext';
import { SettimanaRaccolta } from '@/components/raccolta/SettimanaRaccolta';
import { services } from '@/services';

const OPZIONI_FILTRO_GIORNI: readonly FilterOption[] = GIORNI_SETTIMANA.map((g) => ({
  value: String(g.numero),
  label: g.breve,
}));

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

  // Filtri
  const [giornoFiltro, setGiornoFiltro] = useState<string[]>([]);
  const [ricerca, setRicerca] = useState('');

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

  // Modale Dettaglio Turno (riga cliccabile standard)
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
    setGiornoFiltro([]);
    setRicerca('');
    void caricaTurni();
  }, [caricaTurni]);

  const adesso = useMemo(() => new Date(), []);
  const contesto = useMemo(() => contestoGiorniRaccolta(adesso), [adesso]);
  const stats = useMemo(() => statisticheRaccolta(turni, adesso), [turni, adesso]);

  const turniFiltrati = useMemo(() => {
    const giornoNum = giornoFiltro[0] ? Number(giornoFiltro[0]) : null;
    return filtraTurniRaccolta(turni, { giorno: giornoNum, ricerca });
  }, [turni, giornoFiltro, ricerca]);

  const apriNuovoTurno = useCallback((giornoIniziale?: GiornoSettimana) => {
    const giornoValido = typeof giornoIniziale === 'number' ? giornoIniziale : undefined;
    setTurnoInModifica(null);
    setTipoInput('');
    setGiornoInput(giornoValido ? String(giornoValido) : '1');
    setGiorniSelezionati(giornoValido ? [giornoValido] : []);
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
  }, [condominioId, toast, turnoDaEliminare]);

  const colonne: readonly DataColumn<IRaccoltaDifferenziata>[] = useMemo(
    () => [
      {
        key: 'giorno',
        header: 'Giorno',
        weight: 1.6,
        minWidth: 210,
        mobile: 'title',
        cell: (r) => {
          const relativo = badgeGiornoRelativo(r.giorno_settimana, adesso);
          return (
            <View style={styles.cellaGiorno}>
              <Text style={[textStyle('h4', breakpoint), styles.testoPrimario]}>
                {nomeGiornoSettimana(r.giorno_settimana)}
              </Text>
              {relativo === 'oggi' ? <Badge status="in-corso" label="Oggi" /> : null}
              {relativo === 'domani' ? <Badge status="info" label="Domani" /> : null}
            </View>
          );
        },
      },
      {
        key: 'tipo',
        header: 'Tipologia rifiuto',
        weight: 1.6,
        minWidth: 190,
        mobile: 'status',
        cell: (r) => {
          const meta = metadatiTipoRifiuto(r.tipo_rifiuto);
          return <Badge status={meta.tono} label={r.tipo_rifiuto} icon={meta.icona} />;
        },
      },
      {
        key: 'note',
        header: 'Note e orari di esposizione',
        weight: 2,
        minWidth: 200,
        cell: (r) => (
          <Text style={[textStyle('secondary', breakpoint), styles.testoSecondario]}>
            {r.note?.trim() ? r.note : 'Nessuna nota aggiuntiva'}
          </Text>
        ),
      },
      {
        key: 'azioni',
        header: 'Azioni',
        align: 'end',
        interactive: true,
        weight: 0,
        minWidth: 120,
        cell: (r) => (
          <View style={styles.azioniRiga}>
            <IconButton
              icon="pencil"
              variant="ghost"
              accessibilityLabel={`Modifica il turno ${r.tipo_rifiuto} di ${nomeGiornoSettimana(r.giorno_settimana)}`}
              onPress={() => apriModificaTurno(r)}
            />
            <IconButton
              icon="trash-2"
              variant="ghost"
              accessibilityLabel={`Elimina il turno ${r.tipo_rifiuto} di ${nomeGiornoSettimana(r.giorno_settimana)}`}
              onPress={() => setTurnoDaEliminare(r)}
            />
          </View>
        ),
      },
    ],
    [adesso, apriModificaTurno, breakpoint],
  );

  return (
    <View style={styles.pagina}>
      <PageHeader
        title="Raccolta differenziata"
        subtitle={`Giorni e orari di esposizione dei contenitori a ${condominioNome}.`}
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
        <Text style={[textStyle('body', breakpoint), styles.testoSecondario]}>
          {stats.totaleTurni} {stats.totaleTurni === 1 ? 'ritiro' : 'ritiri'} a settimana, in {stats.giorniCoperti} giorni su 7.
          Tocca un ritiro per modificarlo; i condòmini vedono lo stesso calendario.
        </Text>
      ) : null}

      {caricamento ? (
        <LoadingState message="Caricamento dei turni di raccolta…" />
      ) : null}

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
          onAggiungi={(giorno) => apriNuovoTurno(giorno)}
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
            : 'Imposta la tipologia di rifiuto, seleziona uno o più giorni settimanali di ritiro e aggiungi eventuali indicazioni per i residenti.'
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

      {/* Modale Visualizzazione Dettaglio Turno (aperta al click sulla riga) */}
      <Modal
        visible={modaleDettaglioAperta}
        onClose={chiudiDettaglio}
        title="Dettaglio turno di raccolta"
        description="Visualizza le informazioni complete del turno di raccolta programmato."
        actions={
          <ModalActions>
            <Button
              label="Chiudi"
              variant="secondary"
              onPress={chiudiDettaglio}
            />
            <Button
              label="Modifica"
              variant="primary"
              icon="pencil"
              onPress={apriModificaDaDettaglio}
            />
            <Button
              label="Elimina"
              variant="destructive"
              icon="trash-2"
              onPress={chiediEliminazioneDaDettaglio}
            />
          </ModalActions>
        }
      >
        {turnoDettaglio ? (
          <View style={styles.corpoDettaglio}>
            <View style={styles.sezioneDettaglio}>
              <Text style={[textStyle('label', breakpoint), styles.etichettaDettaglio]}>
                Tipologia di rifiuto
              </Text>
              <View style={styles.valoreDettaglioRiga}>
                {(() => {
                  const meta = metadatiTipoRifiuto(turnoDettaglio.tipo_rifiuto);
                  return (
                    <Badge
                      status={meta.tono}
                      label={turnoDettaglio.tipo_rifiuto}
                      icon={meta.icona}
                    />
                  );
                })()}
              </View>
            </View>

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
                Note e orari di esposizione
              </Text>
              <View style={styles.boxNoteDettaglio}>
                <Icon name="clock" size="indicator" color={colors.text.secondary} />
                <Text style={[textStyle('body', breakpoint), styles.testoSecondario]}>
                  {turnoDettaglio.note?.trim()
                    ? turnoDettaglio.note
                    : 'Nessuna indicazione particolare per i residenti.'}
                </Text>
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
  grigliaStat: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[4],
  },
  grigliaStatMobile: {
    flexDirection: 'column',
  },
  statWrap: {
    flex: 1,
    minWidth: 220,
  },
  controlli: {
    gap: space[4],
    marginBottom: space[4],
  },
  tabellaWrap: {
    marginTop: space[2],
  },
  cellaGiorno: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    gap: space[2],
  },
  azioniRiga: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    justifyContent: 'flex-end',
    alignSelf: 'stretch',
    gap: space[1],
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
  boxNoteDettaglio: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[2],
    padding: space[3],
    borderRadius: radii.control,
    backgroundColor: colors.background,
    borderWidth: borderWidths.thin,
    borderColor: colors.border,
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
