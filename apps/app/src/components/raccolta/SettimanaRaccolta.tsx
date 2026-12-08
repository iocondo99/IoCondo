import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type PressableStateCallbackType } from 'react-native';
import type { IRaccoltaDifferenziata } from '@iocondo/shared-types';
import { GIORNI_SETTIMANA, metadatiTipoRifiuto, type CategoriaRifiuto, type GiornoSettimana } from '@iocondo/data';
import { Badge, Icon, borderWidths, colors, focusRing, layout, radii, space, textStyle, touchTarget, useBreakpoint } from '@iocondo/ui';

type WebPressState = PressableStateCallbackType & { focused?: boolean; hovered?: boolean };

/**
 * Colori dei contenitori, come li si riconosce sotto casa. Sfondo tenue e testo scuro
 * (contrasto >= 4,5:1); la striscia a sinistra porta il colore pieno del bidone.
 */
export const COLORI_BIDONE: Record<CategoriaRifiuto, { pieno: string; sfondo: string; testo: string }> = {
  organico: { pieno: '#7A4E2D', sfondo: '#F3EAE2', testo: '#4A2E19' },
  carta: { pieno: '#1D5FA8', sfondo: '#E6EEF8', testo: '#163F6E' },
  plastica: { pieno: '#D4A20A', sfondo: '#FBF3D6', testo: '#5C4600' },
  vetro: { pieno: '#2F7D3A', sfondo: '#E5F2E7', testo: '#1E4F25' },
  sfalci: { pieno: '#5E8C2A', sfondo: '#EEF5E3', testo: '#3A5A16' },
  indifferenziato: { pieno: '#5B6470', sfondo: '#ECEEF1', testo: '#343B44' },
  altro: { pieno: '#7B6AA8', sfondo: '#EFECF6', testo: '#463A6E' },
};

export function coloreBidone(tipo: string) {
  return COLORI_BIDONE[metadatiTipoRifiuto(tipo).categoria];
}

/**
 * I sette giorni della settimana. `daOggi`: si parte da oggi; altrimenti da lunedì a domenica.
 * In entrambi i casi oggi e domani restano segnalati.
 */
export function settimanaDaOggi(oggi: GiornoSettimana, daOggi = true) {
  const domani = ((oggi % 7) + 1) as GiornoSettimana;
  return Array.from({ length: 7 }, (_, i) => {
    const numero = (daOggi ? ((oggi - 1 + i) % 7) + 1 : i + 1) as GiornoSettimana;
    const info = GIORNI_SETTIMANA.find((g) => g.numero === numero)!;
    return { ...info, relativo: numero === oggi ? 'Oggi' : numero === domani ? 'Domani' : null };
  });
}

