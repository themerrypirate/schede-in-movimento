import Constants from "expo-constants";

/**
 * Dove sta la versione browser pubblicata: l'app installata la usa per i link (nel browser i link usano il sito da cui è aperta).
 * Da cambiare insieme al nome del repository.
 */
export const PUBLISHED_SITE = "https://themerrypirate.github.io/schede-in-movimento/";

/** Oltre questa lunghezza il link diventa un file da allegare. */
export const MAX_LINK_LENGTH = 6000;

/** Schema usato dalla pagina browser per aprire l'app Android installata. */
export const APP_SCHEME: string = (() => {
  const s = Constants.expoConfig?.scheme;
  return (Array.isArray(s) ? s[0] : s) ?? "allenamenti";
})();
