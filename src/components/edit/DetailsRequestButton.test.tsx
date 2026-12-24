import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailsLayout, LayoutButton } from "@/lib/types";
import { ENGLISH } from "@/lib/words";
import { resetViewer } from "@/store/viewer";
import { FeatureCard } from "../FeatureCard";
import { ButtonFields } from "./DetailsSettings";

const recipe = JSON.stringify({ steps: [{ url: "https://forms.example.org/start" }] }, null, 2);

const button: LayoutButton = {
  id: "q1",
  label: "Who owns it",
  symbol: "globe",
  look: "tinted",
  action: "request",
  hides: false,
  recipe,
};

const kinds = [
  { id: "link", title: "Open link", detail: "Link" },
  { id: "call", title: "Call", detail: "Number" },
];

const layout = (more: DetailsLayout["choices"] = {}) =>
  ({
    sections: [],
    used: 0,
    limit: 10,
    parts: [],
    keys: ["name"],
    offers: [],
    takesTranslations: true,
    takesRules: true,
    words: {
      label: "Label",
      icon: "Icon",
      look: "Look",
      place: "Place",
      withActions: "With action buttons",
      belowRows: "Below the rows",
      whenTapped: "When tapped",
      hidesButton: "Hide when a key is empty",
      requestExample: '{"steps":[]}',
      requestProblem: "These requests do not read yet.",
      requestPDF: "Show the answer as a PDF",
      requestPDFNote: "As A4",
    },
    choices: { buttonKinds: kinds, buttonLooks: [{ id: "tinted", title: "Tinted" }], ...more },
  }) as DetailsLayout;

const newer = () => layout({ requestKind: [{ id: "request", title: "Send requests", detail: "Requests" }] });

function show(shown = newer(), held = button) {
  const send = vi.fn();
  const at = (one: LayoutButton) => <ButtonFields button={one} place={{ button: "q1" }} layout={shown} send={send} />;
  const { rerender } = render(at(held));
  return { send, relist: (one: LayoutButton) => rerender(at(one)) };
}

const type = (text: string) => {
  const field = screen.getByRole("textbox", { name: "Requests" });
  fireEvent.input(field, { target: { value: text } });
  fireEvent.change(field, { target: { value: text } });
  field.dispatchEvent(new Event("change", { bubbles: true }));
  return field as HTMLTextAreaElement;
};

describe("A request button in the Details editor", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.restoreAllMocks());

  // 342 the picker showed such a button as Open link
  it("is listed by its own kind with its recipe", () => {
    show();
    expect((screen.getByRole("combobox", { name: "When tapped" }) as HTMLSelectElement).value).toBe("request");
    expect((screen.getByRole("textbox", { name: "Requests" }) as HTMLTextAreaElement).value).toBe(recipe);
    expect(screen.queryByRole("textbox", { name: "Link" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  // 342
  it("keeps its kind and leaves the recipe out when its look changes", () => {
    const { send } = show();
    fireEvent.click(screen.getByRole("switch", { name: "Hide when a key is empty" }));
    expect(send.mock.lastCall?.[0]).toMatchObject({ details: "button", action: "request", hides: "1" });
    expect(send.mock.lastCall?.[0]).not.toHaveProperty("recipe");
  });

  // 342
  it("sends a recipe that reads", () => {
    const { send } = show();
    type('{ "steps": [ { "url": "https://x.org/{name}" } ] }');
    expect(send).toHaveBeenLastCalledWith(
      expect.objectContaining({ action: "request", recipe: '{"steps":[{"url":"https://x.org/{name}"}]}' }),
    );
  });

  // 342
  it("keeps what is typed and sends nothing while the recipe does not read", () => {
    const { send } = show();
    const field = type('{"steps":[');
    expect(send).not.toHaveBeenCalled();
    expect(field.value).toBe('{"steps":[');
    expect(screen.getByRole("alert").textContent).toBe("These requests do not read yet.");
    expect((screen.getByRole("switch", { name: "Show the answer as a PDF" }) as HTMLInputElement).disabled).toBe(true);
  });

  // 342
  it("writes the PDF switch into the recipe and takes it out again", () => {
    const { send, relist } = show();
    const pdf = () => screen.getByRole("switch", { name: "Show the answer as a PDF" }) as HTMLInputElement;
    expect(pdf().checked).toBe(false);
    fireEvent.click(pdf());
    const wanted = JSON.parse(send.mock.lastCall?.[0].recipe);
    expect(wanted).toEqual({ ...JSON.parse(recipe), asPDF: true });
    relist({ ...button, recipe: JSON.stringify(wanted, null, 2) });
    expect(pdf().checked).toBe(true);
    fireEvent.click(pdf());
    expect(JSON.parse(send.mock.lastCall?.[0].recipe)).toEqual(JSON.parse(recipe));
  });

  // 342
  it("asks for the requests of a button that has none yet", () => {
    const { send } = show(newer(), { ...button, recipe: undefined });
    expect(screen.getByRole("textbox", { name: "Requests" }).getAttribute("placeholder")).toBe('{"steps":[]}');
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(send).not.toHaveBeenCalled();
  });

  // 342 a new label made an older phone take the button for a link and lose its requests
  it.each([
    ["an older phone's request button", layout(), button],
    ["a newer app's kind", newer(), { ...button, action: "someday" }],
  ])("offers %s only what keeps it whole", (_, shown, held) => {
    const { send } = show(shown, held);
    expect(screen.getByText(ENGLISH.buttonInApp)).toBeTruthy();
    for (const name of ["Label", "Link", "Requests"]) expect(screen.queryByRole("textbox", { name })).toBeNull();
    for (const name of ["When tapped", "Look"]) expect(screen.queryByRole("combobox", { name })).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Place" }), { target: { value: "belowRows" } });
    expect(send).toHaveBeenCalledExactlyOnceWith({ details: "buttonPlace", button: "q1" });
  });

  // 342
  it("shows on the tap card as words, not as a control", () => {
    const block = { kind: "rows", rows: [{ title: "Who owns it", value: "Works in the app" }] };
    render(<FeatureCard properties={{}} layer="Parcels" details={{ sections: [{ blocks: [block] }], keys: [] }} />);
    expect(screen.getByText("Works in the app")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
