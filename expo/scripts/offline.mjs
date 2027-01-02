// Run after the web export: writes sw.js, which keeps the app on the device so it opens without internet.
// Usage: node scripts/offline.mjs dist
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const dist = process.argv[2] ?? "dist";
const all = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join("/"));

// Exercise pictures and the font styles the app never shows are kept only once they are seen.
const skip = (f) =>
  /^(404\.html|sw\.js|\.nojekyll|metadata\.json)$/.test(f) ||
  f.endsWith(".map") ||
  f.includes("assets/exercises/") ||
  (f.includes("barlow-condensed") && !/BarlowCondensed_(600SemiBold|700Bold)\./.test(f));
const files = all.filter((f) => !skip(f)).sort();
if (!files.includes("index.html")) throw new Error(`No index.html in ${dist}: run the web export first.`);

// Options says from when the version on screen is.
const page = join(dist, "index.html");
const html = readFileSync(page, "utf8");
if (!html.includes("</head>")) throw new Error("No </head> in index.html.");
writeFileSync(page, html.replace("</head>", `<meta name="built" content="${new Date().toISOString()}"></head>`));

const hash = createHash("sha256");
for (const f of files) hash.update(f).update(readFileSync(join(dist, f)));
const version = hash.digest("hex").slice(0, 12);

const worker = `const FILES = ${JSON.stringify(files)};
const SCOPE = self.registration.scope;
// Other sites may share this address: only caches with our own prefix are ours.
const APP = "app:" + SCOPE + ":";
const CACHE = APP + "${version}";
const SEEN = "seen:" + SCOPE;
const at = (f) => new URL(f, SCOPE).href;
const same = { ignoreVary: true };

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map(async (f) => {
      // A name with its content's hash never changes: reuse the copy already here.
      const kept = /[.-][0-9a-f]{32}\\./.test(f) ? await caches.match(at(f), same) : undefined;
      const res = kept ?? await fetch(at(f), { cache: "no-cache" });
      if (!res.ok) throw new Error(f + " " + res.status);
      await cache.put(at(f), res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // The version before this one stays, for the page that is still open on it.
    const old = (await caches.keys()).filter((k) => k.startsWith(APP) && k !== CACHE);
    await Promise.all(old.slice(0, -1).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(SCOPE)) return;
  event.respondWith((async () => {
    if (req.mode === "navigate") {
      const page = await (await caches.open(CACHE)).match(at("index.html"), same);
      if (!page) return fetch(req);
      // The host lets pages be reused for ten minutes, and Safari then shows the old one without asking here.
      const headers = new Headers(page.headers);
      headers.set("cache-control", "no-store");
      return new Response(page.body, { status: page.status, statusText: page.statusText, headers });
    }
    const kept = (await (await caches.open(CACHE)).match(req, same)) ?? (await caches.match(req, same));
    if (kept) return kept;
    const res = await fetch(req);
    if (res.ok && req.url.startsWith(at("assets/"))) {
      const copy = res.clone();
      event.waitUntil(caches.open(SEEN).then((c) => c.put(req, copy)).catch(() => {}));
    }
    return res;
  })());
});
`;
writeFileSync(join(dist, "sw.js"), worker);
console.log(`sw.js: ${files.length} files, version ${version}`);
