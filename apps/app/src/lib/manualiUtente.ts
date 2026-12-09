import { Linking, Platform } from 'react-native';

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

/**
 * Apre l'URL firmato temporaneo del manuale PDF in una nuova scheda del browser
 * (o nel visualizzatore di sistema su dispositivo mobile).
 */
export async function apriUrlManualeFirmato(signedUrl: string): Promise<boolean> {
  const url = signedUrl.trim();
  if (!isHttpUrl(url)) return false;

  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
    const popup = window.open(url, '_blank', 'noopener,noreferrer');
    if (popup) return true;

    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  }

  await Linking.openURL(url);
  return true;
}

/**
 * Avvia il download diretto dell'URL firmato temporaneo (emesso con `Content-Disposition: attachment`)
 * su Web, oppure delega al browser di sistema su dispositivo mobile.
 */
export async function scaricaUrlManualeFirmato(signedUrl: string, nomeFile: string): Promise<boolean> {
  const url = signedUrl.trim();
  if (!isHttpUrl(url)) return false;

  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    await Linking.openURL(url);
    return true;
  }

  const link = document.createElement('a');
  link.href = url;
  link.download = nomeFile;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
