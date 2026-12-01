import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  DateTimePicker,
  FilterChips,
  Input,
  LoadingState,
  Modal,
  ModalActions,
  NonAutorizzato,
  PageHeader,
  RadioGroup,
  ResponsiveDataView,
  SearchBar,
  Select,
  StatCard,
  colors,
  space,
  textStyle,
  useBreakpoint,
  useToast,
  type DataColumn,
  type FilterOption,
  type RadioOption,
  type SelectOption,
} from '@iocondo/ui';
import {
  badgeStatoAssembleaAdmin,
  filtraAssembleeAdmin,
  formattaLuogoConvocazioni,
  riepilogoAssembleeAdmin,
  titoloDefaultAssemblea,
  validaNuovaAssemblea,
  type AssembleaAdminView,
  type FiltriAssembleeAdmin,
  type TipoAssembleaAdmin,
} from '@iocondo/data';
import { useAccessoConsentito } from '@/components/layout/GuardiaVista';
import { useProfilo } from '@/context/ProfiloContext';
import { services } from '@/services';

const FILTRI_STATO_OPTIONS: readonly FilterOption[] = [
  { value: 'convocate', label: 'Convocate' },
  { value: 'in_corso', label: 'In corso' },
  { value: 'concluse', label: 'Concluse' },
  { value: 'bozze', label: 'Bozze' },
];

const OPZIONI_TIPO_RADIO: readonly RadioOption[] = [
  {
    value: 'ORDINARIA',
    label: 'Assemblea Ordinaria',
    helperText: 'Approvazione bilancio consuntivo, preventivo e nomina amministratore.',
  },
  {
    value: 'STRAORDINARIA',
    label: 'Assemblea Straordinaria',
    helperText: 'Lavori straordinari, innovazioni, delibere urgenti.',
  },
];

export function AdminAssembleeScreen() {
  const consentito = useAccessoConsentito();
  const { profilo, condominio, ruoli } = useProfilo();

  if (!consentito || !profilo || !condominio) return null;

  if (!ruoli.has('ADMIN')) {
    return (
      <View style={styles.pagina}>
        <PageHeader
          title="Assemblee del Condominio"
          subtitle="Convocazione, gestione presenze, votazioni nominali e verbali approvati."
        />
        <NonAutorizzato />
      </View>
    );
  }

  return <AdminAssembleeContenuto />;
}

