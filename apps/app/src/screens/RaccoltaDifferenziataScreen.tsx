import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { IRaccoltaDifferenziata } from '@iocondo/shared-types';
import { contestoGiorniRaccolta, turniDelGiorno } from '@iocondo/data';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
  NonAutorizzato,
  PageHeader,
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
 * evidenza immediata in due card affiancate per Oggi e Domani e griglia settimanale di 7 schede giorno.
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

  const turniOggi = useMemo(
    () => turniDelGiorno(turni, contesto.oggi),
    [turni, contesto.oggi],
  );
  const turniDomani = useMemo(
    () => turniDelGiorno(turni, contesto.domani),
    [turni, contesto.domani],
  );

  const schedeInEvidenza = [
    {
      chiave: 'oggi',
      giorno: contesto.nomeOggi,
      badge: 'Oggi',
      badgeStatus: 'in-corso' as const,
      isOggi: true,
      lista: turniOggi,
    },
    {
      chiave: 'domani',
      giorno: contesto.nomeDomani,
      badge: 'Domani',
      badgeStatus: 'info' as const,
      isOggi: false,
      lista: turniDomani,
    },
  ];

  return (
    <View style={styles.pagina}>
      <PageHeader
        title="Raccolta differenziata"
        subtitle={condominio ? `Turni di esposizione per ${condominio.nome}.` : undefined}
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
          {/* Oggi e Domani in evidenza dentro due Card affiancate della stessa altezza */}
          <View style={[styles.oggiDomani, isMobile && styles.oggiDomaniMobile]}>
            {schedeInEvidenza.map((item) => (
              <Card
                key={item.chiave}
                style={[styles.oggiDomaniCard, isMobile && styles.oggiDomaniCardMobile]}
              >
                <View style={styles.riquadroHeader}>
                  <View style={styles.riquadroTitoloWrap}>
                    <View
                      style={[
                        styles.riquadroIcona,
                        item.isOggi ? styles.riquadroIconaOggi : styles.riquadroIconaDomani,
                      ]}
                    >
                      <Icon
                        name="calendar-days"
                        size="action"
                        color={item.isOggi ? colors.tile.teal.foreground : colors.tile.blue.foreground}
                      />
                    </View>
                    <Text
                      accessibilityRole="header"
                      aria-level={2}
                      style={[textStyle('h3', breakpoint), styles.testoPrimario]}
                    >
                      {item.giorno}
                    </Text>
                  </View>
                  <Badge status={item.badgeStatus} label={item.badge} />
                </View>

                {item.lista.length === 0 ? (
                  <Text style={[textStyle('body', breakpoint), styles.testoMuted]}>
                    Nessun ritiro previsto.
                  </Text>
                ) : (
                  <View style={styles.listaBidoni}>
                    {item.lista.map((t) => (
                      <Bidone key={t.id} turno={t} grande />
                    ))}
                  </View>
                )}
              </Card>
            ))}
          </View>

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
  oggiDomani: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: space[4],
  },
  oggiDomaniMobile: {
    flexDirection: 'column',
  },
  oggiDomaniCard: {
    flex: 1,
    minWidth: 0,
  },
  oggiDomaniCardMobile: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    alignSelf: 'stretch',
  },
  riquadroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space[2],
  },
  riquadroTitoloWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    flexShrink: 1,
  },
  riquadroIcona: {
    width: space[10],
    height: space[10],
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  riquadroIconaOggi: {
    backgroundColor: colors.tile.teal.background,
  },
  riquadroIconaDomani: {
    backgroundColor: colors.tile.blue.background,
  },
  listaBidoni: {
    gap: space[3],
  },
  settimanaSezione: {
    gap: space[4],
  },
  testoPrimario: {
    color: colors.text.primary,
  },
  testoMuted: {
    color: colors.text.muted,
  },
});
