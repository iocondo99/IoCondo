/**
 * Piccolo bus locale in-process per sincronizzare immediatamente la campanellina
 * delle notifiche quando l'utente segna come letta una notifica o comunicazione
 * da altre schermate (`/notifiche`, `/comunicazioni/[id]`).
 * File puro: zero dipendenze da React Native, Node o browser.
 */

type Ascoltatore = () => void;

const ascoltatoriPerUtente = new Map<string, Set<Ascoltatore>>();

export function iscriviNotificheLocali(userId: string, callback: Ascoltatore): () => void {
  if (!userId) return () => undefined;
  let set = ascoltatoriPerUtente.get(userId);
  if (!set) {
    set = new Set<Ascoltatore>();
    ascoltatoriPerUtente.set(userId, set);
  }
  set.add(callback);
  return () => {
    const corrente = ascoltatoriPerUtente.get(userId);
    if (!corrente) return;
    corrente.delete(callback);
    if (corrente.size === 0) {
      ascoltatoriPerUtente.delete(userId);
    }
  };
}

export function notificaAggiornamentoNotifiche(userId: string): void {
  const corrente = ascoltatoriPerUtente.get(userId);
  if (!corrente) return;
  for (const cb of [...corrente]) {
    try {
      cb();
    } catch {
      // Un singolo listener non deve bloccare gli altri
    }
  }
}
