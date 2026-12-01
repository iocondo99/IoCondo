import { assertOk, unwrap, type TypedSupabaseClient } from '@iocondo/supabase-client';
import type { TablesInsert, TablesUpdate } from '@iocondo/shared-types';
import {
  inserisciNotificheInAppSeAssenti,
  risolviDestinatariResidentiCondominio,
} from '../profilo/destinatariNotifiche.ts';
import {
  trasformaComunicazioneRawInView,
  type ComunicazioneAdminRaw,
  type ComunicazioneAdminView,
  type ModificaComunicazioneAdminInput,
  type NuovaComunicazioneAdminInput,
} from './comunicazioniAdminLogic.ts';

export interface OpzionePalazzoComunicazione {
  id: string;
  nome: string;
}

/**
 * Servizio per la gestione della Bacheca e Comunicazioni lato Amministratore (Passo 4).
 * Permette pubblicazione, modifica, toggle pin e cancellazione post.
 */
export function createComunicazioniAdminService(db: TypedSupabaseClient) {
  return {
    /**
     * Lettura comunicazioni del condominio attivo con join su palazzi.
     */
    async list(condominioId: string): Promise<ComunicazioneAdminView[]> {
      const res = unwrap(
        await db
          .from('bacheca_post')
          .select(`
            id,
            condominio_id,
            palazzo_id,
            autore_id,
            titolo,
            corpo,
            is_pinned,
            data_pubblicazione,
            updated_at,
            palazzi:palazzo_id (
              id,
              nome_identificativo
            )
          `)
          .eq('condominio_id', condominioId)
          .order('is_pinned', { ascending: false })
          .order('data_pubblicazione', { ascending: false }),
      );

      const righe = (res as unknown as ComunicazioneAdminRaw[]) ?? [];
      return righe.map(trasformaComunicazioneRawInView);
    },

    /**
     * Elenco palazzi del condominio per selettore destinatari e filtri.
     */
    async listPalazzi(condominioId: string): Promise<OpzionePalazzoComunicazione[]> {
      const palazzi = unwrap(
        await db
          .from('palazzi')
          .select('id, nome_identificativo')
          .eq('condominio_id', condominioId)
          .order('nome_identificativo'),
      );

      return palazzi.map((p) => ({
        id: p.id,
        nome: p.nome_identificativo,
      }));
    },

    /**
     * Creazione nuova comunicazione su `bacheca_post` e generazione automatica
     * delle notifiche per i condòmini destinatari.
     */
    async create(input: NuovaComunicazioneAdminInput): Promise<{ id: string }> {
      const payload: TablesInsert<'bacheca_post'> = {
        condominio_id: input.condominioId,
        palazzo_id: input.palazzoId || null,
        autore_id: input.autoreId || null,
        titolo: input.titolo.trim(),
        corpo: input.corpo?.trim() || null,
        is_pinned: Boolean(input.isPinned),
        data_pubblicazione: new Date().toISOString(),
      };

      const creato = unwrap(
        await db.from('bacheca_post').insert(payload).select('id').single(),
      );
      const postId = creato.id;

      // Generazione notifiche per i condòmini destinatari
      try {
        await generaNotificheDestinatari(db, {
          condominioId: input.condominioId,
          palazzoId: input.palazzoId || null,
          postId,
          titolo: input.titolo.trim(),
          autoreId: input.autoreId || null,
        });
      } catch (err) {
        console.warn('Avviso: generazione notifiche condòmini completata con eccezione non bloccante:', err);
      }

      return { id: postId };
    },

    /**
     * Modifica comunicazione esistente (titolo, corpo, palazzo_id, is_pinned).
     */
    async update(input: ModificaComunicazioneAdminInput): Promise<void> {
      const payload: TablesUpdate<'bacheca_post'> = {
        titolo: input.titolo.trim(),
        corpo: input.corpo?.trim() || null,
        palazzo_id: input.palazzoId || null,
        is_pinned: Boolean(input.isPinned),
        updated_at: new Date().toISOString(),
      };

      assertOk(await db.from('bacheca_post').update(payload).eq('id', input.id));
    },

    /**
     * Toggle rapido dello stato "In evidenza" (`is_pinned`).
     */
    async togglePin(id: string, isPinned: boolean): Promise<void> {
      assertOk(
        await db
          .from('bacheca_post')
          .update({
            is_pinned: isPinned,
            updated_at: new Date().toISOString(),
          })
          .eq('id', id),
      );
    },

    /**
     * Eliminazione comunicazione.
     */
    async delete(id: string): Promise<void> {
      assertOk(await db.from('bacheca_post').delete().eq('id', id));
    },
  };
}

export type ComunicazioniAdminService = ReturnType<typeof createComunicazioniAdminService>;

/**
 * Individua gli utenti destinatari residenti/portieri (esclusi Admin e autore) e genera
 * le righe in `notifiche` solo se non già create dal trigger DB `trg_notifica_bacheca_post`.
 */
async function generaNotificheDestinatari(
  db: TypedSupabaseClient,
  params: {
    condominioId: string;
    palazzoId: string | null;
    postId: string;
    titolo: string;
    autoreId: string | null;
  },
): Promise<void> {
  const userIds = await risolviDestinatariResidentiCondominio(db, {
    condominioId: params.condominioId,
    palazzoId: params.palazzoId,
    escludiUtenteId: params.autoreId,
  });

  await inserisciNotificheInAppSeAssenti(db, {
    condominioId: params.condominioId,
    userIds,
    titolo: 'Nuova comunicazione in bacheca',
    corpo: params.titolo,
    tipo: 'COMUNICAZIONE',
    riferimentoTabella: 'bacheca_post',
    riferimentoId: params.postId,
    chiaveTitoloDedup: 'Nuova comunicazione in bacheca',
  });
}
