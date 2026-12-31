import Constants from "expo-constants";

/**
 * Indirizzo base dei link condivisi (schede e allenamenti).
 * Deve puntare alla versione browser pubblicata, per esempio su GitHub Pages:
 *   https://TUO-UTENTE.github.io/NOME-REPO/
 * Cambia SOLO questa riga. Si può anche sovrascrivere dall'app: Impostazioni → Indirizzo dei link.
 */
export const DEFAULT_SHARE_BASE_URL = "https://TUO-UTENTE.github.io/allenamenti/";

/**
 * Dove sta la versione browser pubblicata: l'app installata la usa per i link finché in Opzioni non se ne scrive un'altra.
 * Da cambiare insieme al nome del repository.
 */
export const PUBLISHED_SITE = "https://themerrypirate.github.io/schede-in-movimento/";

/** Oltre questa lunghezza il link diventa un file da allegare. */
export const MAX_LINK_LENGTH = 6000;

/** Estensione dei file condivisi quando i dati non stanno in un link. */
export const SHARE_FILE_EXT = "allenamenti.txt";

/** Schema usato dalla pagina browser per aprire l'app Android installata. */
export const APP_SCHEME: string = (() => {
  const s = Constants.expoConfig?.scheme;
  return (Array.isArray(s) ? s[0] : s) ?? "allenamenti";
})();

export function isPlaceholderBase(url: string): boolean {
  return url.includes("TUO-UTENTE");
}
