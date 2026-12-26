import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailsLayout, ShowWhen } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { DetailsLayoutPanel } from "./DetailsLayoutPanel";

const words = {
  addContent: "Add content",
  name: "Name",
  value: "Value",
  label: "Label",
  link: "Link",
  heading: "Title",
  used: "2 of 10",
  full: "Full",
  look: "Look",
  hidesText: "Hide when empty",
  hidesButton: "Hide when a key is empty",
  icon: "Icon",
  place: "Place",
  whenTapped: "When tapped",
  header: "Header",
  card: "Card",
  rules: "Rules",
  showWhen: "Show when",
  showAlways: "Always",
  showOnlyWhen: "Only when",
  showHideWhen: "Hide when",
  rulesMatch: "Match",
  matchAll: "All rules",
  matchAny: "Any rule",
  rulesCount: "{count} rules",
  ruleKey: "Key",
  ruleOp: "Operator",
  ruleValue: "Value of rule",
  addRule: "Add a rule",
  removeRule: "Remove rule",
  checkWithPoint: "Check with a point",
  ruleHolds: "holds",
  ruleFails: "does not hold",
  pointShows: "This point shows the block",
  pointHides: "This point hides the block",
};

const rules: ShowWhen = {
  mode: "show",
  match: "any",
  rules: [
    { key: "delay", op: "greaterThan", value: "0" },
    { key: "line", op: "startsWith", value: "N" },
  ],
};

const layout = (showWhen?: ShowWhen): DetailsLayout => ({
  sections: [
    {
      name: "Section 1",
      blocks: [
        {
          handle: "t1",
          kind: "text",
          name: "Text",
          value: "{note}",
          style: "box",
          counts: true,
          settings: { icon: false, hides: true },
          showWhen,
        },
      ],
    },
  ],
  used: 1,
  limit: 10,
  parts: [],
  keys: ["delay", "line", "note"],
  offers: [],
  takesRules: true,
  choices: {
    ruleOps: [
      { id: "greaterThan", title: "is more than" },
      { id: "startsWith", title: "starts with" },
      { id: "is", title: "is" },
      { id: "hasValue", title: "has a value" },
    ],
  },
  samples: [
    { caption: "Line 4", properties: { line: "4", delay: "5" } },
    { caption: "Line N33", properties: { line: "N33", delay: "0" } },
  ],
  words,
});

const asked = () => {
  const ask = vi.fn((input: RequestInfo | URL) => new Promise<Response>(() => void input));
  vi.stubGlobal("fetch", ask);
  return () => new URLSearchParams(String(ask.mock.calls.at(-1)?.[0]).split("?")[1]);
};

let again: (listed: DetailsLayout) => void;

const show = (shown: DetailsLayout) => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  const panel = (now: DetailsLayout) => (
    <DetailsLayoutPanel layout={now} scoped={(query) => ({ layer: "L", ...query })} />
  );
  const { rerender } = render(panel(shown));
  again = (listed) => rerender(panel(listed));
  fireEvent.click(screen.getByRole("button", { name: /^Text/ }));
};

