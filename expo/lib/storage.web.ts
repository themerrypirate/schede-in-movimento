import AsyncStorage from "@react-native-async-storage/async-storage";

import { pack, unpack } from "./pieces";

/** What this tab last read or wrote, as stored. */
const mine = new Map<string, string | null>();

/** The browser's storage for the saved data: long data is squeezed, to stay within what a site may keep. */
export async function readText(key: string): Promise<string | null> {
  const text = await AsyncStorage.getItem(key);
  mine.set(key, text);
  return text == null ? null : unpack(text);
}
export async function writeText(key: string, text: string): Promise<void> {
  const packed = pack(text);
  await AsyncStorage.setItem(key, packed);
  mine.set(key, packed);
}
/** Tells when another tab has written: a shared link opens a new one, and the tab from before must not save its older data over it. */
export function watchText(key: string, changed: (text: string) => void): void {
  const look = async () => {
    const text = await AsyncStorage.getItem(key).catch(() => null);
    if (text == null || text === mine.get(key)) return;
    mine.set(key, text);
    changed(unpack(text));
  };
  window.addEventListener("storage", (e) => {
    if (e.key === key) look();
  });
  // A tab the browser had put to sleep may have missed the event.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") look();
  });
}
export const allKeys = (): Promise<readonly string[]> => AsyncStorage.getAllKeys();
