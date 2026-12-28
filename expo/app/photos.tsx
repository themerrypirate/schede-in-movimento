import { router } from "expo-router";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AddPhotoButtons, PhotoImage, PhotoThumb } from "@/components/app/Photos";
import { SectionTitle } from "@/components/app/ui";
import { Text } from "@/components/ui/Text";
import { fmtDate, useL, useLang } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { addPhoto, useStore } from "@/lib/store";
import { space } from "@/lib/theme";

export default function PhotosScreen() {
  const L = useL();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const photos = useStore((s) => s.photos);
  const first = photos[photos.length - 1];
  const latest = photos[0];

  return (
    <FlatList
      className="flex-1 bg-background"
      data={photos}
      keyExtractor={(p) => p.id}
      numColumns={3}
      contentInsetAdjustmentBehavior="automatic"
      columnWrapperStyle={{ gap: space.stack, paddingHorizontal: space.margin, marginBottom: space.item }}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
      ListHeaderComponent={
        <View>
          {photos.length > 1 && first && latest ? (
            <View className="mb-group flex-row gap-stack px-margin">
              {[first, latest].map((p, i) => (
                <View key={p.id} className="flex-1 gap-inline">
                  <PhotoImage file={p.file} label={i === 0 ? L("Prima foto", "First photo") : L("Ultima foto", "Latest photo")} ratio={3 / 4} />
                  <Text className="font-semibold">{i === 0 ? L("Prima", "Before") : L("Adesso", "Now")}</Text>
                  <Text variant="caption" className="text-[13px]">{fmtDate(p.date, lang)}</Text>
                </View>
              ))}
            </View>
          ) : null}
          <View className="px-margin">
            <AddPhotoButtons onAdded={addPhoto} />
          </View>
          <SectionTitle className="mt-group mb-stack">{L("Tutte le foto", "All photos")}</SectionTitle>
        </View>
      }
      renderItem={({ item }) => (
        <View style={{ flex: 1 / 3 }}>
          <PhotoThumb photo={item} lang={lang} onPress={() => router.push(`/photo/${item.id}`)} />
        </View>
      )}
      ListEmptyComponent={
        <View className="px-margin">
          <Text variant="caption">{L("Le foto che aggiungi compaiono qui, con la data. Restano su questo dispositivo e non partono con i link.", "The photos you add show up here, with their date. They stay on this device and are never sent with links.")}</Text>
        </View>
      }
    />
  );
}
