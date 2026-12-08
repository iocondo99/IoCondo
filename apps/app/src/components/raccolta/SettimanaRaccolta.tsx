import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type PressableStateCallbackType } from 'react-native';
import type { IRaccoltaDifferenziata } from '@iocondo/shared-types';
import { GIORNI_SETTIMANA, metadatiTipoRifiuto, type CategoriaRifiuto, type GiornoSettimana } from '@iocondo/data';
import { Badge, Icon, borderWidths, colors, focusRing, layout, radii, space, textStyle, touchTarget, useBreakpoint } from '@iocondo/ui';

type WebPressState = PressableStateCallbackType & { focused?: boolean; hovered?: boolean };

/**
 * Colori dei contenitori, come li si riconosce sotto casa. Sfondo tenue e testo scuro
 * (contrasto >= 4,5:1); bordo pieno del colore del bidone.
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

/**
 * Un bidone colorato:
 * - `grande`: riquadro grande per il box Hero "Stasera porta fuori:"
 * - compatto: pill colorato nella riga settimanale (in linea su desktop/tablet, a tutta larghezza su mobile).
 */
export function Bidone({
  turno,
  grande = false,
  onPress,
}: {
  turno: IRaccoltaDifferenziata;
  grande?: boolean;
  onPress?: () => void;
}) {
  const { breakpoint, isMobile } = useBreakpoint();
  const c = coloreBidone(turno.tipo_rifiuto);
  const meta = metadatiTipoRifiuto(turno.tipo_rifiuto);

  const contenuto = grande ? (
    <View style={styles.bidoneGrandeRiga}>
      <Icon name={meta.icona} size="card" color={c.testo} />
      <View style={styles.bidoneGrandeTesti}>
        <Text style={[textStyle('h3', breakpoint), { color: c.testo }]}>{turno.tipo_rifiuto}</Text>
        {turno.note?.trim() ? (
          <Text style={[textStyle('body', breakpoint), { color: c.testo }]}>{turno.note}</Text>
        ) : null}
      </View>
      {onPress ? <Icon name="pencil" size="indicator" color={c.testo} /> : null}
    </View>
  ) : (
    <View style={styles.bidoneCompattoRiga}>
      <Icon name={meta.icona} size="indicator" color={c.testo} />
      <Text style={[textStyle('label', breakpoint), styles.bidoneCompattoNome, { color: c.testo }]}>
        {turno.tipo_rifiuto}
      </Text>
      {turno.note?.trim() ? (
        <Text
          numberOfLines={isMobile ? 2 : 1}
          style={[textStyle('support', breakpoint), styles.bidoneCompattoNota, { color: c.testo }]}
        >
          · {turno.note}
        </Text>
      ) : null}
      {onPress ? <Icon name="pencil" size="indicator" color={c.testo} /> : null}
    </View>
  );

  const stileBase = [
    grande ? styles.bidoneGrande : [styles.bidoneCompatto, isMobile && styles.bidoneCompattoMobile],
    { backgroundColor: c.sfondo, borderColor: c.pieno },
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
 * Lista settimanale fissa (Lunedì -> Domenica):
 * - Desktop / Tablet: righe orizzontali dentro un pannello bianco unico con "Oggi" evidenziato.
 * - Smartphone: righe impilate verticalmente con i bidoni disposti in colonna.
 */
export function SettimanaRaccolta({
  turni,
  oggi,
  onPressTurno,
  onAggiungi,
  daLunedi = true,
}: {
  turni: readonly IRaccoltaDifferenziata[];
  oggi: GiornoSettimana;
  /** Settimana fissa da lunedì a domenica (default true). */
  daLunedi?: boolean;
  onPressTurno?: (t: IRaccoltaDifferenziata) => void;
  onAggiungi?: (giorno: GiornoSettimana) => void;
}) {
  const { breakpoint, isMobile } = useBreakpoint();
  const giorni = settimanaDaOggi(oggi, !daLunedi);

  return (
    <View style={styles.contenitoreSettimana}>
      {giorni.map((g, idx) => {
        const delGiorno = turni.filter((t) => t.giorno_settimana === g.numero);
        const isOggi = g.relativo === 'Oggi';
        const isUltima = idx === giorni.length - 1;

        if (isMobile) {
          return (
            <View
              key={g.numero}
              style={[
                styles.rigaMobile,
                isOggi && styles.rigaOggi,
                isUltima && styles.rigaUltima,
              ]}
            >
              {isOggi ? <View aria-hidden style={styles.barraOggiSinistra} /> : null}

              <View style={styles.testaMobile}>
                <View style={styles.giornoTitoloInline}>
                  <Text
                    accessibilityRole="header"
                    aria-level={3}
                    style={[
                      textStyle('h4', breakpoint),
                      styles.giornoNome,
                      isOggi && styles.giornoNomeOggi,
                    ]}
                  >
                    {g.nome}
                  </Text>
                  {isOggi ? <Badge status="in-corso" label="Oggi" /> : null}
                </View>
                {onAggiungi ? <Aggiungi nomeGiorno={g.nome} onPress={() => onAggiungi(g.numero)} /> : null}
              </View>

              <View style={styles.bidoniMobileColonna}>
                {delGiorno.length === 0 ? (
                  <Text style={[textStyle('secondary', breakpoint), styles.nessuno]}>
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
          );
        }

        return (
          <View
            key={g.numero}
            style={[
              styles.rigaDesktop,
              isOggi && styles.rigaOggi,
              isUltima && styles.rigaUltima,
            ]}
          >
            {isOggi ? <View aria-hidden style={styles.barraOggiSinistra} /> : null}

            <View style={styles.colonnaGiornoDesktop}>
              <Text
                accessibilityRole="header"
                aria-level={3}
                style={[
                  textStyle('h4', breakpoint),
                  styles.giornoNome,
                  isOggi && styles.giornoNomeOggi,
                ]}
              >
                {g.nome}
              </Text>
              {isOggi ? <Badge status="in-corso" label="Oggi" /> : null}
            </View>

            <View style={styles.areaBidoniDesktop}>
              {delGiorno.length === 0 ? (
                <Text style={[textStyle('secondary', breakpoint), styles.nessuno]}>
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

            {onAggiungi ? (
              <View style={styles.aggiungiDesktop}>
                <Aggiungi nomeGiorno={g.nome} onPress={() => onAggiungi(g.numero)} />
              </View>
            ) : null}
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
  contenitoreSettimana: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thin,
    borderColor: colors.border,
    borderRadius: radii.card,
    overflow: 'hidden',
  },
  rigaDesktop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
    paddingVertical: space[3],
    paddingHorizontal: space[5],
    borderBottomWidth: borderWidths.thin,
    borderBottomColor: colors.border,
  },
  rigaMobile: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: space[3],
    padding: space[4],
    borderBottomWidth: borderWidths.thin,
    borderBottomColor: colors.border,
  },
  rigaOggi: {
    backgroundColor: colors.semantic.info.background,
  },
  rigaUltima: {
    borderBottomWidth: 0,
  },
  barraOggiSinistra: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: layout.navIndicator,
    backgroundColor: colors.action.default,
  },
  colonnaGiornoDesktop: {
    width: 148,
    flexShrink: 0,
    alignItems: 'flex-start',
    gap: space[1],
  },
  testaMobile: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  giornoTitoloInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    flexWrap: 'wrap',
  },
  giornoNome: {
    color: colors.brand.navy,
  },
  giornoNomeOggi: {
    color: colors.action.default,
  },
  areaBidoniDesktop: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
  },
  bidoniMobileColonna: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: space[2],
  },
  nessuno: {
    color: colors.text.muted,
    paddingVertical: space[1],
  },
  bidoneGrande: {
    alignSelf: 'stretch',
    borderWidth: borderWidths.thin * 2,
    borderRadius: radii.card,
    paddingVertical: space[4],
    paddingHorizontal: space[5],
  },
  bidoneGrandeRiga: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  bidoneGrandeTesti: {
    flex: 1,
    minWidth: 0,
    gap: space[1],
  },
  bidoneCompatto: {
    borderWidth: borderWidths.thin,
    borderRadius: radii.control,
    paddingVertical: space[2],
    paddingHorizontal: space[3],
  },
  bidoneCompattoMobile: {
    alignSelf: 'stretch',
  },
  bidoneCompattoRiga: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space[2],
  },
  bidoneCompattoNome: {
    flexShrink: 1,
  },
  bidoneCompattoNota: {
    flexShrink: 1,
    opacity: 0.85,
  },
  bidonePremuto: {
    opacity: 0.9,
  },
  premibile: Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : {},
  aggiungiDesktop: {
    flexShrink: 0,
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
