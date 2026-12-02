import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  calcolaStatisticheInviti,
  filtraInviti,
  flagsDaRuoloInvito,
  type RigaInvitoAdminView,
} from '@iocondo/data';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  FilterChips,
  Modal,
  ModalActions,
  NonAutorizzato,
  PageHeader,
  ResponsiveDataView,
  SearchBar,
  StatCard,
  colors,
  space,
  textStyle,
  useBreakpoint,
  useToast,
  type DataColumn,
  type FilterOption,
} from '@iocondo/ui';
import { useAccessoConsentito } from '@/components/layout/GuardiaVista';
import { NuovoCondominoModal } from '@/components/admin/NuovoCondominoModal';
import { RuoliResidenteCheckboxes } from '@/components/admin/RuoliResidenteCheckboxes';
import { useProfilo } from '@/context/ProfiloContext';
import { services } from '@/services';

const OPZIONI_STATO: readonly FilterOption[] = [
  { value: 'in_attesa', label: 'In attesa' },
  { value: 'accettati', label: 'Accettati' },
  { value: 'scaduti', label: 'Scaduti' },
];

export function AdminInvitiScreen() {
  const consentito = useAccessoConsentito();
  const { profilo, condominio, ruoli } = useProfilo();

  if (!consentito || !profilo || !condominio) return null;

  if (!ruoli.has('ADMIN')) {
    return (
      <View style={styles.pagina}>
        <PageHeader
          title="Inviti residenti e personale"
          subtitle="Gestisci gli inviti inviati a condòmini e portieri per accedere all'app."
        />
        <NonAutorizzato />
      </View>
    );
  }

  return <AdminInvitiContenuto />;
}

