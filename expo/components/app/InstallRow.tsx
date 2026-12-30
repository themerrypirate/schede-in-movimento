import { useState } from "react";
import { View } from "react-native";

import { Group, Row } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useL } from "@/lib/i18n";
import { useInstall } from "@/lib/share/install";

/** Puts the browser version on the home screen: one tap where the browser allows it, elsewhere the tap opens short steps. */
export function InstallRow() {
  const L = useL();
  const { way, install } = useInstall();
  const [open, setOpen] = useState(false);
  if (way === "none") return null;
  const steps = open && way !== "prompt";
  return (
    <Group className="mb-group">
      <Row title={L("Aggiungi alla schermata Home", "Add to Home Screen")} onPress={way === "prompt" ? install : () => setOpen(!open)} chevron={!steps} last />
      {steps ? (
        <View className="gap-stack px-inset pb-inset">
          <Text variant="caption">
            {way === "ios"
              ? L("In Safari: Condividi → Aggiungi alla schermata Home.", "In Safari: Share → Add to Home Screen.")
              : L("Nel menu del browser: Installa app.", "In the browser menu: Install app.")}
          </Text>
          {way === "ios" ? <Text variant="caption">{L("Hai già dei dati? Fai prima un Backup.", "Already have data? Make a Backup first.")}</Text> : null}
        </View>
      ) : null}
    </Group>
  );
}
