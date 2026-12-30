import { expect, test } from "bun:test";

import { type KeyValue, pack, readPieces, split, unpack, writePieces } from "./pieces";

function memory(failAt = Infinity) {
  const data = new Map<string, string>();
  let writes = 0;
  const kv: KeyValue & { data: Map<string, string>; failAt: number } = {
    data,
    failAt,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      if (++writes >= kv.failAt) throw new Error("full");
      data.set(k, v);
    },
    getAllKeys: async () => [...data.keys()],
    multiRemove: async (ks) => ks.forEach((k) => data.delete(k)),
  };
  return kv;
}

test("a long text comes back whole, and earlier pieces are cleared", async () => {
  const kv = memory();
  const a = "à💪b".repeat(50);
  await writePieces(kv, "k", a, 7);
  expect(Math.max(...[...kv.data.entries()].filter(([k]) => k.includes(":part:")).map(([, v]) => v.length))).toBeLessThanOrEqual(7);
  expect(await readPieces(kv, "k")).toBe(a);
  await writePieces(kv, "k", `${a}!`, 7);
  expect(await readPieces(kv, "k")).toBe(`${a}!`);
  await writePieces(kv, "k", "short", 7);
  expect([...kv.data.entries()]).toEqual([["k", "short"]]);
});

test("a write that fails halfway leaves the old text as it was", async () => {
  const kv = memory();
  await writePieces(kv, "k", "old text, already in pieces", 7);
  const before = [...kv.data.entries()];
  kv.failAt = 8;
  await expect(writePieces(kv, "k", "x".repeat(60), 7)).rejects.toThrow();
  expect([...kv.data.entries()]).toEqual(before);
  expect(await readPieces(kv, "k")).toBe("old text, already in pieces");
});

test("data saved before pieces existed is read as it is; copies of damaged data stay", async () => {
  const kv = memory();
  kv.data.set("k", '{"v":1}');
  kv.data.set("k:broken:1", "x");
  expect(await readPieces(kv, "k")).toBe('{"v":1}');
  await writePieces(kv, "k", "y".repeat(20), 7);
  expect(kv.data.get("k:broken:1")).toBe("x");
});

test("an emoji is never cut in half", () => {
  for (const p of split("a💪💪b", 2)) expect(p.isWellFormed()).toBe(true);
});

test("squeezed text opens again; a damaged one comes back untouched", () => {
  const t = '{"n":"perché 💪"}'.repeat(100);
  expect(pack(t, 100).length).toBeLessThan(t.length / 5);
  expect(unpack(pack(t, 100))).toBe(t);
  expect(unpack(pack("breve"))).toBe("breve");
  expect(unpack("z:AAAA!!")).toBe("z:AAAA!!");
});
