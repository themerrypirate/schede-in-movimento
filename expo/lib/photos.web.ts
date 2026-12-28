import { useEffect, useState } from "react";

import { newId } from "./id";

// In the browser, pictures live in the browser's own database on this device (IndexedDB), shrunk first.
export const photoSources = { camera: false, library: true };

export type PhotoSource = "camera" | "library";
export type PickResult = { file: string } | { error: "cancelled" | "denied" | "unavailable" | "failed" };

const MAX_SIDE = 1600;

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("allenamenti-photos", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("photos");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = fn(d.transaction("photos", mode).objectStore("photos"));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function chooseFile(): Promise<globalThis.File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

async function shrink(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/jpeg", 0.82));
}

export async function pickPhoto(_source: PhotoSource): Promise<PickResult> {
  const picked = await chooseFile();
  if (!picked) return { error: "cancelled" };
  try {
    const name = `${newId()}.jpg`;
    const blob = await shrink(picked);
    await run("readwrite", (s) => s.put(blob, name));
    return { file: name };
  } catch {
    return { error: "failed" };
  }
}

const urls = new Map<string, string>();

export function usePhotoUri(file: string | undefined): string | null {
  const [uri, setUri] = useState<string | null>(file ? urls.get(file) ?? null : null);
  useEffect(() => {
    if (!file) return setUri(null);
    const known = urls.get(file);
    if (known) return setUri(known);
    let live = true;
    run<Blob | undefined>("readonly", (s) => s.get(file))
      .then((blob) => {
        if (!blob) return;
        const url = urls.get(file) ?? URL.createObjectURL(blob);
        urls.set(file, url);
        if (live) setUri(url);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [file]);
  return uri;
}

export async function sweepPhotos(keep: string[]): Promise<void> {
  const names = await run("readonly", (s) => s.getAllKeys());
  for (const n of names) if (typeof n === "string" && !keep.includes(n)) await run("readwrite", (s) => s.delete(n));
}
