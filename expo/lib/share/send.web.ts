export const filesAvailable = { share: true, pick: true };

/** "saved": the browser cannot share files, so it was downloaded and the person still has to send it. */
export type ShareOutcome = "shared" | "copied" | "saved" | "cancelled" | "unavailable";

export async function shareText(text: string): Promise<ShareOutcome> {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ text });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "unavailable";
  }
}

export const canPaste = typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function";
/** What was copied last; null when the person refuses. */
export async function pasteText(): Promise<string | null> {
  return navigator.clipboard.readText().catch(() => null);
}
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const shareable = (file: File) => typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
/** Whether this browser can hand a PDF to another app; the others only download it. */
export const canSharePdf = (): boolean => shareable(new File([""], "a.pdf", { type: "application/pdf" }));

export async function shareFile(name: string, content: string | Uint8Array, mimeType = "text/plain"): Promise<ShareOutcome> {
  const file = new File([content as BlobPart], name, { type: mimeType });
  if (shareable(file)) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  return saveFile(name, content, mimeType);
}

/** Downloads a file. */
export async function saveFile(name: string, content: string | Uint8Array, mimeType = "text/plain"): Promise<ShareOutcome> {
  const url = URL.createObjectURL(new File([content as BlobPart], name, { type: mimeType }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "saved";
}

export function pickTextFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      f.text().then(resolve, () => resolve(null));
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
