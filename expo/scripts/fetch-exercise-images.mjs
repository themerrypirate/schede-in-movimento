// Scarica le pose degli esercizi (RepDB, piano gratuito) in assets/exercises, che git ignora.
// Parte da solo dopo l'installazione; con --strict si ferma se ne manca una (usato dalla pubblicazione).
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "assets", "exercises");
const { source, exercises } = JSON.parse(readFileSync(join(root, "lib", "exercise-images.json"), "utf8"));
const catalog = JSON.parse(readFileSync(join(root, "lib", "catalog.json"), "utf8"));
const slugs = [...new Set([...Object.values(exercises), ...Object.values(catalog).flat().map(([id]) => exercises[id] ?? id)])];
const missing = [];

async function get(name) {
  const file = join(out, `${name}.webp`);
  if (existsSync(file)) return true;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(`${source}${name}.webp`);
      if (res.status === 404) return false;
      if (!res.ok) throw new Error(String(res.status));
      writeFileSync(`${file}.tmp`, Buffer.from(await res.arrayBuffer()));
      renameSync(`${file}.tmp`, file);
      return true;
    } catch {
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  return false;
}

async function exercise(slug) {
  // Two poses, or a single "main" one for holds.
  if (existsSync(join(out, `${slug}-main.webp`))) return;
  const [start, peak] = [await get(`${slug}-start`), await get(`${slug}-peak`)];
  if (start && peak) return;
  if (start || peak || !(await get(`${slug}-main`))) missing.push(slug);
}

const queue = [...slugs];
await Promise.all(Array.from({ length: 16 }, async () => {
  for (let s = queue.shift(); s; s = queue.shift()) await exercise(s);
}));
console.log(`Immagini degli esercizi: ${slugs.length - missing.length} su ${slugs.length}`);
if (missing.length) {
  console.warn(`Mancano: ${missing.join(", ")}`);
  if (process.argv.includes("--strict")) process.exit(1);
}
