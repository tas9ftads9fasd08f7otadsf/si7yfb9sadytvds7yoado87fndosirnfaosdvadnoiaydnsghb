import { describe, expect, it } from "vitest";
import { readRecipe, withPDF } from "./request-recipe";

const step = { url: "https://x.org/{id}" };
const written = (recipe: unknown) => JSON.stringify(recipe);

// 342 the phone refuses what `DetailRequest.read` cannot run, so the page never sends it
describe("a request recipe", () => {
  it.each([
    ["one step", { steps: [step] }],
    [
      "every field",
      {
        lookups: [{ url: "https://g.org/{lat}", key: "area", path: "a.0.b" }],
        steps: [
          {
            ...step,
            method: "post",
            headers: { "X-Ä": "{name}" },
            form: { q: "Ľ" },
            body: "{}",
            carry: ["*"],
            take: [{ key: "t", from: "input", path: "t" }],
          },
        ],
        asPDF: true,
      },
    ],
    ["nulls where the phone takes none", { lookups: null, asPDF: null, steps: [{ ...step, method: null }] }],
    [
      "twenty steps and six lookups",
      {
        steps: Array(20).fill(step),
        lookups: Array(6).fill({ url: "u", key: "k", path: "p" }),
      },
    ],
    ["a field of a newer app", { steps: [{ ...step, waits: 2 }], someday: 1 }],
  ])("reads %s", (_, recipe) => {
    expect(readRecipe(written(recipe))).toEqual(recipe);
  });

  it.each([
    ["nothing", ""],
    ["cut JSON", '{"steps":[{"url":"https://x.org/"'],
    ["a list", "[]"],
    ["null", "null"],
    ["no steps", "{}"],
    ["empty steps", written({ steps: [] })],
    ["steps by name", written({ steps: { a: step } })],
    ["a step without an address", written({ steps: [{ method: "GET" }] })],
    ["a blank address", written({ steps: [{ url: "" }] })],
    ["an unknown method", written({ steps: [{ ...step, method: "TRACE" }] })],
    ["a form of numbers", written({ steps: [{ ...step, form: { a: 1 } }] })],
    ["headers as a list", written({ steps: [{ ...step, headers: ["a"] }] })],
    ["a take without a path", written({ steps: [{ ...step, take: [{ key: "a", from: "json" }] }] })],
    ["carry as text", written({ steps: [{ ...step, carry: "*" }] })],
    ["twenty-one steps", written({ steps: Array(21).fill(step) })],
    ["seven lookups", written({ steps: [step], lookups: Array(7).fill({ url: "u", key: "k", path: "p" }) })],
    ["a PDF wish in words", written({ steps: [step], asPDF: "yes" })],
  ])("refuses %s", (_, text) => {
    expect(readRecipe(text)).toBeNull();
  });

  it("writes the PDF wish only where it is set", () => {
    const recipe = { steps: [step], someday: 1 };
    expect(withPDF(recipe, true)).toEqual({ ...recipe, asPDF: true });
    expect(withPDF({ ...recipe, asPDF: true }, false)).toEqual(recipe);
  });
});
