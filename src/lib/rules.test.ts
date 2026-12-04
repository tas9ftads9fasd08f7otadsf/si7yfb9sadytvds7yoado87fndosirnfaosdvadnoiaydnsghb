import { describe, expect, it } from "vitest";
import { checkShowWhen, ruleHolds, ruleKeys, ruleLine } from "./rules";
import type { ShowRule, ShowWhen } from "./types";

const holds = (op: string, value: string | undefined, held: string | undefined) =>
  ruleHolds({ key: "k", op, value }, held === undefined ? {} : { k: held });

describe("ruleHolds", () => {
  // 260 numbers compare as numbers, so 5 is 5.0 and 10 is more than 9
  it("compares numbers as numbers", () => {
    expect(holds("is", "5", "5.0")).toBe(true);
    expect(holds("greaterThan", "9", "10")).toBe(true);
    expect(holds("lessThan", "9", "10")).toBe(false);
    expect(holds("isNot", "5", "6")).toBe(true);
  });

  // 260 yes and no are booleans, whatever their case
  it("compares yes and no as booleans", () => {
    expect(holds("is", "yes", "TRUE")).toBe(true);
    expect(holds("is", "no", "false")).toBe(true);
    expect(holds("is", "yes", "no")).toBe(false);
    expect(holds("greaterThan", "no", "yes")).toBe(false);
  });

  // 260 the rest is text, case-insensitively
  it("compares text without regard to case", () => {
    expect(holds("is", "Tram", "tRAM")).toBe(true);
    expect(holds("contains", "ram", "Tram 4")).toBe(true);
    expect(holds("startsWith", "n", "N33")).toBe(true);
    expect(holds("startsWith", "33", "N33")).toBe(false);
    expect(holds("greaterThan", "b", "C")).toBe(true);
    expect(holds("lessThan", "b", "A")).toBe(true);
  });

  // 260 a missing key is empty
  it("reads a missing key as empty", () => {
    expect(holds("isEmpty", undefined, undefined)).toBe(true);
    expect(holds("hasValue", undefined, undefined)).toBe(false);
    expect(holds("isEmpty", undefined, "  ")).toBe(true);
    expect(holds("is", "", undefined)).toBe(true);
    expect(holds("hasValue", undefined, "x")).toBe(true);
  });

  // 260 a newer layout hides rather than shows on an older editor
  it("reads an unknown operator as false", () => {
    expect(holds("matches", "x", "x")).toBe(false);
  });
});

const rules: ShowRule[] = [
  { key: "delay", op: "greaterThan", value: "0" },
  { key: "line", op: "startsWith", value: "N" },
];
const when = (mode: ShowWhen["mode"], match?: ShowWhen["match"]): ShowWhen => ({ mode, match, rules });

describe("checkShowWhen", () => {
  const late = { delay: "5", line: "4" };

  // 260 absent match reads as all
  it("needs every rule for all, and one for any", () => {
    expect(checkShowWhen(when("show"), late)).toEqual({ rules: [true, false], holds: false, shows: false });
    expect(checkShowWhen(when("show", "all"), late).shows).toBe(false);
    expect(checkShowWhen(when("show", "any"), late)).toEqual({ rules: [true, false], holds: true, shows: true });
  });

  // 260 Hide when turns the answer round
  it("hides where the rules hold under Hide when", () => {
    expect(checkShowWhen(when("hide", "any"), late).shows).toBe(false);
    expect(checkShowWhen(when("hide"), late).shows).toBe(true);
  });

  // 260 a mode or match from a newer layout hides, unless there are no rules at all
  it("hides on an unknown mode or match, but shows with empty rules", () => {
    const odd = (extra: object) => ({ ...when("show"), ...extra }) as unknown as ShowWhen;
    expect(checkShowWhen(odd({ mode: "blink" }), late).shows).toBe(false);
    expect(checkShowWhen(odd({ match: "most" }), late).shows).toBe(false);
    expect(checkShowWhen({ mode: "blink" as never, rules: [] }, late).shows).toBe(true);
  });

  // 260 no condition means always, in either mode
  it("shows always without rules or showWhen", () => {
    expect(checkShowWhen(undefined, late).shows).toBe(true);
    expect(checkShowWhen({ mode: "hide", rules: [] }, late).shows).toBe(true);
    expect(checkShowWhen(null, {}).rules).toEqual([]);
  });
});

describe("ruleKeys and ruleLine", () => {
  // 260 a key a rule names stays pickable after the layer drops it
  it("keeps a named key beside the layer's", () => {
    expect(
      ruleKeys(["a", "b"], {
        mode: "show",
        rules: [
          { key: "gone", op: "is" },
          { key: "a", op: "is" },
        ],
      }),
    ).toEqual(["a", "b", "gone"]);
  });

  // 260 the value is left out where the operator takes none
  it("words a rule", () => {
    expect(ruleLine({ key: "delay", op: "greaterThan", value: "0" }, "is more than")).toBe("delay · is more than · 0");
    expect(ruleLine({ key: "note", op: "hasValue", value: "x" }, "has a value")).toBe("note · has a value");
  });
});
