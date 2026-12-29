import { requireOptionalNativeModule } from "expo";
import type * as DocPickerModule from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import type * as ImagePickerModule from "expo-image-picker";

import { newId } from "./id";

// Pictures (progress photos, the gym pass) are files on the device; the saved data holds only their names.
const ImagePicker: typeof ImagePickerModule | null = requireOptionalNativeModule("ExponentImagePicker") ? require("expo-image-picker") : null;
const DocPicker: typeof DocPickerModule | null = requireOptionalNativeModule("ExpoDocumentPicker") ? require("expo-document-picker") : null;

/** What this installed app can do; the screens show only the buttons that work. */
export const photoSources = { camera: ImagePicker !== null, library: ImagePicker !== null || DocPicker !== null };

export type PhotoSource = "camera" | "library";
export type PickResult = { file: string } | { error: "cancelled" | "denied" | "unavailable" | "failed" };

function folder(): Directory {
  const dir = new Directory(Paths.document, "photos");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

async function pickUri(source: PhotoSource): Promise<string | PickResult> {
  if (ImagePicker) {
    if (source === "camera") {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return { error: "denied" };
    }
    const r = source === "camera"
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
    return r.canceled || !r.assets?.[0] ? { error: "cancelled" } : r.assets[0].uri;
  }
  if (source === "library" && DocPicker) {
    const r = await DocPicker.getDocumentAsync({ type: "image/*", copyToCacheDirectory: true });
    return r.canceled || !r.assets?.[0] ? { error: "cancelled" } : r.assets[0].uri;
  }
  return { error: "unavailable" };
}

/** Lets the person take or choose a picture and keeps a copy; `file` is the name to save. */
export async function pickPhoto(source: PhotoSource): Promise<PickResult> {
  try {
    const uri = await pickUri(source);
    if (typeof uri !== "string") return uri;
    const ext = /\.(png|webp|heic)$/i.exec(uri)?.[1]?.toLowerCase() ?? "jpg";
    const name = `${newId()}.${ext}`;
    await new File(uri).copy(new File(folder(), name));
    return { file: name };
  } catch {
    return { error: "failed" };
  }
}

/** Where to show a saved picture from; null while it is being read. */
export function usePhotoUri(file: string | undefined): string | null {
  return file ? new File(Paths.document, "photos", file).uri : null;
}

/** A saved picture as base64, for the backup file; null when it is gone. */
export async function readPhoto(name: string): Promise<string | null> {
  try {
    const f = new File(Paths.document, "photos", name);
    return f.exists ? await f.base64() : null;
  } catch {
    return null;
  }
}

/** Puts a picture from a backup file back under its name. */
export async function writePhoto(name: string, base64: string): Promise<void> {
  const f = new File(folder(), name);
  if (!f.exists) f.create({ overwrite: true });
  await f.write(base64, { encoding: "base64" });
}

/** Deletes every saved picture whose name is not in `keep`. */
export async function sweepPhotos(keep: string[]): Promise<void> {
  const dir = new Directory(Paths.document, "photos");
  if (!dir.exists) return;
  for (const f of dir.list()) if (f instanceof File && !keep.includes(f.name)) f.delete();
}
