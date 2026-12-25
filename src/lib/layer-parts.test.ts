import { describe, expect, it } from "vitest";
import { awaitsPlace, hasParts, inPart, isAppearance, partsOffered } from "./layer-parts";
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

  // 347 the keys that place an API's points are on Styling only until they are picked
  it("awaits a place here only while the coordinates stand on Styling", () => {
    const tint = section({ key: "tint", part: "styling" });
    const refresh = section({ key: "refresh", part: "data" });
    expect(awaitsPlace([section({ key: "coordinates", part: "styling" }), refresh])).toBe("here");
    expect(awaitsPlace([tint, section({ key: "coordinates", part: "data" }), refresh])).toBeNull();
    expect(awaitsPlace([section({ key: "coordinates" })])).toBeNull();
    expect(awaitsPlace([])).toBeNull();
    expect(awaitsPlace(undefined)).toBeNull();
  });

  // 347 a phone that hides the look but lists no keys left Styling with an opacity alone
  it("awaits a place on the phone where an API layer lists no look", () => {
    const refresh = section({ key: "refresh", part: "data" });
    const icon = section({ key: "icon", part: "general" });
    expect(awaitsPlace([icon, refresh])).toBe("phone");
    expect(awaitsPlace([icon, section({ kind: "details", part: "styling" }), refresh])).toBe("phone");
    expect(awaitsPlace([icon, section({ key: "tint", part: "styling" }), refresh])).toBeNull();
    expect(awaitsPlace([icon])).toBeNull();
    expect(awaitsPlace([section({ key: "refresh" })])).toBeNull();
  });

  // 289 only the layer's light-or-dark choice is the one row
  it("takes light or dark for Appearance's row, and no other choice", () => {
    expect(isAppearance({ kind: "choice", key: "appearance" })).toBe(true);
    expect(isAppearance({ kind: "choice", key: "layerStyle" })).toBe(false);
    expect(isAppearance({ kind: "switch", key: "appearance" })).toBe(false);
  });

  // 327 the app's Details part: the sheet's layout and a server's tap requests leave Styling and Data
  it("files the Details section and the tap requests under Details, and offers it only where they stand", () => {
    const details = section({
      kind: "details",
      part: "styling",
      layout: { assets: [] } as unknown as OptionSection["layout"],
    });
    const asks = section({ key: "identifyRequest", part: "data" });
    const answers = section({ key: "answersFromServer", part: "data" });
    const take = section({ key: "take", part: "data" });
    const look = section({ key: "ink", part: "styling" });
    expect(inPart([details, asks, answers, take, look], "details")).toEqual([details, asks, answers]);
    expect(inPart([details, asks, answers, take, look], "styling")).toEqual([look]);
    expect(inPart([details, asks, answers, take, look], "data")).toEqual([take]);
    expect(partsOffered([look, take])).toEqual(["general", "styling", "data"]);
    expect(partsOffered([look, details])).toEqual(["general", "styling", "details"]);
    expect(partsOffered([look, details, take])).toEqual(["general", "styling", "details", "data"]);
    expect(partsOffered([look, asks])).toEqual(["general", "styling", "details"]);
  });

  // 327 a section that names no key or kind of Details stays where the phone put it
  it("leaves other sections where the phone put them", () => {
    const stray = section({ key: "answersFromServerToo", part: "data" });
    expect(inPart([stray], "details")).toEqual([]);
    expect(inPart([stray], "data")).toEqual([stray]);
  });
});
