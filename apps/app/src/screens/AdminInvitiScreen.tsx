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
  type RigaInvitoAdminView,
} from '@iocondo/data';
import {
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

  // Modale azioni invito (si apre cliccando la riga)
  const [invitoAzioni, setInvitoAzioni] = useState<RigaInvitoAdminView | null>(null);

  // Sollecito / Rinnovo in corso
  const [azioneInCorsoId, setAzioneInCorsoId] = useState<string | null>(null);

  const caricaDati = useCallback(async () => {
    if (!condominio?.id) {
      setCaricamento(false);
      return;
    }
    setCaricamento(true);
    setErrore(false);
    try {
      const listaInviti = await services.invitiAdmin.list(condominio.id);
      setInviti(listaInviti);
    } catch (err) {
      console.error('Errore durante il caricamento degli inviti:', err);
      setErrore(true);
    } finally {
      setCaricamento(false);
    }
  }, [condominio?.id]);

  useEffect(() => {
    caricaDati();
  }, [caricaDati]);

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
        header: 'Ruolo proposto',
        cell: (r) => (
          <Badge
            status={r.ruoloCodice === 'PORTIERE' ? 'neutral' : 'info'}
            label={r.ruoloEtichetta}
          />
        ),
        mobileLabel: 'Ruolo proposto',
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
          onRowPress={(r) => setInvitoAzioni(r)}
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

      {/* Modale "Azioni invito" — si apre cliccando una riga dell'elenco */}
      <Modal
        visible={!!invitoAzioni}
        onClose={() => setInvitoAzioni(null)}
        title="Azioni invito"
        description={invitoAzioni ? invitoAzioni.email : undefined}
        actions={
          <ModalActions>
            <Button variant="secondary" label="Chiudi" onPress={() => setInvitoAzioni(null)} />
          </ModalActions>
        }
      >
        {invitoAzioni ? (
          <View style={styles.azioniModale}>
            <View style={styles.rigaDettaglioModale}>
              <Text style={styles.testoSecondario}>Ruolo proposto</Text>
              <Badge
                status={invitoAzioni.ruoloCodice === 'PORTIERE' ? 'neutral' : 'info'}
                label={invitoAzioni.ruoloEtichetta}
              />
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
                    setInvitoAzioni(null);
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
                    setInvitoAzioni(null);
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
                  setInvitoAzioni(null);
                  void gestisciRinnova(inv);
                }}
              />
            ) : (
              <Text style={styles.testoMuted}>
                Nessuna azione disponibile per questo invito.
              </Text>
            )}
          </View>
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
