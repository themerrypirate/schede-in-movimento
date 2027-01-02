import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Platform } from "react-native";

import { PUBLISHED_SITE } from "../config";
import { exercisePoses } from "../exercise-images";
import { exerciseName, findExercise } from "../exercises";
import { equipLabel, getLang, GONE, MUSCLE_NAMES, pick } from "../i18n";
import { buildLink, encodePayload, fromBase64Url } from "../share/codec";
import { planToPayload } from "../share/merge";
import { getState } from "../store";
import type { MuscleId, Plan } from "../types";
import { type PdfFonts, planPdf } from "./plan-doc";

const FONTS: Record<keyof PdfFonts, number> = {
  title: require("@expo-google-fonts/barlow-condensed/700Bold/BarlowCondensed_700Bold.ttf"),
  label: require("@expo-google-fonts/barlow-condensed/600SemiBold/BarlowCondensed_600SemiBold.ttf"),
  body: require("@expo-google-fonts/barlow/400Regular/Barlow_400Regular.ttf"),
  strong: require("@expo-google-fonts/barlow/600SemiBold/Barlow_600SemiBold.ttf"),
};

/** The app's icon as it is printed. A square JPEG of its own: when the icon changes, replace this file too. */
const ICON: number = require("@/assets/icon-print.jpg");

async function bytesOf(module: number): Promise<Uint8Array> {
  const asset = Asset.fromModule(module);
  if (Platform.OS === "web") {
    const res = await fetch(asset.uri);
    if (!res.ok) throw new Error(`font ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
  await asset.downloadAsync();
  return new File(asset.localUri ?? asset.uri).bytes();
}

// The pictures come as WebP, which a PDF cannot hold. Kept while the app is open: changing a name makes the document again.
const made = new Map<number, Promise<Uint8Array>>();
function jpegOf(module: number): Promise<Uint8Array> {
  let p = made.get(module);
  if (!p) {
    p = (async () => {
      let asset = Asset.fromModule(module);
      // In the Android build a picture is a resource known by its bare name, which only <Image> can open: it is copied to a file first.
      if (Platform.OS === "android" && !asset.uri.includes(":")) asset = new Asset({ name: asset.name, type: asset.type, hash: asset.hash, uri: `file:///android_res/drawable/${asset.uri}.${asset.type}` });
      if (Platform.OS !== "web") await asset.downloadAsync();
      const image = await ImageManipulator.manipulate(asset.localUri ?? asset.uri).resize({ width: 320 }).renderAsync();
      const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
      return fromBase64Url(base64!.replace(/^data:[^,]*,/, "").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
    })();
    made.set(module, p);
    p.catch(() => made.delete(module));
  }
  return p;
}

export interface PdfChoices { client: string; trainer: string; pictures: boolean; log: boolean }

/** The plan as a PDF. A picture that cannot be read (never seen yet, and no internet) leaves its place to the muscle figure. */
export async function makePlanPdf(plan: Plan, { client, trainer, pictures, log }: PdfChoices): Promise<Uint8Array> {
  const s = getState();
  const lang = getLang();
  const ids = [...new Set(plan.days.flatMap((d) => d.items.map((i) => i.exId)))];
  const [fonts, shots, icon] = await Promise.all([
    Promise.all(Object.values(FONTS).map(bytesOf)),
    pictures ? Promise.all(ids.map(async (id) => [id, await Promise.all(exercisePoses(id).map(jpegOf)).catch(() => [])] as const)) : undefined,
    jpegOf(ICON).catch(() => undefined),
  ]);
  // Paper does not follow the address the app happens to be open at: always the published one.
  const payload = planToPayload(plan, { ...s, settings: { ...s.settings, name: trainer } });
  return planPdf(
    {
      plan, client, trainer, lang, at: Date.now(), log,
      exercise: (id) => {
        const e = findExercise(id, s.customExercises);
        return { name: exerciseName(e, lang, pick(GONE, lang)), muscle: e?.muscle, second: e?.second, tools: e ? equipLabel(e, lang) : "", bare: !e || e.equip === "body" || Boolean(e.kind) };
      },
      muscles: Object.fromEntries(Object.entries(MUSCLE_NAMES).map(([m, names]) => [m, pick(names, lang)])) as Record<MuscleId, string>,
      pictures: shots && new Map(shots),
      icon,
      link: buildLink(PUBLISHED_SITE, encodePayload(payload)),
      site: PUBLISHED_SITE,
    },
    Object.fromEntries(Object.keys(FONTS).map((k, i) => [k, fonts[i]])) as PdfFonts,
  );
}

/** A name the person recognises among their files. */
export function pdfName(plan: Plan, client: string): string {
  const name = [plan.name, client].map((t) => t.replace(/[\\/:*?"<>|\n]+/g, " ").replace(/ +/g, " ").trim()).filter(Boolean).join(" - ").slice(0, 80).trim();
  return `${name || "Forge"}.pdf`;
}
