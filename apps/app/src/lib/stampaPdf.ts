import { Platform } from 'react-native';
import { printAsync } from './expo-print';

/**
 * Stampa o apre il dialogo di salvataggio PDF per un documento HTML A4.
 * - Su Web usa un iframe nascosto off-screen con titolo temporaneo coerente col nome file.
 * - Su iOS/Android delega al modulo nativo `expo-print`.
 */
export async function stampaDocumentoPdfHtml(options: {
  html: string;
  nomeFile: string;
}): Promise<void> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    await printAsync({ html: options.html });
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('data-iocondo-pdf-frame', 'true');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';

    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    const win = iframe.contentWindow;
    if (!doc || !win) {
      iframe.remove();
      reject(new Error('Impossibile inizializzare il documento per la stampa PDF.'));
      return;
    }

    doc.open();
    doc.write(options.html);
    doc.close();

    const titoloOriginale = document.title;
    const titoloPdf = options.nomeFile.replace(/\.pdf$/i, '') || 'verbale-assemblea';
    document.title = titoloPdf;

    let pulito = false;
    const cleanup = () => {
      if (pulito) return;
      pulito = true;
      document.title = titoloOriginale;
      win.removeEventListener('afterprint', cleanup);
      setTimeout(() => {
        iframe.remove();
      }, 250);
      resolve();
    };

    win.addEventListener('afterprint', cleanup);

    // Fallback nel caso in cui il browser non emetta afterprint
    const fallbackTimer = setTimeout(cleanup, 60000);

    setTimeout(() => {
      try {
        win.focus();
        win.print();
        // Su alcuni browser/headless `win.print()` è sincrono e non emette `afterprint`:
        // risolviamo subito dopo un piccolo margine se la finestra è ancora aperta.
        setTimeout(() => {
          clearTimeout(fallbackTimer);
          cleanup();
        }, 350);
      } catch (err) {
        clearTimeout(fallbackTimer);
        document.title = titoloOriginale;
        iframe.remove();
        reject(err instanceof Error ? err : new Error('Errore durante la generazione del PDF.'));
      }
    }, 60);
  });
}

/**
 * Avvia il download diretto di un file PDF binario (`Uint8Array`) su Web
 * oppure delega alla stampa/salvataggio nativo tramite `htmlFallback` su iOS/Android.
 */
export async function scaricaDocumentoPdfBinario(options: {
  bytes: Uint8Array;
  nomeFile: string;
  htmlFallback?: string;
}): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof Blob === 'undefined') {
    if (options.htmlFallback) {
      await stampaDocumentoPdfHtml({
        html: options.htmlFallback,
        nomeFile: options.nomeFile,
      });
      return true;
    }
    return false;
  }

  const blob = new Blob([options.bytes as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = options.nomeFile.endsWith('.pdf') ? options.nomeFile : `${options.nomeFile}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
