import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.join(process.cwd(), "src/app/layer-parts.css"), "utf8");
const rules = [...css.matchAll(/(^|\})\s*([^{}@/][^{}]*)\{/g)].map((one) => (one[2] ?? "").trim());

// 301 the card and the tabs also stand on a server's page, where #editBody is not their host
describe("the layer card's and tabs' styles", () => {
  const own = rules.filter((one) => /\.layer-(card|parts)\b/.test(one));

  it("has rules for the card and the tabs", () => {
    expect(own.length).toBeGreaterThanOrEqual(8);
  });

  it("scopes each to the edit page and to a server's page alike", () => {
    for (const selector of own) expect(selector, selector).toMatch(/^:is\(#editBody, #serverBody\) \.layer-/);
  });

  it("stacks the name over the kind and sizes the tile", () => {
    expect(css).toMatch(/\.layer-card \.words \{[^}]*flex-direction: column/);
    expect(css).toMatch(/\.layer-card \.mark \{[^}]*width: 44px/);
  });
});
