import { useState } from "react";

import { BigButton, Panel, SectionTitle } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useL } from "@/lib/i18n";
import { useInstall } from "@/lib/share/install";

/** Puts the browser version on the home screen: one tap where the browser allows it, the steps to follow elsewhere. */
export function InstallPanel() {
  const L = useL();
  const { way, install } = useInstall();
  const [open, setOpen] = useState(false);
  if (way === "none") return null;
  const steps =
    way === "ios"
      ? [
          L("1. Apri questa pagina in Safari e tocca Condividi, il quadrato con la freccia in su. Se non lo vedi, tocca prima i tre puntini.", "1. Open this page in Safari and tap Share, the square with an arrow pointing up. If you don't see it, tap the three dots first."),
          L("2. Scorri e scegli «Aggiungi alla schermata Home».", "2. Scroll and choose “Add to Home Screen”."),
          L("3. Tocca «Aggiungi», poi apri l'app dalla nuova icona.", "3. Tap “Add”, then open the app from the new icon."),
          L("L'app sulla Home parte vuota: se hai già dei dati qui, fai prima un Backup e ripristinalo lì.", "The app on the Home Screen starts empty: if you already have data here, make a Backup first and restore it there."),
        ]
      : [L("Apri il menu del browser e scegli «Installa app» o «Aggiungi a schermata Home».", "Open the browser menu and choose “Install app” or “Add to Home screen”.")];
  return (
    <>
      <SectionTitle className="mb-stack">{L("App sul telefono", "App on your phone")}</SectionTitle>
      <Panel className="mb-group gap-item">
        <Text variant="caption">{L("Mettila sulla schermata Home: si apre con la sua icona, a tutto schermo.", "Put it on the Home Screen: it opens from its own icon, full screen.")}</Text>
        <BigButton tone="quiet" label={L("Aggiungi alla schermata Home", "Add to Home Screen")} onPress={way === "prompt" ? install : () => setOpen(!open)} />
        {open && way !== "prompt" ? steps.map((s) => <Text key={s}>{s}</Text>) : null}
      </Panel>
    </>
  );
}
