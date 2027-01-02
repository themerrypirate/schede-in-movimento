// Browsers cannot keep a folder to write in: a backup there is a download or the share sheet.
export const foldersAvailable = false;
export async function pickFolder(): Promise<string | null | "failed"> {
  return "failed";
}
export async function writeInFolder(_folder: string, _name: string, _text: string): Promise<string | null> {
  return null;
}
export async function deleteFile(_uri: string): Promise<void> {}
