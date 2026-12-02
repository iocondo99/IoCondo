import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Checkbox, colors, space, textStyle, useBreakpoint } from '@iocondo/ui';

export interface RuoliResidenteCheckboxesProps {
  condomino: boolean;
  portiere: boolean;
  onChangeCondomino: (val: boolean) => void;
  onChangePortiere: (val: boolean) => void;
  disabled?: boolean;
}

/**
 * Selezione condivisa dei ruoli non-admin (`Condòmino`, `Portiere` o entrambi)
 * usata sia nella creazione invito sia nella modifica ruolo da dettaglio utente.
 */
export function RuoliResidenteCheckboxes({
  condomino,
  portiere,
  onChangeCondomino,
  onChangePortiere,
  disabled = false,
}: RuoliResidenteCheckboxesProps) {
  const { breakpoint } = useBreakpoint();

  return (
    <View style={styles.gruppoRuoli}>
      <Text style={[textStyle('label', breakpoint), styles.etichettaRuoli]}>Ruolo *</Text>
      <Checkbox
        checked={condomino}
        onChange={onChangeCondomino}
        label="Condòmino"
        disabled={disabled}
      />
      <Checkbox
        checked={portiere}
        onChange={onChangePortiere}
        label="Portiere"
        helperText="Se selezioni entrambi i ruoli l'utente avrà anche 'Le mie rate' e la gestione del 'Registro pacchi'."
        disabled={disabled}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  gruppoRuoli: {
    gap: space[2],
  },
  etichettaRuoli: {
    color: colors.text.primary,
    fontWeight: '600',
  },
});
