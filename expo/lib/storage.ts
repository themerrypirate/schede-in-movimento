import AsyncStorage from "@react-native-async-storage/async-storage";

import { readPieces, writePieces } from "./pieces";

/** The phone's storage for the saved data, however long it gets. */
export const readText = (key: string): Promise<string | null> => readPieces(AsyncStorage, key);
export const writeText = (key: string, text: string): Promise<void> => writePieces(AsyncStorage, key, text);
export const allKeys = (): Promise<readonly string[]> => AsyncStorage.getAllKeys();