describe("Show when", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 260 a block with no rules says Always
  it("says Always on a block with no rules, and opens on its Rules row", () => {
    show(layout());
    const row = screen.getByRole("button", { name: "Rules: Always" });
    expect(row.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(row);
    expect((screen.getByRole("combobox", { name: "Show when" }) as HTMLSelectElement).value).toBe("always");
    expect(screen.queryByRole("combobox", { name: "Match" })).toBeNull();
  });

  // 260 the row says what the block does and how many rules
  it("sums up the rules on the row", () => {
    show(layout(rules));
    expect(screen.getByRole("button", { name: "Rules: Only when · 2 rules" })).toBeTruthy();
  });

  // 260 the phone keeps the rules whole, so each change carries all of them
  it("sends Only when with the block's place and no rules yet", () => {
    const query = asked();
    show(layout());
    fireEvent.click(screen.getByRole("button", { name: "Rules: Always" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Show when" }), { target: { value: "show" } });
    const sent = query();
    expect(Object.fromEntries(sent)).toMatchObject({
      layer: "L",
      details: "showWhen",
      section: "0",
      block: "0",
      was: "t1",
      mode: "show",
      match: "all",
      rules: "[]",
    });
  });

  it("sends Always as an empty mode, which takes the rules away", () => {
    const query = asked();
    show(layout(rules));
    fireEvent.click(screen.getByRole("button", { name: /^Rules/ }));
    fireEvent.change(screen.getByRole("combobox", { name: "Show when" }), { target: { value: "always" } });
    expect(query().get("mode")).toBe("");
  });

  it("adds a rule on the layer's first key and changes its operator and value", () => {
    const query = asked();
    show(layout(rules));
    fireEvent.click(screen.getByRole("button", { name: /^Rules/ }));
    fireEvent.click(screen.getByRole("button", { name: "Add a rule" }));
    expect(JSON.parse(query().get("rules") ?? "")).toEqual([...rules.rules, { key: "delay", op: "is", value: "" }]);

    fireEvent.change(screen.getByRole("combobox", { name: "Operator 1" }), { target: { value: "hasValue" } });
    expect(JSON.parse(query().get("rules") ?? "")[0]).toEqual({ key: "delay", op: "hasValue", value: "0" });
    expect(query().get("match")).toBe("any");

    fireEvent.change(screen.getByRole("combobox", { name: "Match" }), { target: { value: "all" } });
    expect(query().get("match")).toBe("all");
  });

  // 306 the next change carries the rule just added, before the phone's listing came back
  it("sends the rules added before the listing came back with the next change", () => {
    const query = asked();
    show(layout(rules));
    fireEvent.click(screen.getByRole("button", { name: /^Rules/ }));
    fireEvent.click(screen.getByRole("button", { name: "Add a rule" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Match" }), { target: { value: "all" } });
    expect(JSON.parse(query().get("rules") ?? "")).toHaveLength(3);
  });

  // 375 the listing after the first change lacks the second, which the third then dropped
  it("keeps the second change while the phone has answered only the first", () => {
    const query = asked();
    show(layout(rules));
    fireEvent.click(screen.getByRole("button", { name: /^Rules/ }));
    fireEvent.click(screen.getByRole("button", { name: "Add a rule" }));
    const first: ShowWhen = JSON.parse(`{"mode":"show","match":"any","rules":${query().get("rules")}}`);
    fireEvent.change(screen.getByRole("combobox", { name: "Match" }), { target: { value: "all" } });
    again(layout(first));
    expect((screen.getByRole("combobox", { name: "Match" }) as HTMLSelectElement).value).toBe("all");
    fireEvent.change(screen.getByRole("combobox", { name: "Operator 3" }), { target: { value: "hasValue" } });
    expect(query().get("match")).toBe("all");
    expect(JSON.parse(query().get("rules") ?? "")).toHaveLength(3);
  });

  // 375 once all is answered the phone's listing is right, whatever was sent
  it("follows the listing again once the phone has answered all", () => {
    asked();
    show(layout(rules));
    fireEvent.click(screen.getByRole("button", { name: /^Rules/ }));
    fireEvent.change(screen.getByRole("combobox", { name: "Match" }), { target: { value: "all" } });
    act(() => useViewer.setState({ layoutAsks: { waiting: 0, round: 1 } }));
    again(layout({ ...rules, rules: [rules.rules[0]!] }));
    expect((screen.getByRole("combobox", { name: "Match" }) as HTMLSelectElement).value).toBe("any");
    act(() => useViewer.setState({ layoutAsks: { waiting: 1, round: 1 } }));
    expect((screen.getByRole("combobox", { name: "Match" }) as HTMLSelectElement).value).toBe("any");
  });

  it("offers each key with a sample value and takes a rule away", () => {
    const query = asked();
    show(layout(rules));
    fireEvent.click(screen.getByRole("button", { name: /^Rules/ }));
    const keys = within(screen.getByRole("combobox", { name: "Key 1" }));
    expect(keys.getByRole("option", { name: "delay · 5" })).toBeTruthy();
    expect(keys.getByRole("option", { name: "note" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove rule 1" }));
    expect(JSON.parse(query().get("rules") ?? "")).toEqual([rules.rules[1]]);
  });

  it("hides the value of a rule that takes none", () => {
    show(layout({ mode: "hide", rules: [{ key: "note", op: "hasValue" }] }));
    fireEvent.click(screen.getByRole("button", { name: /^Rules/ }));
    expect(screen.queryByRole("textbox", { name: "Value of rule 1" })).toBeNull();
  });

  // 260 rule by rule, whether this point shows the block
  it("checks the rules against a point, then another", () => {
    show(layout(rules));
    fireEvent.click(screen.getByRole("button", { name: /^Rules/ }));
    const check = within(screen.getByRole("group", { name: "Check with a point" }));
    const holds = () => [...document.querySelectorAll(".rules-check li")].map((li) => li.getAttribute("data-holds"));
    expect(holds()).toEqual(["yes", "no"]);
    expect(check.getByText("This point shows the block")).toBeTruthy();
    expect(check.getByText(/delay · is more than · 0/)).toBeTruthy();

    fireEvent.click(check.getByRole("button", { name: "Another" }));
    expect(holds()).toEqual(["no", "yes"]);
    expect(check.getByText("Line N33")).toBeTruthy();
  });

  it("says a point hides the block under Hide when", () => {
    show(layout({ ...rules, mode: "hide" }));
    fireEvent.click(screen.getByRole("button", { name: /^Rules/ }));
    expect(screen.getByText("This point hides the block")).toBeTruthy();
  });

  // 260 an older phone sends no flag, so there is no Rules row
  it("shows no Rules row where the phone takes none", () => {
    show({ ...layout(), takesRules: undefined });
    expect(screen.queryByRole("button", { name: /^Rules/ })).toBeNull();
  });

  // 260 a custom button has its Rules row too, sent with its id
  it("gives a custom button a Rules row sent with its id", () => {
    const query = asked();
    useViewer.setState({ mapID: "a", editToken: "t" });
    const shown = layout();
    shown.actions = {
      labels: "iconAndLabel",
      highlightsFirst: false,
      items: [
        {
          id: "b1",
          name: "Timetable",
          note: "",
          isOn: true,
          button: { id: "b1", label: "Timetable", look: "tinted", action: "link", hides: false, showWhen: rules },
        },
      ],
    };
    render(<DetailsLayoutPanel layout={shown} scoped={(q) => ({ layer: "L", ...q })} />);
    fireEvent.click(screen.getByRole("button", { name: /^Rules/ }));
    fireEvent.change(screen.getByRole("combobox", { name: "Match" }), { target: { value: "all" } });
    expect(Object.fromEntries(query())).toMatchObject({ details: "showWhen", button: "b1", match: "all" });
  });
});
