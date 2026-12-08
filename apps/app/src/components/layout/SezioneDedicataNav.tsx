import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import {
  Icon,
  borderWidths,
  colors,
  focusRing,
  focusRingSize,
  layout,
  radii,
  resolveFontFamily,
  space,
  tabularNumbers,
  textStyle,
  touchTarget,
  useBreakpoint,
  type IconName,
  type PressState,
} from '@iocondo/ui';

export interface VoceNavigazioneDedicata {
  id: string;
  label: string;
  mobileLabel?: string;
  icon: IconName;
  badge?: number;
}

export interface SezioneDedicataConfig {
  titolo: string;
  sottotitolo?: string;
  etichettaIndietro: string;
  percorsoBreadcrumb?: string;
  onIndietro: () => void;
  voci: readonly VoceNavigazioneDedicata[];
  voceAttivaId: string;
  onSelezionaVoce: (id: string) => void;
  larghezzaPiena?: boolean;
}

interface SidebarDedicataProps {
  config: SezioneDedicataConfig;
  compressa: boolean;
  comprimibile: boolean;
  onToggle: () => void;
}

/**
 * Menu laterale dedicato per moduli specialistici (es. Contabilità):
 * sostituisce la sidebar globale con il tasto freccia indietro e la breadcrumb
 * in alto a sinistra prima delle sezioni operative del modulo.
 */
