import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const FOLDER = path.join(__dirname, "../../public/eaws");
const LEVELS = ["1", "2", "3", "4-5"];
const PROBLEMS = [
  "new-snow",
  "wind-slab",
  "persistent-weak-layer",
  "wet-snow",
  "gliding-snow",
  "cornices",
  "no-distinct-avalanche-problem",
];
/** The names maps-core's `AvalancheIcons` gives, which rikimaps' `tools/eaws-icons.py` writes here. */
const NAMES = [
  ...["dry", "wet"].flatMap((snow) => LEVELS.map((level) => `eaws-danger-${snow}-${level}`)),
  "eaws-danger-no-rating",
  ...PROBLEMS.flatMap((problem) => [`eaws-problem-${problem}`, `eaws-problem-${problem}-grey`]),
];

describe("the EAWS's icons", () => {
  // 270 AVB-013C each level, wet and dry, and each problem has its icon, all under 250 KB
  it("are every icon the core names, as SVG, under the budget", () => {
    expect(NAMES).toHaveLength(23);
    const files = readdirSync(FOLDER).filter((file) => file.endsWith(".svg"));
    expect(files.sort()).toEqual(NAMES.map((name) => `${name}.svg`).sort());
    for (const file of files) expect(readFileSync(path.join(FOLDER, file), "utf8")).toMatch(/^<svg [^>]*viewBox=/);
    const bytes = files.reduce((sum, file) => sum + statSync(path.join(FOLDER, file)).size, 0);
    expect(bytes).toBeLessThan(250_000);
  });

  // 270 AVB-013C the EAWS asks to be credited wherever its icons are shown
  it("come with the EAWS's credit", () => {
    expect(readFileSync(path.join(FOLDER, "CREDIT.txt"), "utf8")).toContain("EAWS");
  });
});