function AdminAssembleeContenuto() {
  const router = useRouter();
  const { condominio } = useProfilo();
  const toast = useToast();
  const { isMobile } = useBreakpoint();

  const [assemblee, setAssemblee] = useState<AssembleaAdminView[]>([]);
  const [tabelleMillesimali, setTabelleMillesimali] = useState<{ id: string; nome: string }[]>([]);
  const [caricamento, setCaricamento] = useState(true);
  const [errore, setErrore] = useState(false);

  // Filtri barra di controllo
  const [filtriStatoVal, setFiltriStatoVal] = useState<readonly string[]>([]);
  const filtroStato = (filtriStatoVal[0] as FiltriAssembleeAdmin['stato']) || 'tutte';
  const [filtroRicerca, setFiltroRicerca] = useState('');

  // Modale Nuova Assemblea
  const [modaleNuovaAperta, setModaleNuovaAperta] = useState(false);
  const [tipoScelto, setTipoScelto] = useState<TipoAssembleaAdmin>('ORDINARIA');
  const [titoloInput, setTitoloInput] = useState(() => titoloDefaultAssemblea('ORDINARIA'));
  const [dataPrimaConv, setDataPrimaConv] = useState('');
  const [mostraSecondaConv, setMostraSecondaConv] = useState(false);
  const [dataSecondaConv, setDataSecondaConv] = useState('');
  const [luogoInput, setLuogoInput] = useState('Sala Condominiale');
  const [tabellaSelezionataId, setTabellaSelezionataId] = useState('');
  const [erroriForm, setErroriForm] = useState<Record<string, string>>({});
  const [salvataggioInCorso, setSalvataggioInCorso] = useState(false);


  // Caricamento dati
  const caricaDati = useCallback(async () => {
    if (!condominio?.id) return;
    setCaricamento(true);
    setErrore(false);

    try {
      const [lista, tabRes] = await Promise.all([
        services.assembleeAdmin.listAssembleeAdmin(condominio.id),
        services.assembleeAdmin.listTabelleMillesimali(condominio.id),
      ]);
      setAssemblee(lista);
      setTabelleMillesimali(
        (tabRes || []).map((t: { id: string; nome: string }) => ({ id: t.id, nome: t.nome })),
      );
      if (tabRes && tabRes.length > 0 && !tabellaSelezionataId) {
        setTabellaSelezionataId(tabRes[0]?.id || '');
      }
    } catch {
      setErrore(true);
      toast.show({ tone: 'error', message: 'Errore durante il caricamento delle assemblee.' });
    } finally {
      setCaricamento(false);
    }
  }, [condominio?.id, tabellaSelezionataId, toast]);

  useEffect(() => {
    void caricaDati();
  }, [caricaDati]);

  // StatCard riepilogative
  const stats = useMemo(() => riepilogoAssembleeAdmin(assemblee), [assemblee]);

  // Assemblee filtrate
  const assembleeFiltrate = useMemo(
    () =>
      filtraAssembleeAdmin(assemblee, {
        stato: filtroStato,
        ricerca: filtroRicerca,
      }),
    [assemblee, filtroStato, filtroRicerca],
  );

  // Opzioni tabelle per Select
  const opzioniTabelle: SelectOption[] = useMemo(
    () =>
      tabelleMillesimali.map((t) => ({
        value: t.id,
        label: t.nome,
      })),
    [tabelleMillesimali],
  );

  // Reset e apertura modale
  const apriModaleNuova = () => {
    setTipoScelto('ORDINARIA');
    setTitoloInput(titoloDefaultAssemblea('ORDINARIA'));

    // Preimposta data/ora di default per la 1ª convocazione (domani ore 08:00)
    const d1 = new Date(Date.now() + 24 * 3600 * 1000);
    const d1Str = `${d1.getFullYear()}-${String(d1.getMonth() + 1).padStart(2, '0')}-${String(d1.getDate()).padStart(2, '0')}T08:00`;

    setDataPrimaConv(d1Str);
    setMostraSecondaConv(false);
    setDataSecondaConv('');
    setLuogoInput(condominio ? `Sala riunioni c/o ${condominio.nome}` : 'Sala Condominiale');
    setErroriForm({});
    setModaleNuovaAperta(true);
  };

  const attivaSecondaConv = () => {
    const baseMs = dataPrimaConv ? new Date(dataPrimaConv).getTime() : Number.NaN;
    const d2 = !Number.isNaN(baseMs)
      ? new Date(baseMs + 24 * 3600 * 1000)
      : new Date(Date.now() + 48 * 3600 * 1000);
    const d2Str = `${d2.getFullYear()}-${String(d2.getMonth() + 1).padStart(2, '0')}-${String(d2.getDate()).padStart(2, '0')}T18:30`;
    setDataSecondaConv(d2Str);
    setMostraSecondaConv(true);
    setErroriForm((prev) => {
      if (!prev.dataSecondaConvocazione) return prev;
      const next = { ...prev };
      delete next.dataSecondaConvocazione;
      return next;
    });
  };

  const rimuoviSecondaConv = () => {
    setMostraSecondaConv(false);
    setDataSecondaConv('');
    setErroriForm((prev) => {
      if (!prev.dataSecondaConvocazione) return prev;
      const next = { ...prev };
      delete next.dataSecondaConvocazione;
      return next;
    });
  };

  // Creazione assemblea in bozza (poi in dettaglio si aggiungono ODG e si clicca "Convoca")
  const handleCreaAssemblea = async () => {
    const secondaOpzionale = mostraSecondaConv ? dataSecondaConv : undefined;
    const validazione = validaNuovaAssemblea({
      tipo: tipoScelto,
      titolo: titoloInput,
      dataPrimaConvocazione: dataPrimaConv,
      dataSecondaConvocazione: secondaOpzionale,
      modalita: 'PRESENZA',
      luogo: luogoInput,
    });

    if (!validazione.valido) {
      setErroriForm(validazione.errori);
      return;
    }

    if (!condominio?.id) return;
    setSalvataggioInCorso(true);

    try {
      const luogoDettagliato = formattaLuogoConvocazioni({
        dataPrimaConvocazione: dataPrimaConv,
        dataSecondaConvocazione: secondaOpzionale,
        luogo: luogoInput,
      });

      const dataRiferimento =
        mostraSecondaConv && dataSecondaConv.trim().length > 0 ? dataSecondaConv : dataPrimaConv;
      const dataIso = new Date(dataRiferimento).toISOString();

      const res = await services.assembleeAdmin.creaAssemblea({
        condominioId: condominio.id,
        tipo: tipoScelto,
        titolo: titoloInput.trim(),
        modalita: 'PRESENZA',
        data: dataIso,
        dataPrimaConvocazione: dataPrimaConv,
        dataSecondaConvocazione: mostraSecondaConv && dataSecondaConv.trim() ? dataSecondaConv : null,
        luogo: luogoDettagliato,
        linkMeet: null,
        tabellaMillesimaleId: tabellaSelezionataId || null,
        stato: 'BOZZA',
      });

      if (!res.ok || !res.id) {
        throw new Error(res.errore || 'Errore durante la creazione.');
      }

      toast.show({
        tone: 'success',
        message: 'Assemblea creata in bozza. Aggiungi i punti dell’ODG e poi clicca "Convoca".',
      });
      setModaleNuovaAperta(false);
      void caricaDati();

      // Naviga direttamente alla schermata di dettaglio per compilare l'ODG e convocare
      router.push(`/admin/assemblee/${res.id}` as Href);
    } catch (err: any) {
      toast.show({
        tone: 'error',
        message: err.message || 'Errore nella creazione dell’assemblea.',
      });
    } finally {
      setSalvataggioInCorso(false);
    }
  };

  // Navigazione a dettaglio assemblea
  const vaiADettaglio = (id: string) => {
    router.push(`/admin/assemblee/${id}` as Href);
  };

  // Colonne per ResponsiveDataView
  const colonne: readonly DataColumn<AssembleaAdminView>[] = useMemo(
    () => [
      {
        key: 'data',
        header: 'Assemblea',
        cell: (a) => {
          const d = new Date(a.data);
          const dataFmt = isNaN(d.getTime())
            ? a.data
            : d.toLocaleDateString('it-IT', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });
          const titoloRiga = a.titolo || titoloDefaultAssemblea(a.tipo);

          return (
            <View style={styles.cellaData}>
              <Text style={styles.testoData}>{titoloRiga}</Text>
              <Text style={styles.testoLuogoBreve}>{dataFmt}</Text>
            </View>
          );
        },
        mobile: 'title',
        weight: 3,
        minWidth: 200,
      },
      {
        key: 'tipo',
        header: 'Tipo',
        cell: (a) => (
          <Text style={styles.testoNormale}>
            {a.tipo === 'STRAORDINARIA' ? 'Straordinaria' : 'Ordinaria'}
          </Text>
        ),
        weight: 2,
        minWidth: 120,
      },
      {
        key: 'stato',
        header: 'Stato',
        cell: (a) => {
          const st = badgeStatoAssembleaAdmin(a.stato);
          return <Badge status={st.status} label={st.label} />;
        },
        mobile: 'status',
        weight: 2,
        minWidth: 120,
      },
      {
        key: 'puntiOdg',
        header: 'Punti ODG',
        cell: (a) => {
          const numPunti = a.totalePuntiOdg || 0;
          const aperte = a.votazioniAperte || 0;
          return (
            <View style={styles.cellaOdg}>
              <Text style={styles.testoNormale}>
                {numPunti === 1 ? '1 punto ODG' : `${numPunti} punti ODG`}
              </Text>
              {aperte > 0 && (
                <Badge
                  status="warning"
                  label={`${aperte} ${aperte === 1 ? 'voto aperto' : 'voti aperti'}`}
                />
              )}
            </View>
          );
        },
        weight: 2,
        minWidth: 150,
      },
    ],
    [],
  );

  return (
    <View style={styles.pagina}>
      {/* 1. PageHeader ufficiale con pulsante primario "Crea nuova assemblea" */}
      <PageHeader
        title="Assemblee del Condominio"
        subtitle={
          condominio
            ? `Convocazione, gestione presenze, votazioni nominali e verbali approvati per ${condominio.nome}.`
            : 'Convocazione, gestione presenze, votazioni nominali e verbali approvati.'
        }
        action={{
          label: 'Crea nuova assemblea',
          icon: 'calendar-plus',
          onPress: apriModaleNuova,
        }}
      />

      {/* 2. Tre StatCard ufficiali (Sez. 8 Design System) */}
      <View style={styles.grigliaStat}>
        <View style={styles.statCol}>
          <StatCard
            tile="blue"
            icon="calendar-days"
            title="Prossima assemblea"
            value={
              stats.prossimaAssemblea
                ? new Date(stats.prossimaAssemblea.data).toLocaleDateString('it-IT', {
                    day: 'numeric',
                    month: 'short',
                  })
                : 'Nessuna'
            }
            description={
              stats.prossimaAssemblea
                ? `${stats.prossimaAssemblea.tipo === 'STRAORDINARIA' ? 'Straordinaria' : 'Ordinaria'} (in presenza)`
                : 'Nessuna riunione programmata'
            }
          />
        </View>

        <View style={styles.statCol}>
          <StatCard
            tile="navy"
            icon="users"
            title="Assemblee dell'anno"
            value={String(stats.totaleAnno)}
            description={`${stats.totaleConcluse} concluse, ${stats.totaleBozze} in bozza`}
          />
        </View>

        <View style={styles.statCol}>
          <StatCard
            tile="teal"
            icon="check-square"
            title="Votazioni aperte"
            value={String(stats.votazioniAperte)}
            description={
              stats.votazioniAperte > 0
                ? 'Punti ODG in fase di voto attivo'
                : 'Nessuna votazione attiva ora'
            }
          />
        </View>
      </View>

      {/* 3. Barra di controllo e Visualizzazione dati */}
      <Card style={styles.cardTabella}>
        <View style={styles.barraControllo}>
          <SearchBar
            value={filtroRicerca}
            onChangeText={setFiltroRicerca}
            placeholder="Cerca per tipo, luogo, ordine del giorno..."
            label="Cerca tra le assemblee"
          />

          <FilterChips
            options={FILTRI_STATO_OPTIONS}
            value={filtriStatoVal}
            onChange={setFiltriStatoVal}
            label="Filtra per stato"
          />
        </View>

        {caricamento ? (
          <LoadingState message="Caricamento registro assemblee in corso..." />
        ) : errore ? (
          <View style={styles.statoVuoto}>
            <Text style={styles.testoErrore}>
              Si è verificato un errore durante il caricamento delle assemblee.
            </Text>
            <Button variant="secondary" label="Riprova" icon="refresh-cw" onPress={caricaDati} />
          </View>
        ) : (
          <ResponsiveDataView<AssembleaAdminView>
            label="Elenco delle assemblee del condominio"
            columns={colonne}
            rows={assembleeFiltrate}
            getRowKey={(a) => a.id}
            getRowLabel={(a) => `${a.titolo || titoloDefaultAssemblea(a.tipo)} del ${a.data}`}
            onRowPress={(a) => vaiADettaglio(a.id)}
            empty={{
              title: 'Nessuna assemblea trovata',
              description:
                filtroRicerca || filtroStato !== 'tutte'
                  ? 'Nessun risultato corrisponde ai filtri selezionati.'
                  : 'Non ci sono ancora assemblee registrate in questo condominio. Usa "Crea nuova assemblea" in alto per iniziare.',
            }}
          />
        )}
      </Card>

      {/* 4. Modale Accessibile "Crea nuova assemblea" */}
      <Modal
        visible={modaleNuovaAperta}
        onClose={() => setModaleNuovaAperta(false)}
        dismissible={!salvataggioInCorso}
        title="Crea nuova assemblea"
        description="Imposta tipologia, prima convocazione (e un’eventuale seconda convocazione) e luogo. Potrai aggiungere i punti ODG prima di inviare la convocazione."
        actions={
          <ModalActions>
            <Button
              variant="secondary"
              label="Annulla"
              onPress={() => setModaleNuovaAperta(false)}
              disabled={salvataggioInCorso}
            />
            <Button
              variant="primary"
              label="Crea assemblea"
              icon="calendar-plus"
              onPress={handleCreaAssemblea}
              loading={salvataggioInCorso}
            />
          </ModalActions>
        }
      >
        <View style={styles.formModale}>
          <RadioGroup
            label="Tipologia assemblea"
            options={OPZIONI_TIPO_RADIO}
            value={tipoScelto}
            onChange={(val) => {
              const nuovoTipo = val as TipoAssembleaAdmin;
              setTipoScelto(nuovoTipo);
              setTitoloInput((prev) => {
                const attuale = prev.trim();
                if (
                  !attuale ||
                  attuale === titoloDefaultAssemblea('ORDINARIA') ||
                  attuale === titoloDefaultAssemblea('STRAORDINARIA')
                ) {
                  return titoloDefaultAssemblea(nuovoTipo);
                }
                return prev;
              });
            }}
          />

          <Input
            label="Titolo assemblea"
            required
            value={titoloInput}
            onChangeText={(val) => {
              setTitoloInput(val);
              if (erroriForm.titolo) {
                setErroriForm((prev) => {
                  const next = { ...prev };
                  delete next.titolo;
                  return next;
                });
              }
            }}
            placeholder={titoloDefaultAssemblea(tipoScelto)}
            helperText="Precompilato in base al tipo scelto: puoi cancellarlo per inserire un titolo personalizzato."
            error={erroriForm.titolo}
            disabled={salvataggioInCorso}
          />

          <View style={styles.rigaDoppia}>
            <View style={styles.colInput}>
              <DateTimePicker
                label="Data e ora 1ª Convocazione"
                required
                value={dataPrimaConv}
                onChange={(val) => {
                  setDataPrimaConv(val);
                  if (erroriForm.dataPrimaConvocazione) {
                    setErroriForm((prev) => {
                      const next = { ...prev };
                      delete next.dataPrimaConvocazione;
                      return next;
                    });
                  }
                }}
                error={erroriForm.dataPrimaConvocazione}
                disabled={salvataggioInCorso}
              />
            </View>

            {mostraSecondaConv ? (
              <View style={styles.bloccoSecondaConv}>
                <View style={styles.colInput}>
                  <DateTimePicker
                    label="Data e ora 2ª Convocazione"
                    value={dataSecondaConv}
                    onChange={(val) => {
                      setDataSecondaConv(val);
                      if (erroriForm.dataSecondaConvocazione) {
                        setErroriForm((prev) => {
                          const next = { ...prev };
                          delete next.dataSecondaConvocazione;
                          return next;
                        });
                      }
                    }}
                    error={erroriForm.dataSecondaConvocazione}
                    disabled={salvataggioInCorso}
                  />
                </View>
                <View style={styles.azioneRimuoviSeconda}>
                  <Button
                    variant="text"
                    label="Rimuovi 2ª convocazione"
                    icon="trash-2"
                    onPress={rimuoviSecondaConv}
                    disabled={salvataggioInCorso}
                  />
                </View>
              </View>
            ) : (
              <View style={styles.azioneAggiungiSeconda}>
                <Button
                  variant="secondary"
                  label="Aggiungi 2ª convocazione"
                  icon="plus"
                  onPress={attivaSecondaConv}
                  disabled={salvataggioInCorso}
                />
              </View>
            )}
          </View>

          <Input
            label="Luogo di svolgimento (in presenza)"
            required
            value={luogoInput}
            onChangeText={(val) => {
              setLuogoInput(val);
              if (erroriForm.luogo) {
                setErroriForm((prev) => {
                  const next = { ...prev };
                  delete next.luogo;
                  return next;
                });
              }
            }}
            placeholder="Es. Sala Condominiale, Studio Amministratore..."
            error={erroriForm.luogo}
            disabled={salvataggioInCorso}
          />

          {opzioniTabelle.length > 0 && (
            <Select
              label="Tabella millesimale di riferimento"
              options={opzioniTabelle}
              value={tabellaSelezionataId}
              onChange={setTabellaSelezionataId}
              helperText="Utilizzata per il calcolo automatico del quorum costitutivo e deliberativo."
              disabled={salvataggioInCorso}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  pagina: {
    gap: space[6],
    width: '100%',
  },
  grigliaStat: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[4],
  },
  statCol: {
    flex: 1,
    minWidth: 260,
  },
  cardTabella: {
    gap: space[4],
    padding: space[4],
  },
  barraControllo: {
    gap: space[4],
  },
  cellaData: {
    gap: 2,
  },
  testoData: {
    ...textStyle('body'),
    fontWeight: '600',
    color: colors.text.primary,
  },
  testoLuogoBreve: {
    ...textStyle('secondary'),
    color: colors.text.muted,
  },
  testoNormale: {
    ...textStyle('body'),
    color: colors.text.primary,
  },
  badgeModalita: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  testoModalita: {
    ...textStyle('secondary'),
    color: colors.text.secondary,
    fontWeight: '500',
  },
  cellaOdg: {
    gap: space[1],
  },
  statoVuoto: {
    padding: space[8],
    alignItems: 'center',
    gap: space[4],
  },
  testoErrore: {
    ...textStyle('body'),
    color: colors.semantic.error.foreground,
    textAlign: 'center',
  },
  formModale: {
    gap: space[4],
    paddingBottom: space[2],
  },
  rigaDoppia: {
    flexDirection: 'column',
    gap: space[4],
  },
  colInput: {
    alignSelf: 'stretch',
    width: '100%',
  },
  bloccoSecondaConv: {
    gap: space[2],
    alignSelf: 'stretch',
  },
  azioneAggiungiSeconda: {
    alignSelf: 'flex-start',
  },
  azioneRimuoviSeconda: {
    alignSelf: 'flex-start',
  },
});
