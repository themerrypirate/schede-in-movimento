import { Redirect } from "expo-router";
import { useState } from "react";
import { Text as RNText, View } from "react-native";

import { FlameFill } from "@/components/app/Flame";
import { BigButton, Group, Page, Panel, Row, SectionTitle } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { go } from "@/lib/go";
import { useL } from "@/lib/i18n";
import { currentSiteBase } from "@/lib/share/incoming";
import { isSafari, useInstallWay } from "@/lib/share/install";
import { copyText } from "@/lib/share/send";
import { hasOwnData, useStore } from "@/lib/store";
import { display, onFlame } from "@/lib/theme";

/** The steps to put Forge on the phone by hand, where the browser has no question of its own. */
export default function InstallScreen() {
  const L = useL();
  const way = useInstallWay();
  const own = useStore(hasOwnData);
  const [copied, setCopied] = useState<boolean | null>(null);

  if (!way) return <Redirect href="/" />;

  const iphone = way === "ios";
  const elsewhere = iphone && !isSafari();
  const steps: [title: string, detail: string][] = iphone
    ? [
        ...(elsewhere ? [[L("Apri Forge in Safari", "Open Forge in Safari"), L("Copia l'indirizzo qui sotto", "Copy the address below")] as [string, string]] : []),
        [L("Tocca Condividi", "Tap Share"), L("Se non lo vedi, è nei tre puntini", "If you don't see it, it's in the three dots")],
        [L("Aggiungi alla schermata Home", "Add to Home Screen"), L("Scorri l'elenco se non la vedi", "Scroll the list if you don't see it")],
        [L("Tocca Aggiungi", "Tap Add"), L("Con \"Apri come app web\" acceso", "With \"Open as Web App\" on")],
      ]
    : [
        [L("Apri il menu del browser", "Open the browser's menu"), L("Di solito tre puntini", "Usually three dots")],
        [L("Tocca Installa", "Tap Install"), L("O \"Aggiungi a schermata Home\"", "Or \"Add to Home screen\"")],
        [L("Conferma", "Confirm"), L("Trovi Forge tra le tue app", "Forge appears among your apps")],
      ];

  return (
    <Page>
      {iphone && own ? (
        <>
          <SectionTitle className="mb-stack">{L("Prima di tutto", "First of all")}</SectionTitle>
          <Panel className="mb-group gap-item">
            <Text>{L("Dall'icona Forge parte vuota. Salva un backup, poi ripristinalo lì.", "From its icon Forge starts empty. Save a backup, then restore it there.")}</Text>
            <BigButton tone="quiet" label={L("Dati e backup", "Data and backup")} onPress={() => go("/backup")} />
          </Panel>
        </>
      ) : null}

      <SectionTitle className="mb-stack">{L("Come si fa", "How to do it")}</SectionTitle>
      <Group>
        {steps.map(([title, detail], i) => (
          <Row key={title} left={<Step n={i + 1} />} title={title} detail={detail} last={i === steps.length - 1} />
        ))}
      </Group>

      {elsewhere ? (
        <View className="mt-item gap-stack px-margin">
          <BigButton label={L("Copia l'indirizzo", "Copy the address")} onPress={async () => setCopied(await copyText(currentSiteBase()))} />
          {copied == null ? null : (
            <Text variant="caption" accessibilityLiveRegion="polite">
              {copied ? L("Copiato. Incollalo in Safari.", "Copied. Paste it in Safari.") : currentSiteBase()}
            </Text>
          )}
        </View>
      ) : null}
    </Page>
  );
}

function Step({ n }: { n: number }) {
  return (
    <View className="items-center justify-center overflow-hidden rounded-full" style={{ width: 36, height: 36 }}>
      <FlameFill radius={18} />
      <RNText style={{ fontFamily: display.bold, fontSize: 20, color: onFlame }}>{n}</RNText>
    </View>
  );
}
