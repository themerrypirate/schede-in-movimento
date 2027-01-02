import Constants from "expo-constants";
import { SymbolView } from "expo-symbols";
import type { SFSymbol } from "expo-symbols";
import { Linking, Platform, View } from "react-native";

import { FlameFill } from "@/components/app/Flame";
import { Group, Page, Row } from "@/components/app/ui";
import { Sparky } from "@/components/app/Sparky";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { COFFEE, REPOSITORY } from "@/lib/config";
import { useL } from "@/lib/i18n";
import { symbolProps } from "@/lib/symbols";
import { onFlame } from "@/lib/theme";

/** Where to write to us and how to help, opened from Options. */
export default function SupportScreen() {
  const L = useL();
  const toast = useToast();
  const open = (url: string) => {
    Linking.openURL(url).catch(() => toast.show({ message: L("Non riesco ad aprire il browser", "Can't open the browser") }));
  };
  // The report opens already started: what we need to know, with the version filled in. Nothing is sent until the person does.
  const where = `Forge ${Constants.expoConfig?.version ?? ""}, ${Platform.OS === "web" ? "browser" : `Android ${Platform.Version}`}`;
  const report = (text: string) => open(`${REPOSITORY}/issues/new?body=${encodeURIComponent(`${text}\n\n\n---\n${where}`)}`);

  return (
    <Page>
      <Group className="mb-stack">
        <Row left={<Badge icon="ladybug" />} title={L("Segnala un problema", "Report a problem")} detail={L("Dimmi cosa non va", "Tell me what went wrong")} onPress={() => report(L("Cosa è successo, e cosa stavi facendo?", "What happened, and what were you doing?"))} chevron />
        <Row left={<Badge icon="lightbulb" />} title={L("Proponi un'idea", "Suggest an idea")} detail={L("Cosa manca a Forge?", "What is Forge missing?")} onPress={() => report(L("Cosa vorresti poter fare con Forge?", "What would you like to do with Forge?"))} chevron />
        <Row left={<Badge icon="star" />} title={L("Lascia una stella", "Leave a star")} detail={L("Aiuta altri a scoprire Forge", "Helps others discover Forge")} onPress={() => open(REPOSITORY)} chevron last={!COFFEE} />
        {COFFEE ? <Row left={<Badge icon="cup.and.saucer" />} title={L("Offrimi un caffè", "Buy me a coffee")} detail={L("Solo se ti va", "Only if you feel like it")} onPress={() => open(COFFEE)} chevron last /> : null}
      </Group>
      <Text variant="caption" className="mb-group px-margin">{L("Si apre GitHub: per scrivere serve un account gratuito.", "This opens GitHub: writing there needs a free account.")}</Text>

      <View className="items-center px-margin">
        <Sparky size={220} coffee={!!COFFEE} />
        <Text variant="title" className="mt-item text-center">{L("Tieni acceso il fuoco", "Keep the fire burning")}</Text>
        <Text variant="caption" className="mt-stack text-center" style={{ maxWidth: 300 }}>{L("Forge è gratis, senza pubblicità e senza account. Grazie di allenarti qui.", "Forge is free, with no ads and no account. Thank you for training here.")}</Text>
      </View>
    </Page>
  );
}

function Badge({ icon }: { icon: SFSymbol }) {
  return (
    <View className="items-center justify-center overflow-hidden rounded-full" style={{ width: 40, height: 40 }}>
      <FlameFill radius={20} />
      <SymbolView {...symbolProps(icon)} size={22} tintColor={onFlame} />
    </View>
  );
}
