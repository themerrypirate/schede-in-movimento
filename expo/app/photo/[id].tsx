import { router, Stack, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PhotoImage } from "@/components/app/Photos";
import { BigButton } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { removePhoto, restorePhoto, useStore } from "@/lib/store";
import { space } from "@/lib/theme";

export default function PhotoScreen() {
  const L = useL();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const photo = useStore((s) => s.photos.find((p) => p.id === id));

  return (
    <ScrollView className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}>
      <Stack.Screen options={{ title: photo ? fmtDate(photo.date, lang) : L("Foto", "Photo") }} />
      {photo ? (
        <View className="gap-group px-margin">
          <PhotoImage file={photo.file} label={`${L("Foto del", "Photo from")} ${fmtDate(photo.date, lang)}`} fit="contain" ratio={3 / 4} />
          <BigButton
            tone="danger"
            label={L("Elimina foto", "Delete photo")}
            onPress={() => {
              removePhoto(photo.id);
              router.back();
              toast.show({ message: L("Foto eliminata", "Photo deleted"), action: { label: L("Annulla", "Undo"), onPress: () => restorePhoto(photo) } });
            }}
          />
        </View>
      ) : (
        <View className="px-margin">
          <Text variant="caption">{L("Questa foto non c'è più.", "This photo is no longer here.")}</Text>
        </View>
      )}
    </ScrollView>
  );
}
