import { describe, expect, it } from "vitest";
import { COUNTRY_LIMIT, countriesAfter, listedCountries, pickedCountries } from "./shown-in";

const OPTIONS = [
  { id: "AT", title: "Austria", detail: "🇦🇹" },
  { id: "CH", title: "Switzerland", detail: "🇨🇭" },
  { id: "CZ", title: "Czechia", detail: "🇨🇿" },
  { id: "SK", title: "Slovakia", detail: "🇸🇰" },
  { id: "CI", title: "Côte d’Ivoire", detail: "🇨🇮" },
];

describe("pickedCountries", () => {
  // 280 LMK-004C: one row per input, so a missing edge shows
  it.each([
    [null, []],
    [undefined, []],
    ["", []],
    [",", []],
    ["CH", ["CH"]],
    ["AT,CH", ["AT", "CH"]],
    [" at , ch ", ["AT", "CH"]],
    ["CH,CH,AT", ["CH", "AT"]],
  ] as const)("reads %j as %j", (value, codes) => {
    expect(pickedCountries(value)).toEqual(codes);
  });
});

describe("countriesAfter", () => {
  // 280 LMK-004C: switching a country on adds its code, sorted, as the phone stores them
  it("adds a country, sorted", () => {
    expect(countriesAfter("CH", "AT", true)).toBe("AT,CH");
    expect(countriesAfter("", "ch", true)).toBe("CH");
  });

  // 280 LMK-004C: switching the last one off sends empty, which the phone reads as everywhere
  it("removes a country, the last one leaving everywhere", () => {
    expect(countriesAfter("AT,CH", "AT", false)).toBe("CH");
    expect(countriesAfter("CH", "CH", false)).toBe("");
    expect(countriesAfter(null, "CH", false)).toBe("");
  });

  // 280 LMK-004C: a country switched on twice, or off when it was not picked, changes nothing
  it("is the same called twice", () => {
    expect(countriesAfter("CH", "CH", true)).toBe("CH");
    expect(countriesAfter("CH", "AT", false)).toBe("CH");
  });

  // 280 LMK-004C: the limit is the phone's; the browser locks past it rather than send more
  it("names the phone's limit", () => {
    expect(COUNTRY_LIMIT).toBe(60);
  });
});

describe("listedCountries", () => {
  const ids = (value: string, query: string) => listedCountries(OPTIONS, value, query).map((one) => one.id);

  // 280 LMK-004C: with nothing searched only the picked countries show, in the phone's order
  it("lists only the picked countries until a search", () => {
    expect(ids("", "")).toEqual([]);
    expect(ids("SK,AT", "")).toEqual(["AT", "SK"]);
    expect(ids("SK", "   ")).toEqual(["SK"]);
  });

  // 280 LMK-004C: a search adds the others it matches by name or by code, after the picked
  it("adds what a search matches after the picked", () => {
    expect(ids("CH", "slov")).toEqual(["CH", "SK"]);
    expect(ids("", "at")).toEqual(["AT"]);
    expect(ids("CH", "SWITZ")).toEqual(["CH"]);
    expect(ids("", "nowhere")).toEqual([]);
  });

  // 280 LMK-004C: accents and case do not hide a country
  it("folds accents and case", () => {
    expect(ids("", "cote")).toEqual(["CI"]);
    expect(ids("", "CÔTE")).toEqual(["CI"]);
  });

  // 280 LMK-004C: a code the phone no longer offers is not drawn as a row
  it("skips a picked code with no option", () => {
    expect(ids("XX,AT", "")).toEqual(["AT"]);
    expect(listedCountries([], "AT", "aus")).toEqual([]);
  });
});
