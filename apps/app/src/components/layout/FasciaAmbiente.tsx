import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { space } from '@iocondo/ui';

/** Ambiente della build: EXPO_PUBLIC_APP_ENV = production | preview | development (default production). */
export const AMBIENTE_APP = (process.env.EXPO_PUBLIC_APP_ENV ?? 'production').toLowerCase();

/**
 * Versione dell'app: quella di app.json ("expo.version"). Si può sovrascrivere per build con
 * EXPO_PUBLIC_APP_VERSION (es. numero di build o commit impostati dal deploy).
 */
export const VERSIONE_APP =
  process.env.EXPO_PUBLIC_APP_VERSION?.trim() || Constants.expoConfig?.version || '';

/**
 * Numero di build: lo imposta il deploy (vercel.json) con il commit da cui è stata costruita l'app
 * (primi 7 caratteri). In locale non c'è e la fascia mostra solo la versione.
 */
export const BUILD_APP = process.env.EXPO_PUBLIC_APP_BUILD?.trim() || '';

const ETICHETTE: Record<string, string> = {
  preview: 'Ambiente di preview · dati di test',
  development: 'Ambiente di sviluppo · dati di test',
};

/** Fascia in cima alle pagine pubbliche, solo fuori dalla produzione. */
export function FasciaAmbiente() {
  if (AMBIENTE_APP === 'production') return null;
  const base = ETICHETTE[AMBIENTE_APP] ?? `Ambiente: ${AMBIENTE_APP}`;
  const versione = [VERSIONE_APP && `versione ${VERSIONE_APP}`, BUILD_APP && `build ${BUILD_APP}`].filter(Boolean).join(' · ');
  const testo = versione ? `${base} · ${versione}` : base;
  return (
    <View style={styles.fascia} accessibilityRole="alert" accessibilityLabel={testo}>
      <Text style={styles.testo}>{testo.toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fascia: { backgroundColor: '#C2410C', paddingVertical: space[2], paddingHorizontal: space[4], alignItems: 'center' },
  testo: { color: '#FFFFFF', fontWeight: '700', fontSize: 13, letterSpacing: 0.5, textAlign: 'center' },
});
