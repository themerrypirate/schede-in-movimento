import AsyncStorage from "@react-native-async-storage/async-storage";

import { pack, unpack } from "./pieces";

/** The browser's storage for the saved data: long data is squeezed, to stay within what a site may keep. */
export async function readText(key: string): Promise<string | null> {
  const text = await AsyncStorage.getItem(key);
  return text == null ? null : unpack(text);
}
export const writeText = async (key: string, text: string): Promise<void> => AsyncStorage.setItem(key, pack(text));
export const allKeys = (): Promise<readonly string[]> => AsyncStorage.getAllKeys();
