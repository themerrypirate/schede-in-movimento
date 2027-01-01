// The icons the app draws, found in its source: [Material name, filled]. Run with bun (it reads a .ts file).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import symbols from "../node_modules/expo-symbols/build/android/symbols.json";
import { materialSymbol } from "../lib/symbols";

const root = join(import.meta.dirname, "..");

export function iconNames() {
  const found = new Set();
  for (const dir of ["app", "components", "lib"])
    for (const f of readdirSync(join(root, dir), { recursive: true })) {
      // Only what the browser version can load; the table itself names far more icons than are used.
      if (!/\.tsx?$/.test(f) || /\.(ios|android|test)\./.test(f) || (dir === "lib" && f === "symbols.ts")) continue;
      const text = readFileSync(join(root, dir, f), "utf8");
      for (const [, name] of text.matchAll(/"([a-z][a-z0-9.]*)"/g)) {
        const md = materialSymbol(name);
        if (md) found.add(`${md}${name.endsWith(".fill") ? " filled" : ""}`);
      }
      // Material names given directly: after their platform, or anywhere when the underscore gives them away.
      for (const [, name] of text.matchAll(/\b(?:android|web|md): "([a-z0-9_]+)"/g)) if (name in symbols) found.add(name);
      for (const [, name] of text.matchAll(/"([a-z0-9]+_[a-z0-9_]+)"/g)) if (name in symbols) found.add(name);
    }
  return [...found].sort();
}

if (import.meta.main) console.log(iconNames().join("\n"));