function AdminInvitiContenuto() {
  const { condominio } = useProfilo();
  const { breakpoint } = useBreakpoint();
  const toast = useToast();

  const [inviti, setInviti] = useState<RigaInvitoAdminView[]>([]);
  const [caricamento, setCaricamento] = useState(true);
  const [errore, setErrore] = useState(false);

  // Filtri e ricerca
  const [filtroStato, setFiltroStato] = useState<string>('tutti');
  const [filtroRicerca, setFiltroRicerca] = useState<string>('');

  // Modale "Aggiungi nuovo condòmino" (UC-07): ruoli Condòmino e/o Portiere
  const [modaleNuovoInvitoAperta, setModaleNuovoInvitoAperta] = useState(false);

  // Revoca invito (ConfirmDialog)
  const [invitoDaRevocare, setInvitoDaRevocare] = useState<RigaInvitoAdminView | null>(null);

  // Modale dettaglio e modifica ruolo (si apre cliccando la riga)
  const [invitoAzioni, setInvitoAzioni] = useState<RigaInvitoAdminView | null>(null);
  const [inModificaRuolo, setInModificaRuolo] = useState(false);
  const [editCondomino, setEditCondomino] = useState(true);
  const [editPortiere, setEditPortiere] = useState(false);
  const [erroreRuolo, setErroreRuolo] = useState<string | null>(null);
  const [salvataggioRuolo, setSalvataggioRuolo] = useState(false);

  // Sollecito / Rinnovo in corso
  const [azioneInCorsoId, setAzioneInCorsoId] = useState<string | null>(null);

  const caricaDati = useCallback(async (): Promise<RigaInvitoAdminView[]> => {
    if (!condominio?.id) {
      setCaricamento(false);
      return [];
    }
    setCaricamento(true);
    setErrore(false);
    try {
      const listaInviti = await services.invitiAdmin.list(condominio.id);
      setInvitoListSafe(listaInviti);
      return listaInviti;
    } catch (err) {
      console.error('Errore durante il caricamento degli inviti:', err);
      setErrore(true);
      return [];
    } finally {
      setCaricamento(false);
    }
  }, [condominio?.id]);

  const setInvitoListSafe = (lista: RigaInvitoAdminView[]) => {
    setInviti(lista);
  };

  useEffect(() => {
    void caricaDati();
  }, [caricaDati]);

  const apriDettaglioInvito = (riga: RigaInvitoAdminView) => {
    setInvitoAzioni(riga);
    setInModificaRuolo(false);
    setErroreRuolo(null);
  };

  const chiudiDettaglioInvito = () => {
    if (salvataggioRuolo) return;
    setInvitoAzioni(null);
    setInModificaRuolo(false);
    setErroreRuolo(null);
  };

  const apriModificaRuolo = () => {
    if (!invitoAzioni) return;
    const flags = flagsDaRuoloInvito(invitoAzioni.ruoloCodice, invitoAzioni.flagPortiere);
    setEditCondomino(flags.condomino);
    setEditPortiere(flags.portiere);
    setErroreRuolo(null);
    setInModificaRuolo(true);
  };

  const salvaModificaRuolo = async () => {
    if (!invitoAzioni || !condominio?.id) return;
    if (!editCondomino && !editPortiere) {
      setErroreRuolo('Seleziona almeno un ruolo: Condòmino e/o Portiere.');
      return;
    }

    setSalvataggioRuolo(true);
    setErroreRuolo(null);
    try {
      const esito = await services.invitiAdmin.aggiornaRuolo({
        token: invitoAzioni.token,
        condominioId: condominio.id,
        email: invitoAzioni.email,
        stato: invitoAzioni.stato,
        utenteId: invitoAzioni.utenteId,
        unitaId: invitoAzioni.unitaId,
        ruoloCondomino: editCondomino,
        ruoloPortiere: editPortiere,
      });

      const listaAggiornata = await caricaDati();
      const targetAggiornato =
        listaAggiornata.find((r) => r.token === invitoAzioni.token) ??
        listaAggiornata.find(
          (r) => r.email.trim().toLowerCase() === invitoAzioni.email.trim().toLowerCase(),
        );

      if (targetAggiornato) {
        setInvitoAzioni(targetAggiornato);
      } else {
        setInvitoAzioni((prev) =>
          prev
            ? {
                ...prev,
                ruoloCodice: esito.ruoloCodice,
                flagPortiere: esito.flagPortiere,
                ruoloEtichetta: esito.ruoloEtichetta,
              }
            : null,
        );
      }

      setInModificaRuolo(false);
      toast.show({
        tone: 'success',
        message: 'Ruolo aggiornato con successo.',
      });
    } catch (err: unknown) {
      console.error('Errore durante aggiornamento ruolo:', err);
      setErroreRuolo(
        err instanceof Error
          ? err.message
          : 'Non è stato possibile aggiornare il ruolo. Riprova.',
      );
    } finally {
      setSalvataggioRuolo(false);
    }
  };

  const statistiche = useMemo(() => calcolaStatisticheInviti(inviti), [inviti]);

  const invitiFiltrati = useMemo(() => {
    return filtraInviti(inviti, { stato: filtroStato, ricerca: filtroRicerca });
  }, [inviti, filtroStato, filtroRicerca]);

  const apriModaleNuovoInvito = () => setModaleNuovoInvitoAperta(true);

  const gestisciSollecita = async (invito: RigaInvitoAdminView) => {
    const azioneKey = `${invito.token}-sollecita`;
    setAzioneInCorsoId(azioneKey);
    try {
      await services.invitiAdmin.sollecita({
        token: invito.token,
        email: invito.email,
        ruolo: invito.ruoloCodice,
        condominioId: condominio!.id,
        unitaId: invito.unitaId,
        flagPortiere: invito.flagPortiere,
      });

      toast.show({
        tone: 'success',
        message: 'Sollecito inviato con successo. Scadenza prorogata di 7 giorni.',
      });
      await caricaDati();
    } catch (err) {
      console.error('Errore durante il sollecito:', err);
      toast.show({
        tone: 'error',
        message: 'Non è stato possibile sollecitare l’invito. Controlla la connessione e riprova.',
      });
    } finally {
      setAzioneInCorsoId(null);
    }
  };

  const gestisciRinnova = async (invito: RigaInvitoAdminView) => {
    const azioneKey = `${invito.token}-rinnova`;
    setAzioneInCorsoId(azioneKey);
    try {
      await services.invitiAdmin.rinnova(invito.token, {
        email: invito.email,
        ruolo: invito.ruoloCodice,
        condominioId: condominio!.id,
        unitaId: invito.unitaId,
        flagPortiere: invito.flagPortiere,
      });

      toast.show({
        tone: 'success',
        message: 'Invito rinnovato con successo per altri 7 giorni.',
      });
      await caricaDati();
    } catch (err) {
      console.error('Errore durante il rinnovo:', err);
      toast.show({
        tone: 'error',
        message: 'Non è stato possibile rinnovare l’invito. Controlla la connessione e riprova.',
      });
    } finally {
      setAzioneInCorsoId(null);
    }
  };

  const confermaRevoca = async () => {
    if (!invitoDaRevocare) return;
    try {
      await services.invitiAdmin.revoca(invitoDaRevocare.token);
      toast.show({
        tone: 'success',
        message: 'Invito revocato con successo.',
      });
      setInvitoDaRevocare(null);
      await caricaDati();
    } catch (err) {
      console.error('Errore durante la revoca:', err);
      toast.show({
        tone: 'error',
        message: 'Non è stato possibile revocare l’invito. Riprova.',
      });
      throw err;
    }
  };

  const colonne: readonly DataColumn<RigaInvitoAdminView>[] = useMemo(
    () => [
      {
        key: 'email',
        header: 'Destinatario',
        cell: (r) => (
          <Text
            style={styles.testoEmail}
            numberOfLines={1}
            ellipsizeMode="middle"
            // Tooltip nativo del browser: al passaggio del mouse mostra l'email intera.
            {...(Platform.OS === 'web' ? ({ title: r.email } as object) : {})}
          >
            {r.email}
          </Text>
        ),
        mobile: 'title',
        weight: 3,
        minWidth: 210,
      },
      {
        key: 'ruolo',
        header: 'Ruolo',
        cell: (r) => (
          <Badge
            status={r.ruoloCodice === 'PORTIERE' && !r.flagPortiere ? 'neutral' : 'info'}
            label={r.ruoloEtichetta}
          />
        ),
        mobileLabel: 'Ruolo',
        minWidth: 190,
      },
      {
        key: 'unita',
        header: 'Unità associata',
        cell: (r) => (
          <Text style={[styles.testoSecondario, r.unitaId ? undefined : styles.testoMuted]}>
            {r.unitaEtichetta}
          </Text>
        ),
        mobileLabel: 'Unità',
        minWidth: 130,
      },
      {
        key: 'dataInvio',
        header: 'Data invio',
        cell: (r) => <Text style={styles.testoData}>{r.dataInvioTesto}</Text>,
        mobileLabel: 'Data invio',
        minWidth: 95,
      },
      {
        key: 'scadenza',
        header: 'Scadenza / Accettazione',
        cell: (r) => <Text style={styles.testoData}>{r.scadenzaRelativa}</Text>,
        mobileLabel: 'Scadenza / Accettazione',
        minWidth: 135,
      },
      {
        key: 'stato',
        header: 'Stato',
        cell: (r) => <Badge status={r.statoBadge} iconOnly />,
        mobile: 'status',
        minWidth: 80,
      },
    ],
    [],
  );

  const erroreScheda = errore ? { message: 'Errore caricamento', onRetry: caricaDati } : undefined;
  const haFiltriAttivi = filtroStato !== 'tutti' || filtroRicerca.trim() !== '';

  return (
    <View style={styles.pagina}>
      <PageHeader
        title="Inviti residenti e personale"
        subtitle="Gestisci gli inviti inviati a condòmini e portieri per accedere all'app."
        breadcrumbs={[
          { label: 'Home' },
          { label: 'Inviti' },
        ]}
        action={{
          label: 'Aggiungi nuovo condòmino',
          icon: 'mail-plus',
          onPress: apriModaleNuovoInvito,
        }}
      />

      {/* 3 StatCard Ufficiali */}
      <View style={styles.schede}>
        <View style={styles.scheda}>
          <StatCard
            icon="mail"
            tile="blue"
            title="Inviti in attesa"
            value={caricamento ? '' : String(statistiche.inAttesa)}
            description="In attesa di primo accesso"
            loading={caricamento}
            error={erroreScheda}
          />
        </View>
        <View style={styles.scheda}>
          <StatCard
            icon="check-circle-2"
            tile="teal"
            title="Accettati questo mese"
            value={caricamento ? '' : String(statistiche.accettatiMese)}
            description="Convertiti con successo"
            loading={caricamento}
            error={erroreScheda}
          />
        </View>
        <View style={styles.scheda}>
          <StatCard
            icon="clock"
            tile="navy"
            title="Inviti scaduti"
            value={caricamento ? '' : String(statistiche.scaduti)}
            description="Non confermati oltre 7 giorni"
            status={!caricamento && statistiche.scaduti > 0 ? 'scaduto' : undefined}
            loading={caricamento}
            error={erroreScheda}
          />
        </View>
      </View>

      {/* Barra di controllo e Tabella */}
      <Card>
        <ResponsiveDataView
          label="Elenco degli inviti del condominio"
          columns={colonne}
          rows={invitiFiltrati}
          getRowKey={(r) => r.token}
          getRowLabel={(r) => `${r.email}, ruolo ${r.ruoloEtichetta}, stato ${r.stato}`}
          onRowPress={apriDettaglioInvito}
          loading={caricamento}
          error={
            errore
              ? {
                  title: 'Non è stato possibile caricare gli inviti',
                  description: 'Controlla la connessione internet e riprova.',
                }
              : false
          }
          onRetry={caricaDati}
          empty={{
            icon: 'mail',
            title: haFiltriAttivi ? 'Nessun invito trovato' : 'Nessun invito inviato',
            description: haFiltriAttivi
              ? 'Nessun invito corrisponde alla ricerca o ai filtri selezionati. Cancella la ricerca o premi "Azzera filtri".'
              : 'Non hai ancora inviato inviti per questo condominio. Premi "Aggiungi nuovo condòmino" per abilitare un residente o un portiere.',
            action: haFiltriAttivi
              ? {
                  label: 'Azzera filtri',
                  onPress: () => {
                    setFiltroStato('tutti');
                    setFiltroRicerca('');
                  },
                }
              : {
                  label: 'Aggiungi nuovo condòmino',
                  onPress: apriModaleNuovoInvito,
                },
          }}
          filters={
            <View style={styles.filtri}>
              <SearchBar
                value={filtroRicerca}
                onChangeText={setFiltroRicerca}
                label="Cerca invito"
                placeholder="Cerca per email, interno o palazzo…"
                showLabel
              />
              <FilterChips
                label="Filtra per stato"
                allLabel="Tutti gli inviti"
                options={OPZIONI_STATO}
                value={filtroStato === 'tutti' || !filtroStato ? [] : [filtroStato]}
                onChange={(valori) => setFiltroStato(valori[0] || 'tutti')}
              />
              {!caricamento && (
                <View role="status" aria-live="polite" aria-atomic>
                  <Text style={[textStyle('secondary', breakpoint), styles.conteggio]}>
                    {invitiFiltrati.length === inviti.length
                      ? inviti.length === 1
                        ? 'C’è 1 invito.'
                        : `Ci sono ${inviti.length} inviti.`
                      : `${invitiFiltrati.length === 1 ? '1 invito' : `${invitiFiltrati.length} inviti`} su ${inviti.length}.`}
                  </Text>
                </View>
              )}
            </View>
          }
        />
      </Card>

      {/* Modale dettaglio utente/invito — con modifica ruolo tramite icona matita accanto a Chiudi */}
      <Modal
        visible={!!invitoAzioni}
        onClose={chiudiDettaglioInvito}
        dismissible={!salvataggioRuolo}
        title={
          inModificaRuolo
            ? 'Modifica ruolo'
            : invitoAzioni?.stato === 'ACCETTATO'
              ? 'Dettaglio utente'
              : 'Dettaglio invito'
        }
        description={
          invitoAzioni
            ? invitoAzioni.nomeCognome
              ? `${invitoAzioni.nomeCognome} · ${invitoAzioni.email}`
              : invitoAzioni.email
            : undefined
        }
        actions={
          <ModalActions>
            {inModificaRuolo ? (
              <>
                <Button
                  variant="secondary"
                  label="Annulla"
                  disabled={salvataggioRuolo}
                  onPress={() => {
                    setInModificaRuolo(false);
                    setErroreRuolo(null);
                  }}
                />
                <Button
                  variant="primary"
                  label="Salva modifiche"
                  loading={salvataggioRuolo}
                  onPress={() => void salvaModificaRuolo()}
                />
              </>
            ) : (
              <>
                <Button
                  variant="secondary"
                  label="Chiudi"
                  onPress={chiudiDettaglioInvito}
                  disabled={!!azioneInCorsoId}
                />
                {invitoAzioni && invitoAzioni.ruoloCodice !== 'ADMIN' ? (
                  <Button
                    variant="primary"
                    label="Modifica"
                    icon="pencil"
                    onPress={apriModificaRuolo}
                    disabled={!!azioneInCorsoId}
                  />
                ) : null}
              </>
            )}
          </ModalActions>
        }
      >
        {invitoAzioni ? (
          inModificaRuolo ? (
            <View style={styles.azioniModale}>
              {erroreRuolo ? <Alert tone="error" message={erroreRuolo} /> : null}

              <RuoliResidenteCheckboxes
                condomino={editCondomino}
                portiere={editPortiere}
                onChangeCondomino={(v) => {
                  setEditCondomino(v);
                  if (erroreRuolo) setErroreRuolo(null);
                }}
                onChangePortiere={(v) => {
                  setEditPortiere(v);
                  if (erroreRuolo) setErroreRuolo(null);
                }}
                disabled={salvataggioRuolo}
              />

              {!editCondomino && editPortiere && invitoAzioni.unitaId ? (
                <Text style={[textStyle('secondary', breakpoint), styles.testoMuted]}>
                  Passando a solo Portiere verrà chiuso il collegamento residente all’unità associata in questo condominio.
                </Text>
              ) : null}

              {editCondomino && !invitoAzioni.unitaId ? (
                <Text style={[textStyle('secondary', breakpoint), styles.testoMuted]}>
                  Nessuna unità associata al momento: potrai collegarla in seguito dalla sezione Struttura.
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.azioniModale}>
              {invitoAzioni.nomeCognome ? (
                <View style={styles.rigaDettaglioModale}>
                  <Text style={styles.testoSecondario}>Utente</Text>
                  <Text style={styles.testoValore}>{invitoAzioni.nomeCognome}</Text>
                </View>
              ) : null}
              <View style={styles.rigaDettaglioModale}>
                <Text style={styles.testoSecondario}>Ruolo</Text>
                <Badge
                  status={
                    invitoAzioni.ruoloCodice === 'PORTIERE' && !invitoAzioni.flagPortiere
                      ? 'neutral'
                      : 'info'
                  }
                  label={invitoAzioni.ruoloEtichetta}
                />
              </View>
              <View style={styles.rigaDettaglioModale}>
                <Text style={styles.testoSecondario}>Unità associata</Text>
                <Text style={styles.testoSecondario}>{invitoAzioni.unitaEtichetta}</Text>
              </View>
              <View style={styles.rigaDettaglioModale}>
                <Text style={styles.testoSecondario}>Stato</Text>
                <Badge status={invitoAzioni.statoBadge} />
              </View>

              {invitoAzioni.stato === 'IN_ATTESA' ? (
                <>
                  <Button
                    fullWidth
                    variant="secondary"
                    label="Sollecita"
                    icon="refresh-cw"
                    loading={azioneInCorsoId === `${invitoAzioni.token}-sollecita`}
                    disabled={!!azioneInCorsoId}
                    onPress={() => {
                      const inv = invitoAzioni;
                      chiudiDettaglioInvito();
                      void gestisciSollecita(inv);
                    }}
                  />
                  <Button
                    fullWidth
                    variant="destructive"
                    label="Revoca"
                    icon="trash-2"
                    disabled={!!azioneInCorsoId}
                    onPress={() => {
                      const inv = invitoAzioni;
                      chiudiDettaglioInvito();
                      setInvitoDaRevocare(inv);
                    }}
                  />
                </>
              ) : invitoAzioni.stato === 'SCADUTO' ? (
                <Button
                  fullWidth
                  variant="secondary"
                  label="Rinnova invito"
                  icon="refresh-cw"
                  loading={azioneInCorsoId === `${invitoAzioni.token}-rinnova`}
                  disabled={!!azioneInCorsoId}
                  onPress={() => {
                    const inv = invitoAzioni;
                    chiudiDettaglioInvito();
                    void gestisciRinnova(inv);
                  }}
                />
              ) : null}
            </View>
          )
        ) : null}
      </Modal>

      {/* ConfirmDialog Revoca Invito */}
      <ConfirmDialog
        visible={!!invitoDaRevocare}
        title="Revocare questo invito?"
        description={`L’invito inviato a "${invitoDaRevocare?.email}" verrà revocato immediatamente e il link di attivazione associato non sarà più utilizzabile.`}
        confirmLabel="Revoca invito"
        confirmLoadingLabel="Revoca in corso…"
        cancelLabel="Annulla"
        destructive
        onConfirm={confermaRevoca}
        onCancel={() => setInvitoDaRevocare(null)}
      />

      {condominio ? (
        <NuovoCondominoModal
          visible={modaleNuovoInvitoAperta}
          condominioId={condominio.id}
          onClose={() => setModaleNuovoInvitoAperta(false)}
          onSuccess={() => void caricaDati()}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pagina: {
    alignSelf: 'stretch',
    gap: space[6],
  },
  schede: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[4],
  },
  scheda: {
    flex: 1,
    minWidth: 200,
  },
  filtri: {
    gap: space[3],
  },
  conteggio: {
    color: colors.text.secondary,
  },
  testoEmail: {
    color: colors.text.primary,
    fontWeight: '600',
    flexShrink: 1,
    paddingRight: space[2],
  },
  testoSecondario: {
    color: colors.text.primary,
  },
  testoValore: {
    color: colors.text.primary,
    fontWeight: '600',
  },
  testoData: {
    color: colors.text.secondary,
  },
  testoMuted: {
    color: colors.text.muted,
  },
  azioniModale: {
    gap: space[3],
  },
  rigaDettaglioModale: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
});
