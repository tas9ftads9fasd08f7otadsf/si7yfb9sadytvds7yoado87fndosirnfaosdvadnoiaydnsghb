import { describe, expect, it } from "vitest";
import {
  addressIn,
  avalancheOf,
  bulletinRegions,
  isBulletins,
  labelsOf,
  listedParts,
  languageOf,
  languagesOf,
  movedPart,
  readingBulletins,
  readingNoBulletins,
  shownParts,
  switchedPart,
} from "./avalanche";
import type { APIReading } from "./types";

const EUREGIO = "https://avalanche.report/bulletins/latest/EUREGIO_en_CAAMLv6.json";
const SLF = "https://aws.slf.ch/api/bulletin/caaml/de/json";

const bulletin = (regions: string[], level = "considerable") => ({
  bulletinID: regions.join(","),
  regions: regions.map((regionID) => ({ regionID })),
  dangerRatings: [{ mainValue: level }],
});

const plain: APIReading = {
  itemsPath: "bulletins",
  spelling: "position",
  latitudeKey: "",
  longitudeKey: "",
  positionKey: "",
  nameKey: "name",
  refreshSeconds: null,
};

describe("avalanche bulletins", () => {
  // 267 the regions a CAAML v6 answer rates, however it holds its bulletins
  it("counts the rated regions of a collection, a list or one bulletin", () => {
    const answer = { bulletins: [bulletin(["AT-07-12", "AT-07-13"]), bulletin(["AT-07-13", "IT-32-BZ-01"])] };
    expect(bulletinRegions(answer)).toBe(3);
    expect(bulletinRegions([bulletin(["CH-1111"])])).toBe(1);
    expect(bulletinRegions(bulletin(["CH-1111"]))).toBe(1);
    expect(isBulletins(answer)).toBe(true);
  });

  // 267 a station network, a bulletin without a level or without regions is none
  it("refuses answers that are not bulletins", () => {
    expect(isBulletins({ type: "FeatureCollection", features: [{ id: "a", properties: { HS: 3 } }] })).toBe(false);
    expect(isBulletins({ bulletins: [bulletin(["AT-07-12"], "extreme")] })).toBe(false);
    expect(isBulletins({ bulletins: [{ regions: [], dangerRatings: [{ mainValue: "low" }] }] })).toBe(false);
    expect(isBulletins(null)).toBe(false);
  });

  // 267 the reading the core writes: its keys, half an hour's refresh and the last answer kept
  it("reads bulletins as the core does, and stops reading them", () => {
    const read = readingBulletins(plain, { shown: "above", labels: "number" });
    expect(read.nameKey).toBe("riki_name");
    expect(read.colourKey).toBe("riki_color");
    expect(read.refreshSeconds).toBe(1800);
    expect(read.keepsLastAnswer).toBe(true);
    expect(avalancheOf(read)).toEqual({ shown: "above", labels: "number" });
    expect(readingBulletins({ ...plain, refreshSeconds: 600 }, { shown: "highest" }).refreshSeconds).toBe(600);
    const stopped = readingNoBulletins(read);
    expect(avalancheOf(stopped)).toBeNull();
    expect(stopped.nameKey).toBeNull();
  });

  // 267 an unknown level part reads as the day's highest, and labels as icons
  it("falls back to the day's highest and to icons", () => {
    const read = { ...plain, avalanche: { shown: "evening", outlines: "x/{file}" } };
    expect(avalancheOf(read)).toEqual({ shown: "highest", outlines: "x/{file}" });
    expect(labelsOf({ shown: "highest" })).toBe("icon");
    expect(avalancheOf(plain)).toBeNull();
  });

  // 267 Euregio's and SLF's languages, the address's own first where the list lacks it
  it("offers the languages of the address's service", () => {
    expect(languageOf(EUREGIO)).toBe("en");
    expect(languagesOf(EUREGIO)).toEqual(["en", "de", "it", "fr", "es", "ca", "oc", "sl"]);
    expect(languagesOf(SLF)).toEqual(["de", "fr", "it", "en"]);
    expect(languagesOf("https://example.org/bulletins/rm/latest.json")).toEqual(["rm"]);
    expect(languagesOf("https://example.org/bulletins.json?lang=en")).toBeNull();
  });

  // 267 only the language changes, the last one in the path
  it("writes the address in another language", () => {
    expect(addressIn(EUREGIO, "de")).toBe("https://avalanche.report/bulletins/latest/EUREGIO_de_CAAMLv6.json");
    expect(addressIn(SLF, "fr")).toBe("https://aws.slf.ch/api/bulletin/caaml/fr/json");
    expect(addressIn("https://example.org/a.json", "de")).toBe("https://example.org/a.json");
  });
});

describe("the bulletin card's parts", () => {
  const all = ["danger", "problems", "highlights", "link"];

  // 267 a part switched off is listed last and comes back there; all on in order stores nothing
  it("switches a part off and back on", () => {
    const off = switchedPart({}, "problems", false, all);
    expect(off.parts).toEqual(["danger", "highlights", "link"]);
    expect(listedParts(off, all).at(-1)).toBe("problems");
    expect(switchedPart(off, "problems", true, all).parts).toEqual(["danger", "highlights", "link", "problems"]);
    expect(switchedPart(switchedPart({}, "link", false, all), "link", true, all).parts).toBeNull();
  });

  // 267 the browser moves a part by a place, and keeps a part a newer app added
  it("moves a shown part and keeps unknown ones", () => {
    const card = { parts: ["danger", "problems", "avalancheRose"], link: "x" };
    expect(movedPart(card, "problems", -1, all)).toEqual({ parts: ["problems", "danger", "avalancheRose"], link: "x" });
    expect(movedPart(card, "danger", -1, all)).toBe(card);
    expect(shownParts(card, all)).toEqual(["danger", "problems"]);
  });
});
