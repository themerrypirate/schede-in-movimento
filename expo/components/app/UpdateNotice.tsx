import { usePathname } from "expo-router";
import { useEffect, useRef } from "react";

import { Row } from "@/components/app/ui";
import { useToast } from "@/components/ui/Toast";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { applyUpdate, builtAt, checkUpdate, useUpdate } from "@/lib/offline";

/** Mounted once in the root layout: says, once, that a newer version is on the device. Not over a workout, nor over a link being received, which opening again would lose. */
export function UpdateNotice() {
  const L = useL();
  const toast = useToast();
  const ready = useUpdate() === "ready";
  const path = usePathname();
  const busy = path === "/session" || path === "/import";
  const said = useRef(false);

  useEffect(() => {
    if (!ready || busy || said.current) return;
    said.current = true;
    toast.show({ message: L("Nuova versione pronta", "New version ready"), action: { label: L("Aggiorna", "Update"), onPress: applyUpdate }, duration: 15000 });
  }, [ready, busy, toast, L]);

  return null;
}

/** The row in Options; only the browser version has one. */
export function UpdateRow() {
  const L = useL();
  const lang = useLang();
  const state = useUpdate();
  if (!state) return null;
  const built = builtAt();
  const when = built ? `${fmtDate(built, lang)}, ${new Date(built).toLocaleTimeString(lang === "it" ? "it-IT" : "en-GB", { hour: "2-digit", minute: "2-digit" })}` : null;
  const detail = {
    latest: when ? L(`Hai l'ultima versione: ${when}`, `You have the latest version: ${when}`) : L("Hai l'ultima versione", "You have the latest version"),
    checking: L("Controllo…", "Checking…"),
    downloading: L("Scarico la nuova versione…", "Downloading the new version…"),
    ready: L("Nuova versione pronta: tocca per aprirla", "New version ready: tap to open it"),
    failed: L("Non riesco a controllare: tocca per riprovare", "Can't check: tap to try again"),
  }[state];
  return <Row title={L("Aggiornamenti", "Updates")} detail={detail} onPress={state === "ready" ? applyUpdate : checkUpdate} last />;
}
