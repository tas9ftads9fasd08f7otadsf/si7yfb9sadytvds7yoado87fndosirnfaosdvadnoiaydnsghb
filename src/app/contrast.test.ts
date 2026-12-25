import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
const LEGIBLE = 4.5;
const MAP_COLOURS = ["water", "red", "orange", "yellow", "green", "mint", "teal", "indigo", "purple", "gray", "sand"];

type Colour = [number, number, number];

function tokensUnder(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  return new Map([...block.matchAll(/--([\w-]+): ([^;]+);/g)].map((each) => [each[1] ?? "", each[2] ?? ""]));
}

const light = tokensUnder(":root");
const themes = {
  light,
  "dark by the computer": tokensUnder(':root:not([data-theme="light"])'),
  "dark by the switch": tokensUnder(':root[data-theme="dark"]'),
};

const parsed = (hex: string): Colour =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as unknown as Colour;

function luminance(colour: Colour): number {
  const [red, green, blue] = colour.map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as Colour;
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: Colour, other: Colour): number {
  const [darker, lighter] = [luminance(one), luminance(other)].sort((a, b) => a - b) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}

const over = (colour: Colour, share: number, ground: Colour): Colour =>
  colour.map((channel, at) => channel * share + (ground[at] ?? 0) * (1 - share)) as Colour;

// 340 bug: the map colours read 3.6 to 4.5 on their own tint, and the grey 4.4 on a picked row
describe.each(Object.entries(themes))("the palette, %s", (_, theme) => {
  const colour = (name: string) => parsed(theme.get(name) ?? "");
  const tint = Number.parseFloat(theme.get("tint") ?? "") / 100;

  it.each(MAP_COLOURS)("%s is legible on its own tint, over a card and the page", (name) => {
    const ink = colour(`c-${name}`);
    for (const ground of ["card", "ground"])
      expect(contrast(ink, over(ink, tint, colour(ground))), ground).toBeGreaterThanOrEqual(LEGIBLE);
  });

  it("the grey text is legible on a card, the page and a picked row", () => {
    const picked = over(colour("c-water"), tint, colour("card"));
    for (const ground of [colour("card"), colour("ground"), picked])
      expect(contrast(colour("sub"), ground)).toBeGreaterThanOrEqual(LEGIBLE);
  });

  it("danger and the accent are legible, and text on the accent too", () => {
    for (const name of ["danger", "accent"])
      expect(contrast(colour(name), colour("card")), name).toBeGreaterThanOrEqual(LEGIBLE);
    expect(contrast(colour("on-accent"), colour("accent"))).toBeGreaterThanOrEqual(LEGIBLE);
  });
});
