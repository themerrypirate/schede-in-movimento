import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AddPhotoButtons, PhotoImage } from "@/components/app/Photos";
import { BigButton } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useL } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { setPass, useStore } from "@/lib/store";
import { space } from "@/lib/theme";

export default function PassScreen() {
  const L = useL();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const pass = useStore((s) => s.pass);

  return (
    <ScrollView className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}>
      {pass ? (
        <View className="gap-group px-margin">
          {/* On white in both appearances: a code on a dark ground may not scan. */}
          <View className="rounded-control bg-white p-2">
            <PhotoImage file={pass} label={L("Pass palestra", "Gym pass")} fit="contain" ratio={1} />
          </View>
          <View className="gap-stack">
            <Text variant="caption">{L("Per cambiarlo, aggiungi una nuova foto:", "To change it, add a new photo:")}</Text>
            <AddPhotoButtons primary={false} onAdded={setPass} />
            <BigButton
              tone="danger"
              label={L("Togli il pass", "Remove the pass")}
              onPress={() => {
                setPass(undefined);
                toast.show({ message: L("Pass tolto", "Pass removed"), action: { label: L("Annulla", "Undo"), onPress: () => setPass(pass) } });
              }}
            />
          </View>
        </View>
      ) : (
        <View className="gap-inset px-margin">
          <Text variant="caption">
            {L("Aggiungi una foto della tessera o del codice d'ingresso (QR o a barre): la ritrovi in Home, pronta da mostrare. Resta su questo dispositivo.", "Add a photo of your membership card or entry code (QR or barcode): you'll find it on Home, ready to show. It stays on this device.")}
          </Text>
          <AddPhotoButtons onAdded={setPass} />
        </View>
      )}
    </ScrollView>
  );
}
