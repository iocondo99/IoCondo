import React, { createContext, useContext, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { navigazioneMobile } from '@iocondo/data';
import { colors, layout, space, useBreakpoint } from '@iocondo/ui';
import { useProfilo } from '@/context/ProfiloContext';
import { Header } from './Header';
import { MobileNavigation } from './MobileNavigation';
import { Sidebar } from './Sidebar';
import {
  MobileNavigationDedicata,
  SidebarDedicata,
  type SezioneDedicataConfig,
  type VoceNavigazioneDedicata,
} from './SezioneDedicataNav';

export type { SezioneDedicataConfig, VoceNavigazioneDedicata };

/**
 * Pagina "a schermo pieno" (es. il registro di contabilità espanso): niente sidebar, niente
 * larghezza massima del contenuto e margini ridotti, per usare tutta l'ampiezza della finestra.
 */
const PaginaPienaContext = createContext<(attiva: boolean) => void>(() => undefined);
const SezioneDedicataContext = createContext<(config: SezioneDedicataConfig | null) => void>(() => undefined);

/** Da chiamare nella schermata: finché `attiva` è true il layout passa a schermo pieno. */
export function usePaginaPiena(attiva: boolean): void {
  const imposta = useContext(PaginaPienaContext);
  useEffect(() => {
    imposta(attiva);
    return () => imposta(false);
  }, [attiva, imposta]);
}

/**
 * Da chiamare nelle schermate con ambiente operativo dedicato (es. Contabilità):
 * sostituisce la sidebar globale con il menu dedicato e abilita la larghezza estesa.
 * I due `useEffect` separati evitano il ripristino momentaneo della sidebar globale al cambio voce.
 */
export function useSezioneDedicata(config: SezioneDedicataConfig | null): void {
  const imposta = useContext(SezioneDedicataContext);
  useEffect(() => {
    imposta(config);
  }, [config, imposta]);
  useEffect(() => {
    return () => imposta(null);
  }, [imposta]);
}

/**
 * Cornice dell'app (sez. 5 e 16). Desktop: sidebar navy fissa e header. Tablet: sidebar compressa
 * (si può aprire) e header semplificato. Smartphone: header compatto, contenuto a colonna singola e
 * barra in basso. Il menu ha sempre le stesse voci nello stesso ordine, salvo nei moduli dedicati.
 */
export function AppLayout({ children }: { children: React.ReactNode }) {
  const { isDesktop, isTablet, isMobile } = useBreakpoint();
  const { voci, vista } = useProfilo();
  const [espansa, setEspansa] = useState(false);
  const [piena, setPiena] = useState(false);
  const [sezioneDedicata, setSezioneDedicata] = useState<SezioneDedicataConfig | null>(null);

  const larghezzaPiena = piena || Boolean(sezioneDedicata && sezioneDedicata.larghezzaPiena !== false);

  const padding = larghezzaPiena
    ? isMobile
      ? space[3]
      : space[5]
    : isDesktop
      ? space[8]
      : isTablet
        ? space[6]
        : space[4];

  return (
    <PaginaPienaContext.Provider value={setPiena}>
      <SezioneDedicataContext.Provider value={setSezioneDedicata}>
        <View style={[styles.root, !isMobile && styles.riga]}>
          {isMobile || piena ? null : sezioneDedicata ? (
            <SidebarDedicata
              config={sezioneDedicata}
              compressa={isTablet && !espansa}
              comprimibile={isTablet}
              onToggle={() => setEspansa((corrente) => !corrente)}
            />
          ) : (
            <Sidebar
              voci={voci}
              compressa={isTablet && !espansa}
              comprimibile={isTablet}
              onToggle={() => setEspansa((corrente) => !corrente)}
            />
          )}
          <View style={styles.colonna}>
            <Header />
            <ScrollView
              role="main"
              style={styles.scorri}
              contentContainerStyle={[styles.contenuto, { padding }]}
              keyboardShouldPersistTaps="handled"
            >
              <View style={[styles.pagina, larghezzaPiena && styles.paginaPiena]}>{children}</View>
            </ScrollView>
            {isMobile && !piena ? (
              sezioneDedicata ? (
                <MobileNavigationDedicata config={sezioneDedicata} />
              ) : vista ? (
                <MobileNavigation navigazione={navigazioneMobile(voci, vista)} tutte={voci} />
              ) : null
            ) : null}
          </View>
        </View>
      </SezioneDedicataContext.Provider>
    </PaginaPienaContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  riga: { flexDirection: 'row' },
  colonna: { flex: 1, minWidth: 0 },
  scorri: { flex: 1 },
  contenuto: { flexGrow: 1, alignItems: 'center' },
  pagina: { width: '100%', maxWidth: layout.contentMaxWidth, gap: space[6] },
  paginaPiena: { maxWidth: '100%', gap: space[4] },
});