/** Un bidone: colore, icona, nome, eventuale nota oraria e indicatore di modifica se interattivo. */
export function Bidone({
  turno,
  grande = false,
  onPress,
}: {
  turno: IRaccoltaDifferenziata;
  grande?: boolean;
  onPress?: () => void;
}) {
  const { breakpoint } = useBreakpoint();
  const c = coloreBidone(turno.tipo_rifiuto);
  const meta = metadatiTipoRifiuto(turno.tipo_rifiuto);
  const contenuto = (
    <>
      <View style={styles.bidoneTesta}>
        <View style={styles.bidoneTitoloWrap}>
          <Icon name={meta.icona} size={grande ? 'action' : 'indicator'} color={c.testo} />
          <Text style={[textStyle(grande ? 'h4' : 'label', breakpoint), styles.bidoneNome, { color: c.testo }]}>
            {turno.tipo_rifiuto}
          </Text>
        </View>
        {onPress ? <Icon name="pencil" size="indicator" color={c.testo} /> : null}
      </View>
      {turno.note?.trim() ? (
        <View style={styles.bidoneNotaRiga}>
          <Icon name="clock" size="indicator" color={c.testo} />
          <Text style={[textStyle(grande ? 'body' : 'support', breakpoint), styles.bidoneNotaTesto, { color: c.testo }]}>
            {turno.note}
          </Text>
        </View>
      ) : null}
    </>
  );
  const stileBase = [
    styles.bidone,
    grande && styles.bidoneGrande,
    { backgroundColor: c.sfondo, borderLeftColor: c.pieno },
  ];
  if (!onPress) return <View style={stileBase}>{contenuto}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${turno.tipo_rifiuto}${turno.note ? `. ${turno.note}` : ''}`}
      accessibilityHint="Apre il turno per modificarlo o eliminarlo"
      onPress={onPress}
      style={(state) => {
        const s = state as WebPressState;
        return [
          ...stileBase,
          styles.premibile,
          (s.hovered || s.pressed) && styles.bidonePremuto,
          s.focused && focusStyleWeb,
        ];
      }}
    >
      {contenuto}
    </Pressable>
  );
}

/**
 * Griglia dei 7 giorni della settimana: 4 + 3 schede bianche su desktop, 2 colonne su tablet
 * e 1 colonna su smartphone. Evidenzia Oggi e Domani e consente l'aggiunta rapida su ogni giorno.
 */
export function SettimanaRaccolta({
  turni,
  oggi,
  onPressTurno,
  onAggiungi,
  daLunedi = false,
}: {
  turni: readonly IRaccoltaDifferenziata[];
  oggi: GiornoSettimana;
  /** Settimana fissa da lunedì a domenica invece che a partire da oggi. */
  daLunedi?: boolean;
  onPressTurno?: (t: IRaccoltaDifferenziata) => void;
  onAggiungi?: (giorno: GiornoSettimana) => void;
}) {
  const { breakpoint, isDesktop, isMobile } = useBreakpoint();
  const [larghezza, setLarghezza] = useState(0);
  const giorni = settimanaDaOggi(oggi, !daLunedi);
  const colonne = isDesktop ? 4 : isMobile ? 1 : 2;
  const distanza = isMobile ? space[3] : space[4];
  const cella =
    larghezza === 0
      ? undefined
      : Math.floor((larghezza - distanza * (colonne - 1)) / colonne);

  return (
    <View
      onLayout={(evento: LayoutChangeEvent) => setLarghezza(evento.nativeEvent.layout.width)}
      style={[styles.griglia, { gap: distanza }]}
    >
      {giorni.map((g) => {
        const delGiorno = turni.filter((t) => t.giorno_settimana === g.numero);
        const isOggi = g.relativo === 'Oggi';
        const isDomani = g.relativo === 'Domani';
        const cellaStile =
          cella === undefined
            ? colonne === 1
              ? styles.cellaSingola
              : { flexBasis: `${100 / colonne - 2}%` as `${number}%`, flexGrow: 1 }
            : { width: cella };

        return (
          <View key={g.numero} style={cellaStile}>
            <View style={[styles.giornoCard, isOggi && styles.giornoCardOggi]}>
              {isOggi ? <View aria-hidden style={styles.barraOggi} /> : null}

              <View style={styles.giornoCorpo}>
                <View style={styles.giornoTesta}>
                  <Text
                    accessibilityRole="header"
                    aria-level={3}
                    style={[textStyle('h4', breakpoint), styles.giornoNome]}
                    numberOfLines={1}
                  >
                    {g.nome}
                  </Text>
                  {isOggi ? <Badge status="in-corso" label="Oggi" /> : null}
                  {isDomani ? <Badge status="info" label="Domani" /> : null}
                </View>

                <View style={styles.giornoBidoni}>
                  {delGiorno.length === 0 ? (
                    <Text style={[textStyle('support', breakpoint), styles.nessuno]}>
                      Nessun ritiro
                    </Text>
                  ) : (
                    delGiorno.map((t) => (
                      <Bidone
                        key={t.id}
                        turno={t}
                        onPress={onPressTurno ? () => onPressTurno(t) : undefined}
                      />
                    ))
                  )}
                </View>
              </View>

              {onAggiungi ? (
                <View style={styles.aggiungiWrap}>
                  <Aggiungi nomeGiorno={g.nome} onPress={() => onAggiungi(g.numero)} />
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Aggiungi({ nomeGiorno, onPress }: { nomeGiorno: string; onPress: () => void }) {
  const { breakpoint } = useBreakpoint();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Aggiungi un ritiro di ${nomeGiorno.toLowerCase()}`}
      onPress={onPress}
      style={(state) => {
        const s = state as WebPressState;
        return [
          styles.aggiungi,
          styles.premibile,
          (s.hovered || s.pressed) && styles.aggiungiHover,
          s.focused && focusStyleWeb,
        ];
      }}
    >
      <Icon name="plus" size="indicator" color={colors.action.default} />
      <Text style={[textStyle('label', breakpoint), styles.aggiungiTesto]}>Aggiungi</Text>
    </Pressable>
  );
}

const focusStyleWeb =
  Platform.OS === 'web' ? (focusRing as object) : { borderColor: colors.focus, borderWidth: 2 };

const styles = StyleSheet.create({
  griglia: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignSelf: 'stretch',
    alignItems: 'stretch',
  },
  cellaSingola: {
    width: '100%',
  },
  giornoCard: {
    flex: 1,
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thin,
    borderColor: colors.border,
    borderRadius: radii.card,
    padding: space[4],
    gap: space[3],
    overflow: 'hidden',
  },
  giornoCardOggi: {
    borderColor: colors.action.default,
  },
  barraOggi: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: layout.navIndicator,
    backgroundColor: colors.action.default,
  },
  giornoCorpo: {
    gap: space[3],
  },
  giornoTesta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    minHeight: 28,
  },
  giornoNome: {
    color: colors.brand.navy,
    flexShrink: 1,
  },
  giornoBidoni: {
    gap: space[2],
  },
  nessuno: {
    color: colors.text.muted,
    paddingVertical: space[2],
  },
  bidone: {
    alignSelf: 'stretch',
    minWidth: 0,
    borderLeftWidth: 4,
    borderRadius: radii.control,
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    gap: space[1],
  },
  bidoneGrande: {
    borderLeftWidth: 6,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    gap: space[1],
  },
  bidonePremuto: {
    opacity: 0.9,
  },
  bidoneTesta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    minWidth: 0,
  },
  bidoneTitoloWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    flex: 1,
    minWidth: 0,
  },
  bidoneNome: {
    flexShrink: 1,
    minWidth: 0,
    ...({ overflowWrap: 'break-word', wordBreak: 'break-word' } as object),
  },
  bidoneNotaRiga: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[1],
  },
  bidoneNotaTesto: {
    flex: 1,
    minWidth: 0,
  },
  premibile: Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : {},
  aggiungiWrap: {
    marginTop: 'auto',
  },
  aggiungi: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
    minHeight: touchTarget.control,
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    borderRadius: radii.control,
    borderWidth: borderWidths.thin,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
  },
  aggiungiHover: {
    backgroundColor: colors.semantic.info.background,
    borderColor: colors.action.default,
  },
  aggiungiTesto: {
    color: colors.action.default,
  },
});