export function SidebarDedicata({ config, compressa, comprimibile, onToggle }: SidebarDedicataProps) {
  const { breakpoint } = useBreakpoint();
  const labelNav = `Menu ${config.titolo}`;

  return (
    <View style={[styles.root, { width: compressa ? layout.sidebarCollapsedWidth : layout.sidebarWidth }]}>
      <View style={[styles.testa, compressa && styles.testaCompressa]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={config.etichettaIndietro}
          onPress={config.onIndietro}
          style={({ hovered, pressed, focused }: PressState) => [
            styles.tastoIndietro,
            compressa && styles.voceCompressa,
            hovered || pressed ? styles.voceHover : null,
            focused ? focusBianco : null,
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
          ]}
        >
          <Icon name="arrow-left" size="action" color={colors.text.inverse} />
          {compressa ? null : (
            <Text
              numberOfLines={1}
              style={[
                textStyle('label', breakpoint),
                styles.testo,
                { fontFamily: resolveFontFamily('semibold') },
              ]}
            >
              {config.etichettaIndietro}
            </Text>
          )}
        </Pressable>

        {compressa ? (
          <View style={styles.divisoreCompresso} />
        ) : (
          <View style={styles.intestazioneModulo}>
            {config.percorsoBreadcrumb ? (
              <Text numberOfLines={1} style={[textStyle('label', breakpoint), styles.breadcrumbSidebar]}>
                {config.percorsoBreadcrumb}
              </Text>
            ) : null}
            <Text numberOfLines={1} style={[textStyle('h3', breakpoint), styles.titoloModulo]}>
              {config.titolo}
            </Text>
            {config.sottotitolo ? (
              <Text numberOfLines={2} style={[textStyle('secondary', breakpoint), styles.sottotitoloModulo]}>
                {config.sottotitolo}
              </Text>
            ) : null}
          </View>
        )}
      </View>

      <ScrollView
        role="navigation"
        aria-label={labelNav}
        accessibilityLabel={labelNav}
        style={styles.scroll}
        contentContainerStyle={styles.lista}
        showsVerticalScrollIndicator={false}
      >
        {config.voci.map((voce) => {
          const attiva = voce.id === config.voceAttivaId;
          return (
            <Pressable
              key={voce.id}
              accessibilityRole="button"
              accessibilityLabel={voce.label}
              accessibilityState={{ selected: attiva }}
              aria-current={attiva ? 'page' : undefined}
              onPress={() => config.onSelezionaVoce(voce.id)}
              style={({ hovered, pressed, focused }: PressState) => [
                styles.voce,
                compressa && styles.voceCompressa,
                attiva ? styles.voceAttiva : hovered || pressed ? styles.voceHover : null,
                focused ? focusBianco : null,
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
              ]}
            >
              {attiva ? <View aria-hidden style={styles.indicatore} /> : null}
              <Icon name={voce.icon} size="menu" color={colors.text.inverse} />
              {compressa ? null : (
                <>
                  <Text
                    numberOfLines={1}
                    style={[
                      textStyle('body', breakpoint),
                      styles.testoVoce,
                      attiva ? { fontFamily: resolveFontFamily('semibold') } : null,
                    ]}
                  >
                    {voce.label}
                  </Text>
                  {typeof voce.badge === 'number' && voce.badge > 0 ? (
                    <View style={styles.badgePill}>
                      <Text style={[textStyle('label', breakpoint), styles.badgeTesto, tabularNumbers]}>
                        {voce.badge}
                      </Text>
                    </View>
                  ) : null}
                </>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {comprimibile ? (
        <View style={styles.fondo}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={compressa ? 'Espandi il menu' : 'Comprimi il menu'}
            accessibilityState={{ expanded: !compressa }}
            aria-expanded={!compressa}
            onPress={onToggle}
            style={({ hovered, pressed, focused }: PressState) => [
              styles.voce,
              compressa && styles.voceCompressa,
              hovered || pressed ? styles.voceHover : null,
              focused ? focusBianco : null,
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
            ]}
          >
            <Icon name={compressa ? 'panel-left-open' : 'panel-left-close'} size="menu" color={colors.text.inverse} />
            {compressa ? null : (
              <Text style={[textStyle('body', breakpoint), styles.testo]}>Comprimi il menu</Text>
            )}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Barra inferiore dedicata su smartphone per le sezioni del modulo specialistico.
 */
export function MobileNavigationDedicata({ config }: { config: SezioneDedicataConfig }) {
  const { breakpoint } = useBreakpoint();
  const labelNav = `Menu ${config.titolo}`;

  return (
    <View role="navigation" aria-label={labelNav} accessibilityLabel={labelNav} style={styles.mobileRoot}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.mobileLista}
      >
        {config.voci.map((voce) => {
          const attiva = voce.id === config.voceAttivaId;
          const etichetta = voce.mobileLabel ?? voce.label;
          return (
            <Pressable
              key={voce.id}
              accessibilityRole="button"
              accessibilityLabel={voce.label}
              accessibilityState={{ selected: attiva }}
              aria-current={attiva ? 'page' : undefined}
              onPress={() => config.onSelezionaVoce(voce.id)}
              style={({ hovered, pressed, focused }: PressState) => [
                styles.mobileElemento,
                hovered || pressed ? styles.mobileElementoHover : null,
                focused ? focusMobile : null,
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
              ]}
            >
              {attiva ? <View aria-hidden style={styles.mobileLinea} /> : null}
              <Icon name={voce.icon} size="menu" color={attiva ? colors.action.default : colors.text.secondary} />
              <Text
                numberOfLines={1}
                style={[
                  textStyle('label', breakpoint),
                  { color: attiva ? colors.action.default : colors.text.secondary },
                  attiva ? { fontFamily: resolveFontFamily('semibold') } : null,
                ]}
              >
                {etichetta}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// Anello di focus bianco dentro le voci su sfondo navy.
const focusBianco: ViewStyle =
  Platform.OS === 'web'
    ? ({
        outlineColor: colors.text.inverse,
        outlineWidth: focusRingSize.width,
        outlineOffset: -focusRingSize.width,
        outlineStyle: 'solid',
      } as ViewStyle)
    : { borderColor: colors.text.inverse };

const focusMobile: ViewStyle =
  Platform.OS === 'web' ? ({ ...focusRing, outlineOffset: -2 } as ViewStyle) : { borderColor: colors.focus };

const styles = StyleSheet.create({
  root: {
    backgroundColor: colors.sidebar.background,
    paddingVertical: space[4],
  },
  testa: {
    paddingHorizontal: space[3],
    paddingBottom: space[4],
    marginBottom: space[2],
    gap: space[3],
    borderBottomWidth: borderWidths.thin,
    borderBottomColor: colors.sidebar.hover,
  },
  testaCompressa: {
    alignItems: 'center',
    paddingHorizontal: space[2],
    paddingBottom: space[3],
    borderBottomWidth: 0,
  },
  tastoIndietro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: touchTarget.comfortable,
    paddingHorizontal: space[3],
    borderRadius: radii.control,
    borderWidth: borderWidths.thin,
    borderColor: 'transparent',
  },
  divisoreCompresso: {
    width: '100%',
    height: borderWidths.thin,
    backgroundColor: colors.sidebar.hover,
  },
  intestazioneModulo: {
    paddingHorizontal: space[3],
    gap: space[1],
  },
  breadcrumbSidebar: {
    color: colors.tile.navy.background,
  },
  titoloModulo: {
    color: colors.text.inverse,
  },
  sottotitoloModulo: {
    color: colors.tile.navy.background,
  },
  scroll: { flex: 1 },
  lista: { paddingHorizontal: space[3], gap: space[1] },
  fondo: { paddingHorizontal: space[3], paddingTop: space[3], gap: space[1] },
  voce: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: touchTarget.comfortable,
    paddingHorizontal: space[3],
    borderRadius: radii.control,
    borderWidth: borderWidths.thin,
    borderColor: 'transparent',
  },
  voceCompressa: { justifyContent: 'center', paddingHorizontal: 0 },
  voceAttiva: { backgroundColor: colors.action.default },
  voceHover: { backgroundColor: colors.sidebar.hover },
  indicatore: {
    position: 'absolute',
    left: -space[3],
    top: space[2],
    bottom: space[2],
    width: layout.navIndicator,
    borderRadius: radii.full,
    backgroundColor: colors.brand.blue,
  },
  testo: { color: colors.text.inverse, flexShrink: 1 },
  testoVoce: { color: colors.text.inverse, flex: 1, minWidth: 0 },
  badgePill: {
    paddingHorizontal: space[2],
    paddingVertical: borderWidths.thin,
    borderRadius: radii.full,
    backgroundColor: colors.tile.blue.background,
  },
  badgeTesto: {
    color: colors.tile.blue.foreground,
    fontFamily: resolveFontFamily('semibold'),
  },
  mobileRoot: {
    minHeight: layout.bottomBarHeight,
    backgroundColor: colors.surface,
    borderTopWidth: borderWidths.thin,
    borderTopColor: colors.border,
    zIndex: 100,
    elevation: 8,
  },
  mobileLista: {
    flexDirection: 'row',
    flexGrow: 1,
  },
  mobileElemento: {
    minWidth: 74,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
    paddingHorizontal: space[2],
    paddingVertical: space[2],
    borderRadius: radii.control,
    borderWidth: borderWidths.thin,
    borderColor: 'transparent',
  },
  mobileElementoHover: {
    backgroundColor: colors.background,
  },
  mobileLinea: {
    position: 'absolute',
    top: 0,
    left: space[3],
    right: space[3],
    height: layout.navIndicator,
    borderBottomLeftRadius: radii.full,
    borderBottomRightRadius: radii.full,
    backgroundColor: colors.action.default,
  },
});
