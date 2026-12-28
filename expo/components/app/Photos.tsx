import { Image } from "expo-image";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { fmtDate, useL } from "@/lib/i18n";
import { type PhotoSource, photoSources, pickPhoto, usePhotoUri } from "@/lib/photos";
import type { Photo } from "@/lib/types";

import { BigButton } from "./ui";

/** A saved picture; a quiet block while it is read or when it is gone. */
export function PhotoImage({ file, label, fit = "cover", ratio }: { file: string | undefined; label: string; fit?: "cover" | "contain"; ratio?: number }) {
  const uri = usePhotoUri(file);
  return (
    <View className="overflow-hidden rounded-control bg-secondary" style={ratio ? { aspectRatio: ratio } : { flex: 1 }}>
      {uri ? <Image source={{ uri }} contentFit={fit} accessibilityLabel={label} style={{ flex: 1 }} /> : null}
    </View>
  );
}

/** A progress photo with its date underneath. */
export function PhotoThumb({ photo, lang, onPress }: { photo: Photo; lang: "it" | "en"; onPress: () => void }) {
  const date = fmtDate(photo.date, lang);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${lang === "it" ? "Foto" : "Photo"}, ${date}`} onPress={onPress} className="gap-inline active:opacity-70">
      <PhotoImage file={photo.file} label="" ratio={3 / 4} />
      <Text variant="caption" className="text-[13px]" numberOfLines={1}>{date}</Text>
    </Pressable>
  );
}

/** "Take a photo" and "Choose a photo", as far as this device allows; `onAdded` gets the saved picture's name. */
export function AddPhotoButtons({ onAdded, primary = true }: { onAdded: (file: string) => void; primary?: boolean }) {
  const L = useL();
  const toast = useToast();
  const add = async (source: PhotoSource) => {
    const r = await pickPhoto(source);
    if ("file" in r) onAdded(r.file);
    else if (r.error === "denied") toast.show({ message: L("Per scattare, consenti la fotocamera nelle impostazioni del telefono", "To take a photo, allow the camera in the phone's settings") });
    else if (r.error === "unavailable") toast.show({ message: L("Le foto non sono disponibili in questa versione dell'app", "Photos aren't available in this version of the app") });
    else if (r.error === "failed") toast.show({ message: L("Non sono riuscita a salvare la foto: riprova", "The photo couldn't be saved: try again") });
  };
  if (!photoSources.camera && !photoSources.library) {
    return <Text variant="caption">{L("Le foto non sono disponibili in questa versione dell'app: serve reinstallarla.", "Photos aren't available in this version of the app: it needs reinstalling.")}</Text>;
  }
  return (
    <View className="gap-stack">
      {photoSources.camera ? <BigButton tone={primary ? "primary" : "quiet"} label={L("Scatta una foto", "Take a photo")} onPress={() => add("camera")} /> : null}
      {photoSources.library ? <BigButton tone={primary && !photoSources.camera ? "primary" : "quiet"} label={L("Scegli una foto", "Choose a photo")} onPress={() => add("library")} /> : null}
    </View>
  );
}
