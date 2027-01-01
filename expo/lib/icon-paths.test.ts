import { expect, test } from "bun:test";

import { iconNames } from "../scripts/icon-names.mjs";
import paths from "./icon-paths.json";

test("every icon in the source has its outline for the browser version", () => {
  // Missing one? See scripts/icon-paths.py.
  expect(iconNames().filter((n) => !(n in paths))).toEqual([]);
});
