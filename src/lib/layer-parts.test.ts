import { describe, expect, it } from "vitest";
import { hasParts, inPart, isAppearance, partsOffered } from "./layer-parts";
import type { OptionSection } from "./types";

const section = (extra: Partial<OptionSection>): OptionSection => ({ kind: "switch", ...extra });

describe("layer parts", () => {
  // 289 a layer the phone lists no options for still has its General and Styling
  it("offers General and Styling always, Data only where a section stands on it", () => {
    expect(partsOffered(undefined)).toEqual(["general", "styling"]);
    expect(partsOffered([])).toEqual(["general", "styling"]);
    expect(partsOffered([section({ part: "styling" })])).toEqual(["general", "styling"]);
    expect(partsOffered([section({ part: "styling" }), section({ part: "data" })])).toEqual([
      "general",
      "styling",
      "data",
    ]);
  });

  // 289 an older phone sends no part: the page keeps its one column rather than guess
  it("tabs only where every section names its part", () => {
    expect(hasParts(undefined)).toBe(true);
    expect(hasParts([])).toBe(true);
    expect(hasParts([section({ part: "data" }), section({ part: "styling" })])).toBe(true);
    expect(hasParts([section({ part: "data" }), section({})])).toBe(false);
    expect(hasParts([section({})])).toBe(false);
  });

  // 289 a tab holds its own sections, and General none the phone sends
  it("holds a tab to its own sections", () => {
    const a = section({ key: "a", part: "styling" });
    const b = section({ key: "b", part: "data" });
    expect(inPart([a, b], "styling")).toEqual([a]);
    expect(inPart([a, b], "data")).toEqual([b]);
    expect(inPart([a, b], "general")).toEqual([]);
  });

  // 289 only the layer's light-or-dark choice is the one row
  it("takes light or dark for Appearance's row, and no other choice", () => {
    expect(isAppearance({ kind: "choice", key: "appearance" })).toBe(true);
    expect(isAppearance({ kind: "choice", key: "layerStyle" })).toBe(false);
    expect(isAppearance({ kind: "switch", key: "appearance" })).toBe(false);
  });
});
