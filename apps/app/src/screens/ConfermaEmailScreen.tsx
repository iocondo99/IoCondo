import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Alert, Button, PageHeader, colors, space, textStyle, useBreakpoint } from '@iocondo/ui';
import { AuthShell } from '@/components/auth/AuthShell';
import { services } from '@/services';

type Esito = 'attesa' | 'ok' | 'errore';

function primo(valore: string | string[] | undefined): string {
  return (Array.isArray(valore) ? valore[0] : valore)?.trim() ?? '';
}

/**
 * Conferma del cambio email. Il pulsante "Conferma" evita che un programma che apre l'email consumi il link.
 * Con la doppia conferma attiva servono i link di entrambe le email (vecchio e nuovo indirizzo).
 */
export function ConfermaEmailScreen() {
  const router = useRouter();
  const { breakpoint } = useBreakpoint();
  const params = useLocalSearchParams<{ token_hash?: string; type?: string }>();
  const tokenHash = primo(params.token_hash);
  const linkValido = tokenHash !== '' && tokenHash.length <= 512 && primo(params.type) === 'email_change';

  const [busy, setBusy] = useState(false);
  const [esito, setEsito] = useState<Esito>('attesa');
  const locked = useRef(false);

  const conferma = async () => {
    if (locked.current || !linkValido) return;
    locked.current = true;
    setBusy(true);
    try {
      await services.auth.verifyEmailChange(tokenHash);
      setEsito('ok');
    } catch {
      setEsito('errore');
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };

  const vai = () => router.replace('/' as Href);

  if (!linkValido || esito === 'errore') {
    return (
      <AuthShell>
        <PageHeader title="Il link non è più valido" />
        <View style={styles.form}>
          <Alert tone="warning" message="Il link è scaduto o è già stato usato." />
          <Text style={[textStyle('body', breakpoint), styles.testo]}>
            Entra nell’app e chiedi di nuovo il cambio email da Impostazioni → Sicurezza dell’account.
          </Text>
          <Button label="Vai all’app" fullWidth onPress={vai} />
        </View>
      </AuthShell>
    );
  }

  if (esito === 'ok') {
    return (
      <AuthShell>
        <PageHeader title="Conferma registrata" />
        <View style={styles.form}>
          <Text style={[textStyle('body', breakpoint), styles.testo]}>
            Se hai già confermato anche l’altra email che ti abbiamo mandato, il nuovo indirizzo è attivo. Altrimenti
            apri anche quel link per completare il cambio.
          </Text>
          <Button label="Vai all’app" fullWidth onPress={vai} />
        </View>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <PageHeader title="Conferma il cambio email" subtitle="Premi Conferma per approvare il nuovo indirizzo email." />
      <View style={styles.form}>
        <Button label="Conferma" loadingLabel="Verifica in corso…" loading={busy} fullWidth onPress={conferma} />
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[5] },
  testo: { color: colors.text.primary },
});
