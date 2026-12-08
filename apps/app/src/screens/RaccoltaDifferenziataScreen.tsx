import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AppState, type AppStateStatus, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { IRaccoltaDifferenziata } from '@iocondo/shared-types';
import { contestoGiorniRaccolta, turniDelGiorno } from '@iocondo/data';
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  NonAutorizzato,
  PageHeader,
  borderWidths,
  colors,
  radii,
  space,
  textStyle,
  useBreakpoint,
} from '@iocondo/ui';
import { useAccessoConsentito } from '@/components/layout/GuardiaVista';
import { useProfilo } from '@/context/ProfiloContext';
import { Bidone, SettimanaRaccolta } from '@/components/raccolta/SettimanaRaccolta';
import { useBlocco } from '@/hooks/useBlocco';
import { services } from '@/services';

/**
 * Pagina "Raccolta differenziata" per Condòmino e Portiere (`/raccolta-differenziata`):
 * in alto il riquadro "Stasera porta fuori:" per il ritiro di domani (senza note fisse sul luogo),
 * sotto il calendario fisso da Lunedì a Domenica con Oggi evidenziato.
 */
export function RaccoltaDifferenziataScreen() {
  const consentito = useAccessoConsentito();
  const { profilo, condominio, ruoli } = useProfilo();

  if (!consentito || !profilo || !condominio) return null;

  if (!ruoli.has('CONDOMINO') && !ruoli.has('PORTIERE')) {
    return (
      <View style={styles.pagina}>
        <PageHeader
          title="Raccolta differenziata"
          subtitle="Calendario settimanale dei ritiri condominiali."
        />
        <NonAutorizzato />
      </View>
    );
  }

  return <RaccoltaDifferenziataContenuto />;
}

function RaccoltaDifferenziataContenuto() {
  const { profilo, condominio } = useProfilo();
  const { breakpoint, isMobile } = useBreakpoint();

  const utenteId = profilo?.id ?? '';
  const condominioId = condominio?.id ?? '';
  const chiave = `${utenteId}|${condominioId}`;

  const { blocco, ricarica } = useBlocco(
    () => services.raccoltaDifferenziata.elenco(condominioId),
    chiave,
  );

  const primoFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (primoFocus.current) {
        primoFocus.current = false;
        return;
      }
      ricarica();
    }, [ricarica]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (stato: AppStateStatus) => {
      if (stato === 'active') ricarica();
    });
    return () => sub.remove();
  }, [ricarica]);

  const turni: readonly IRaccoltaDifferenziata[] = useMemo(
    () => (blocco.stato === 'pronto' ? blocco.dati : []),
    [blocco],
  );

  const adesso = useMemo(() => new Date(), []);
  const contesto = useMemo(() => contestoGiorniRaccolta(adesso), [adesso]);

  const turniDomani = useMemo(
    () => turniDelGiorno(turni, contesto.domani),
    [turni, contesto.domani],
  );

  return (
    <View style={styles.pagina}>
      <PageHeader
        title="Raccolta differenziata"
        subtitle={condominio ? `Calendario settimanale per ${condominio.nome}.` : undefined}
      />

      {blocco.stato === 'caricamento' ? (
        <LoadingState message="Caricamento del calendario di raccolta…" />
      ) : null}

      {blocco.stato === 'errore' ? <ErrorState onRetry={ricarica} /> : null}

      {blocco.stato === 'pronto' && turni.length === 0 ? (
        <EmptyState
          icon="calendar-days"
          title="Nessun turno configurato"
          description="L'amministratore non ha ancora inserito il calendario della raccolta differenziata per questo condominio."
        />
      ) : null}

      {blocco.stato === 'pronto' && turni.length > 0 ? (
        <View style={styles.contenuto}>
          <Card style={[styles.heroCard, isMobile && styles.heroCardMobile]}>
            <View style={styles.heroTesta}>
              <Text
                accessibilityRole="header"
                aria-level={2}
                style={[textStyle('h3', breakpoint), styles.heroTitolo]}
              >
                Stasera porta fuori:
              </Text>
              <Text style={[textStyle('secondary', breakpoint), styles.testoSecondario]}>
                Ritiro di domani, {contesto.nomeDomani.toLowerCase()}
              </Text>
            </View>

            {turniDomani.length === 0 ? (
              <View style={styles.vuotoDomani}>
                <Text style={[textStyle('h2', breakpoint), styles.testoPrimario]}>Niente</Text>
                <Text style={[textStyle('body', breakpoint), styles.testoSecondario]}>
                  Domani non passa nessuno.
                </Text>
              </View>
            ) : (
              <View style={styles.listaBidoni}>
                {turniDomani.map((t) => (
                  <Bidone key={t.id} turno={t} grande />
                ))}
              </View>
            )}
          </Card>

          <View style={styles.settimanaSezione}>
            <Text
              accessibilityRole="header"
              aria-level={2}
              style={[textStyle('h3', breakpoint), styles.testoPrimario]}
            >
              Calendario settimanale
            </Text>
            <SettimanaRaccolta turni={turni} oggi={contesto.oggi} daLunedi />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pagina: {
    flex: 1,
    gap: space[6],
  },
  contenuto: {
    gap: space[6],
  },
  heroCard: {
    borderWidth: borderWidths.thin * 2,
    borderColor: colors.borderStrong,
    borderRadius: radii.modal,
    padding: space[6],
    gap: space[4],
  },
  heroCardMobile: {
    padding: space[4],
  },
  heroTesta: {
    gap: space[1],
  },
  heroTitolo: {
    color: colors.brand.navy,
  },
  vuotoDomani: {
    gap: space[1],
  },
  listaBidoni: {
    gap: space[3],
  },
  settimanaSezione: {
    gap: space[3],
  },
  testoPrimario: {
    color: colors.text.primary,
  },
  testoSecondario: {
    color: colors.text.secondary,
  },
});
