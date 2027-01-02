import { Directory, File } from "expo-file-system";
import { Platform } from "react-native";

// A folder of the phone the person picked: Android lets the app write in that one only, without any permission, until it is taken back.
/** Whether files can be written in a folder the person picks; the browser has only downloads. */
export const foldersAvailable = Platform.OS === "android";

/** The picked folder's address, null when the person went back, "failed" when the phone cannot offer one. */
export async function pickFolder(): Promise<string | null | "failed"> {
  try {
    return (await Directory.pickDirectoryAsync()).uri;
  } catch (e) {
    return /cancel/i.test(String((e as { code?: string }).code) + String(e)) ? null : "failed";
  }
}

/** Writes a new file in the folder and returns its address; null when it could not, leaving no half file behind. */
export async function writeInFolder(folder: string, name: string, content: string | Uint8Array, mimeType = "application/json"): Promise<string | null> {
  let file: File | undefined;
  try {
    file = new Directory(folder).createFile(name, mimeType);
    await file.write(content);
    // UTF-8 is never shorter than the text: a smaller file was cut short.
    if (file.size < content.length) throw new Error("cut short");
    return file.uri;
  } catch {
    if (file) await deleteFile(file.uri);
    return null;
  }
}

/** Deletes a file the app wrote; one that is gone already is fine. */
export async function deleteFile(uri: string): Promise<void> {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // The person moved it, or took the folder back: not ours to insist.
  }
}
