import { requireOptionalNativeModule } from "expo";
import type * as PickerModule from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import type * as SharingModule from "expo-sharing";
import { AppState, Platform, Share } from "react-native";

import { pickFolder, writeInFolder } from "../folder";

const Sharing: typeof SharingModule | null = requireOptionalNativeModule("ExpoSharing") ? require("expo-sharing") : null;
const Picker: typeof PickerModule | null = requireOptionalNativeModule("ExpoDocumentPicker") ? require("expo-document-picker") : null;

/** False until the installed app includes file sharing; the screens then say so. */
export const filesAvailable = { share: Sharing !== null, pick: Picker !== null };

/** "saved": the browser cannot share files, so it was downloaded and the person still has to send it. */
export type ShareOutcome = "shared" | "copied" | "saved" | "cancelled" | "unavailable";

/**
 * Android answers as soon as the share sheet opens, whatever the person then does with it: what follows (the message
 * with "Undo") waits for them to be back, or it would come and go behind the other app.
 */
async function backToApp(): Promise<void> {
  if (Platform.OS !== "android") return;
  await new Promise<void>((r) => setTimeout(r, 600));
  if (AppState.currentState === "active") return;
  await new Promise<void>((r) => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") return;
      sub.remove();
      r();
    });
  });
}

/** Opens the system share sheet with the link, WhatsApp included. */
export async function shareText(text: string): Promise<ShareOutcome> {
  try {
    const r = await Share.share({ message: text });
    await backToApp();
    return r.action === Share.dismissedAction ? "cancelled" : "shared";
  } catch {
    return "cancelled";
  }
}

/** One-tap copy and paste are for the browser version; on the phone links open the app. */
export const canPaste = false;
export async function pasteText(): Promise<string | null> {
  return null;
}
export async function copyText(_text: string): Promise<boolean> {
  return false;
}

export async function shareFile(name: string, content: string | Uint8Array, mimeType = "text/plain"): Promise<ShareOutcome> {
  if (!Sharing) return "unavailable";
  try {
    const file = new File(Paths.cache, name);
    file.create({ overwrite: true });
    await file.write(content);
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
    return "shared";
  } catch {
    return "cancelled";
  }
}

export const canSharePdf = (): boolean => Sharing !== null;

/** Saves a file in a folder of the phone the person picks. */
export async function saveFile(name: string, content: string | Uint8Array, mimeType = "text/plain"): Promise<ShareOutcome> {
  const folder = await pickFolder();
  if (!folder) return "cancelled";
  if (folder === "failed") return shareFile(name, content, mimeType);
  return (await writeInFolder(folder, name, content, mimeType)) ? "saved" : "unavailable";
}

/** The text of a file the person picks; null when they cancel. */
export async function pickTextFile(): Promise<string | null> {
  if (!Picker) return null;
  try {
    const r = await Picker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    if (r.canceled || !r.assets?.[0]) return null;
    return await new File(r.assets[0].uri).text();
  } catch {
    return null;
  }
}
