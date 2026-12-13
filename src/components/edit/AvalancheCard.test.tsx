import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AvalancheCardSpec } from "@/lib/avalanche";
import type { DetailsLayout } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { DetailsLayoutPanel } from "./DetailsLayoutPanel";

const words = {
  addContent: "Add content",
  addSection: "Add section",
  removeSection: "Remove section",
  sectionTitle: "Title",
  fromTheApp: "From the app",
  name: "Name",
  value: "Value",
  label: "Label",
  link: "Link",
  heading: "Title",
  used: "1 of 10",
  full: "Full",
  avalancheCard: "Avalanche bulletin card",
  avalancheParts: "What the card shows",
  avalanchePartsNote: "Switch on the parts",
  avalancheTexts: "Texts",
  avalancheFolded: "Folded",
  avalancheOpen: "Open",
  avalancheTextsNote: "Folded texts show their first lines",
  avalancheLink: "Bulletin page",
  avalancheLinkNote: "The service's own page",
};

const offered: AvalancheCardSpec = { link: "https://avalanche.report/bulletin/{validDate}?region={regionID}" };

const layout = (card: AvalancheCardSpec | null): DetailsLayout => ({
  sections: [
    {
      name: "Section 1",
      blocks: [
        {
          handle: "a1",
          kind: "avalancheCard",
          name: "Avalanche bulletin card",
          counts: true,
          settings: { avalanche: { parts: ["danger", "problems"], link: "https://example.org" } },
        },
      ],
    },
  ],
  used: 1,
  limit: 10,
  parts: [],
  keys: [],
  offers: [...(card ? [{ id: "avalancheCard", title: "Avalanche bulletin card" }] : []), { id: "text", title: "Text" }],
  words,
  avalanche: card,
  choices: {
    avalancheParts: [
      { id: "danger", title: "Danger level" },
      { id: "problems", title: "Avalanche problems" },
      { id: "highlights", title: "Highlights" },
    ],
  },
});

const asked = () => {
  const ask = vi.fn((input: RequestInfo | URL) => new Promise<Response>(() => void input));
  vi.stubGlobal("fetch", ask);
  return () => new URLSearchParams(String(ask.mock.calls.at(-1)?.[0]).split("?")[1]);
};

const show = (shown: DetailsLayout) => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  render(<DetailsLayoutPanel layout={shown} scoped={(query) => ({ layer: "L", ...query })} />);
};

const sentCard = (query: () => URLSearchParams) => JSON.parse(query().get("card") ?? "") as AvalancheCardSpec;

describe("the avalanche bulletin card in the editor", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 267 Add content lacked the bulletin card the app offers; it adds the core's card whole
  it("adds the offered card, and offers none on another layer", () => {
    const query = asked();
    show(layout(offered));
    fireEvent.click(screen.getByRole("button", { name: "Add content" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Add content" }), { target: { value: "avalancheCard" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Add content" }).at(-1)!);
    const sent = query();
    expect([sent.get("details"), sent.get("kind"), sent.get("place")]).toEqual(["add", "avalancheCard", "1"]);
    expect(JSON.parse(sent.get("card") ?? "")).toEqual(offered);
  });

  // 267 the settings switch, order and fold the parts, and send the card back whole
  // 306 each change builds on the one sent before it, with no listing in between
  it("switches, moves and folds the parts, and sets the link", () => {
    const query = asked();
    show(layout(null));
    fireEvent.click(screen.getByRole("button", { name: /^Avalanche bulletin card/ }));
    fireEvent.click(screen.getByRole("switch", { name: "Highlights" }));
    expect(sentCard(query).parts).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Danger level" }));
    expect(sentCard(query).parts).toEqual(["problems", "highlights"]);
    fireEvent.click(screen.getByRole("button", { name: "Move down Avalanche problems" }));
    let sent = query();
    expect([sent.get("details"), sent.get("block"), sent.get("was")]).toEqual(["avalancheCard", "0", "a1"]);
    expect(sentCard(() => sent).parts).toEqual(["highlights", "problems"]);
    fireEvent.change(screen.getByRole("combobox", { name: "Texts" }), { target: { value: "open" } });
    expect(sentCard(query)).toEqual({ parts: ["highlights", "problems"], link: "https://example.org", texts: "open" });
    const link = screen.getByRole("textbox", { name: "Bulletin page" });
    fireEvent.change(link, { target: { value: " " } });
    fireEvent.blur(link);
    sent = query();
    expect(sentCard(() => sent).link).toBeNull();
  });
});
