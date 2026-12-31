import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailsLayout, OptionSection, RoadSigns } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { OptionsPanel } from "./OptionsPanel";

const headers: OptionSection = {
  kind: "headers",
  title: "Headers",
  footnote: "Values stay on the phone.",
  key: "header",
  label: "Add header",
  layerScoped: true,
  options: [{ id: "Authorization", title: "Authorization", detail: "Bearer or Basic" }],
  items: [{ id: "X-API-Key", title: "X-API-Key", light: "", dark: "", isOn: true, detail: "Saved on this device" }],
};

const probe: OptionSection = { kind: "probe", title: "", footnote: "", key: "test", label: "Test", layerScoped: true };

const label: OptionSection = {
  kind: "text",
  title: "Text above points",
  footnote: "A {key} becomes its value.",
  key: "pointLabel",
  layerScoped: true,
  value: "",
  keys: ["line", "status"],
};
const mode: OptionSection = {
  kind: "choice",
  title: "Colour",
  footnote: "",
  key: "colourMode",
  layerScoped: true,
  value: "fixed",
  options: [
    { id: "fixed", title: "Static" },
    { id: "fromKey", title: "From key" },
  ],
};

const asked = (answer: () => Promise<Response> = () => new Promise<Response>(() => {})) => {
  const ask = vi.fn((input: RequestInfo | URL) => (void input, answer()));
  vi.stubGlobal("fetch", ask);
  return () => String(ask.mock.calls[0]?.[0]);
};

const show = (sections: OptionSection[]) => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  render(<OptionsPanel id="L" sections={sections} />);
};

describe("OptionsPanel", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 60: a set header says so and shows no value; typing one sends it, never reading it back.
  it("sets a header's value without showing the one kept", () => {
    const sent = asked();
    show([headers]);
    expect(screen.getByText("Saved on this device")).toBeTruthy();
    const field = screen.getByLabelText("X-API-Key Value") as HTMLInputElement;
    expect(field.value).toBe("");
    expect(field.type).toBe("password");
    field.value = "sk_new";
    fireEvent.change(field);
    const query = new URLSearchParams(sent().split("?")[1]);
    expect(Object.fromEntries(query)).toMatchObject({ layer: "L", header: "X-API-Key", headerValue: "sk_new" });
  });

  // 273: Shown at zooms sends from-to for the layer, and moving one end past the other takes it along
  it("sends the zooms a layer is drawn at, its ends never crossing", () => {
    const zooms: OptionSection = {
      kind: "zooms",
      title: "Shown at zooms",
      footnote: "Outside this range the layer is not drawn",
      key: "zooms",
      layerScoped: true,
      value: "12-16",
      range: [0, 22, 1],
      ends: ["Smallest zoom", "Biggest zoom"],
    };
    const sent = asked();
    show([zooms]);
    const smallest = screen.getByRole("combobox", { name: "Smallest zoom" }) as HTMLSelectElement;
    const biggest = screen.getByRole("combobox", { name: "Biggest zoom" }) as HTMLSelectElement;
    expect([smallest.value, biggest.value]).toEqual(["12", "16"]);
    expect(smallest.options).toHaveLength(23);
    fireEvent.change(smallest, { target: { value: "18" } });
    const query = new URLSearchParams(sent().split("?")[1]);
    expect(Object.fromEntries(query)).toMatchObject({ layer: "L", zooms: "18-18" });
  });

  // 273: a biggest zoom below the smallest takes the smallest down with it
  it("takes the smallest zoom down with a biggest one below it", () => {
    const sent = asked();
    show([{ kind: "zooms", key: "zooms", layerScoped: true, value: "12-16", range: [0, 22, 1], ends: ["S", "B"] }]);
    fireEvent.change(screen.getByRole("combobox", { name: "B" }), { target: { value: "4" } });
    expect(new URLSearchParams(sent().split("?")[1]).get("zooms")).toBe("4-4");
  });

  const shownIn = (value: string): OptionSection => ({
    kind: "countries",
    title: "Shown in",
    footnote: "Drawn only inside these countries; empty draws it everywhere",
    key: "countries",
    layerScoped: true,
    value,
    options: [
      { id: "AT", title: "Austria", detail: "🇦🇹" },
      { id: "CH", title: "Switzerland", detail: "🇨🇭" },
      { id: "SK", title: "Slovakia", detail: "🇸🇰" },
    ],
  });

  // 280 LMK-004C: a picked country shows switched on, and switching it off sends the rest
  it("lists the picked countries and switches one off", () => {
    const sent = asked();
    show([shownIn("AT,CH")]);
    expect(screen.getByText("Shown in")).toBeTruthy();
    expect((screen.getByRole("switch", { name: "Austria" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole("switch", { name: "Slovakia" })).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Austria" }));
    const query = new URLSearchParams(sent().split("?")[1]);
    expect(Object.fromEntries(query)).toMatchObject({ layer: "L", countries: "CH" });
  });

  // 280 LMK-004C: everywhere lists no country; a search finds one and switching it on sends it
  it("finds a country by search and adds it", () => {
    const sent = asked();
    show([shownIn("")]);
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search countries" }), { target: { value: "swi" } });
    fireEvent.click(screen.getByRole("switch", { name: "Switzerland" }));
    expect(new URLSearchParams(sent().split("?")[1]).get("countries")).toBe("CH");
  });

  // 280 LMK-004C: the last country off sends empty, which the phone reads as everywhere
  it("sends empty for everywhere when the last country goes", () => {
    const sent = asked();
    show([shownIn("SK")]);
    fireEvent.click(screen.getByRole("switch", { name: "Slovakia" }));
    expect(new URLSearchParams(sent().split("?")[1]).get("countries")).toBe("");
  });

  // 391 bug: each choice sends the whole list, so a quick second one built on the phone's old answer undid the first
  it("builds a second quick country on the first, unanswered", () => {
    const ask = vi.fn((input: RequestInfo | URL) => (void input, new Promise<Response>(() => {})));
    vi.stubGlobal("fetch", ask);
    show([shownIn("AT,CH")]);
    fireEvent.click(screen.getByRole("switch", { name: "Austria" }));
    fireEvent.click(screen.getByRole("switch", { name: "Switzerland" }));
    const lists = ask.mock.calls.map(([input]) => new URLSearchParams(String(input).split("?")[1]).get("countries"));
    expect(lists).toEqual(["CH", ""]);
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
  });

  // 391 bug: the same of a zoom range's two ends
  it("builds a second quick zoom on the first, unanswered", () => {
    const ask = vi.fn((input: RequestInfo | URL) => (void input, new Promise<Response>(() => {})));
    vi.stubGlobal("fetch", ask);
    show([
      {
        kind: "zooms",
        title: "Shown at zooms",
        footnote: "",
        key: "zooms",
        layerScoped: true,
        value: "0-22",
        range: [0, 22],
        ends: ["Smallest zoom", "Biggest zoom"],
      },
    ]);
    fireEvent.change(screen.getByRole("combobox", { name: "Smallest zoom" }), { target: { value: "12" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Biggest zoom" }), { target: { value: "16" } });
    const ranges = ask.mock.calls.map(([input]) => new URLSearchParams(String(input).split("?")[1]).get("zooms"));
    expect(ranges).toEqual(["12-22", "12-16"]);
  });

  // 391 a refused choice is not kept: the phone's own value is shown once it has answered
  it("shows the phone's countries again after a refusal", async () => {
    asked(() => Promise.resolve(new Response("", { status: 409 })));
    show([shownIn("AT")]);
    fireEvent.click(screen.getByRole("switch", { name: "Austria" }));
    expect(screen.queryByRole("switch", { name: "Austria" })).toBeNull();
    await act(async () => {});
    await vi.waitFor(() => expect(screen.getByRole("switch", { name: "Austria" })).toBeTruthy());
  });

  // 280 LMK-004C: at the phone's limit an unpicked country cannot be switched on
  it("locks the unpicked countries at the limit", () => {
    const many = Array.from({ length: 60 }, (_, index) => `Q${String(index).padStart(2, "0")}`);
    show([shownIn(many.join(","))]);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search countries" }), { target: { value: "aus" } });
    expect((screen.getByRole("switch", { name: "Austria" }) as HTMLInputElement).disabled).toBe(true);
  });

  // 60: a header is removed by its name.
  it("removes a header", () => {
    const sent = asked();
    show([headers]);
    fireEvent.click(screen.getByRole("button", { name: "Remove X-API-Key" }));
    expect(sent()).toContain("removeHeader=X-API-Key");
  });

  // 60: a new header goes with its name and value at once; no name, nothing to add.
  it("adds a named header with its value", () => {
    const sent = asked();
    show([headers]);
    const add = screen.getByRole("button", { name: "Add header" }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Header"), { target: { value: "Authorization" } });
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "Bearer abc" } });
    fireEvent.click(add);
    const query = new URLSearchParams(sent().split("?")[1]);
    expect(Object.fromEntries(query)).toMatchObject({ header: "Authorization", headerValue: "Bearer abc" });
  });

  // 60: Test asks the phone and says what it answered.
  it("tests the address on the phone", async () => {
    const sent = asked(() =>
      Promise.resolve(new Response(JSON.stringify({ reachable: false, said: "Server replied 404" }))),
    );
    show([probe]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Test" }));
    });
    expect(sent()).toContain("/maps/a/layer-test?layer=L");
    expect(await screen.findByText("Server replied 404")).toBeTruthy();
  });

  // 70: a template field offers the layer's keys in braces and sends what was typed.
  it("sends the text above points with the layer", () => {
    const sent = asked();
    show([label]);
    const field = screen.getByRole("combobox", { name: "Text above points" }) as HTMLInputElement;
    expect(field.type).toBe("text");
    const offered = Array.from(document.querySelectorAll("datalist option")).map((one) => one.getAttribute("value"));
    expect(offered).toEqual(["{line}", "{status}"]);
    fireEvent.change(field, { target: { value: "{line}" } });
    const query = new URLSearchParams(sent().split("?")[1]);
    expect(Object.fromEntries(query)).toMatchObject({ layer: "L", pointLabel: "{line}" });
  });

  // 70: a text option with no keys is still an address.
  it("keeps an address field without keys", () => {
    show([{ ...label, keys: undefined, key: "identifyRequest", title: "Tap address" }]);
    expect((screen.getByRole("textbox", { name: "Tap address" }) as HTMLInputElement).type).toBe("url");
  });

  // 70: an API's colour mode is a choice sent with the layer.
  it("sends the colour mode", () => {
    const sent = asked();
    show([mode]);
    fireEvent.change(screen.getByRole("combobox", { name: "Colour" }), { target: { value: "fromKey" } });
    const query = new URLSearchParams(sent().split("?")[1]);
    expect(Object.fromEntries(query)).toMatchObject({ layer: "L", colourMode: "fromKey" });
  });
});

const signKey: OptionSection = { kind: "signKey", title: "Country", footnote: "", label: "Search countries" };

const countries = [
  { id: "at", title: "Austria" },
  { id: "sk", title: "Slovakia" },
];

/** As `PeerWebRoadSigns` answers: the country askedSigns, else the first, filtered by `q`. */
function phoneKey(url: string): RoadSigns {
  const query = new URLSearchParams(url.split("?")[1]);
  const country = query.get("country") ?? "sk";
  const typed = (query.get("q") ?? "").toLowerCase();
  return {
    country,
    countryName: country === "sk" ? "Slovakia" : "Austria",
    countries: countries.filter((one) => one.title.toLowerCase().includes(typed)),
    signs: country === "sk" ? [{ id: "sk.ts.202", title: "Stop" }] : [{ id: "at.ts.1", title: "Vorrang geben" }],
  };
}

const askedSigns = () => {
  const ask = vi.fn((input: RequestInfo | URL) =>
    String(input).includes("/road-signs")
      ? Promise.resolve(new Response(JSON.stringify(phoneKey(String(input)))))
      : new Promise<Response>(() => {}),
  );
  vi.stubGlobal("fetch", ask);
  return () => ask.mock.calls.map((call) => String(call[0]));
};

const showSigns = async (sections: OptionSection[]) => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  await act(async () => {
    render(<OptionsPanel id="L" sections={sections} />);
  });
};

describe("OptionsPanel's signs key", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 69: one country's signs, each drawn by the phone, the country listed among the rest.
  it("lists one country's signs with the phone's pictures", async () => {
    const urls = askedSigns();
    await showSigns([signKey]);
    expect(urls()[0]).toContain("/maps/a/road-signs");
    expect(await screen.findByText("Stop")).toBeTruthy();
    const picture = document.querySelector("[data-sign='sk.ts.202'] .sign") as HTMLElement;
    expect(picture.style.backgroundImage).toContain("/web/icons/sk.ts.202");
    expect(screen.getByRole("button", { name: "Slovakia" }).getAttribute("aria-pressed")).toBe("true");
  });

  // 69: a country is picked from the list, and the search asks the phone for the names that fit.
  it("picks another country and searches by name", async () => {
    const urls = askedSigns();
    await showSigns([signKey]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Austria" }));
    });
    expect(urls().at(-1)).toContain("country=at");
    expect(await screen.findByText("Vorrang geben")).toBeTruthy();
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Search countries"), { target: { value: "slo" } });
    });
    expect(urls().at(-1)).toContain("q=slo");
    expect(screen.queryByRole("button", { name: "Austria" })).toBeNull();
  });

  // 69: road numbers are a choice of the phone's, sent without a layer.
  it("sets road numbers for the phone", async () => {
    const urls = askedSigns();
    await showSigns([
      {
        kind: "choice",
        title: "Road numbers",
        footnote: "Every map follows this.",
        key: "roadShields",
        value: "country",
        options: [
          { id: "country", title: "Country shields" },
          { id: "classic", title: "One per road class" },
        ],
      },
    ]);
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Road numbers"), { target: { value: "classic" } });
    });
    const edit = urls().find((url) => url.includes("/edit?")) ?? "";
    expect(edit).toContain("roadShields=classic");
    expect(edit).not.toContain("layer=");
  });

  // 168: a point layer's panel is Map content, its colour titled for the mark.
  it("titles a point layer's panel Map content and its colour for the mark", () => {
    const sections: OptionSection[] = [
      {
        kind: "choice",
        title: "Mark",
        key: "pointMark",
        aspect: "mark",
        value: "circled",
        options: [
          { id: "dot", title: "Dot" },
          { id: "circled", title: "Icon in circle" },
        ],
      },
      { ...mode, aspect: "colour" },
      // 173: the phone sends a GeoJSON layer's line width on Lines and areas.
      { kind: "slider", title: "Line width", key: "lineWidth", aspect: "linesAndAreas", value: "1" },
    ];
    useViewer.setState({ mapID: "a", editToken: "t" });
    render(<OptionsPanel id="L" kind="GeoJSON" sections={sections} />);
    expect(screen.getByRole("heading", { name: "Map content" })).toBeTruthy();
    expect(screen.getByText("Circle colour")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Lines and areas" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Stacking" })).toBeNull();
  });

  // 168: an API layer offers Stacking; a layer with no marks keeps its panel plain.
  it("offers Stacking on an API layer and no tabs where no points are drawn", () => {
    const stacked: OptionSection = { kind: "switch", key: "stacking", aspect: "stacking", label: "Stack" };
    useViewer.setState({ mapID: "a", editToken: "t" });
    const { unmount } = render(
      <OptionsPanel
        id="L"
        kind="API"
        sections={[{ kind: "choice", key: "pointMark", aspect: "mark", value: "dot", options: [] }, stacked]}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: "Stacking" }));
    expect(screen.getByRole("switch", { name: "Stack" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Lines and areas" })).toBeNull();
    unmount();
    render(<OptionsPanel id="L" kind="Tiles" sections={[probe]} />);
    expect(screen.queryByRole("heading", { name: "Map content" })).toBeNull();
  });

  // 260 Edit layer's Details row counts blocks with rules; its Data gains an Assets row
  it("says how many blocks have rules, and opens the layer's assets", () => {
    const layout: DetailsLayout = {
      sections: [
        {
          name: "Section 1",
          blocks: [
            {
              handle: "a",
              kind: "text",
              name: "Text",
              counts: true,
              showWhen: { mode: "show", rules: [{ key: "k", op: "is" }] },
            },
            { handle: "b", kind: "text", name: "Text", counts: true, showWhen: { mode: "show", rules: [] } },
            { handle: "c", kind: "image", name: "Picture", counts: true, settings: { picture: { asset: "tram" } } },
          ],
        },
      ],
      used: 3,
      limit: 10,
      parts: [],
      keys: [],
      offers: [],
      actions: {
        labels: "iconAndLabel",
        highlightsFirst: false,
        items: [
          {
            id: "b1",
            name: "Go",
            note: "",
            isOn: true,
            button: {
              id: "b1",
              label: "Go",
              look: "tinted",
              action: "link",
              hides: false,
              showWhen: { mode: "hide", rules: [{ key: "k", op: "isEmpty" }] },
            },
          },
        ],
      },
      assets: [
        { name: "tram", file: "assets/tram.png" },
        { name: "spare", url: "https://e.org/s.png" },
      ],
      words: {
        used: "3 of 10 content blocks used",
        blocksWithRules: "{count} with rules",
        assets: "Assets",
        assetsTotals: "{count} pictures · {unused} not used",
      },
    };
    show([{ kind: "details", layout }]);
    expect(document.querySelector("[data-layer-details]")?.textContent).toContain(
      "3 of 10 content blocks used · 2 with rules",
    );
    const row = document.querySelector("[data-layer-assets]") as HTMLElement;
    expect(row.textContent).toContain("2 pictures · 1 not used");
    fireEvent.click(row);
    expect(useViewer.getState().route).toMatchObject({ screen: "assets", map: "a", layer: "L" });
  });

  // 295: an API layer's coverage is a row saying where it asks; a tap opens the picks, a pick is sent as JSON
  describe("an API layer's coverage", () => {
    const coverage = (value: string, line = "Not limited"): OptionSection => ({
      kind: "coverage",
      title: "Where it asks",
      footnote: "The map asks this API only where its coverage lies.",
      key: "layerCoverage",
      label: line,
      layerScoped: true,
      value,
    });
    const places = {
      continents: [{ id: "europe", name: "Europe" }],
      countries: [{ id: "SK", name: "Slovakia" }],
      regions: [{ id: "kosicky", name: "Košický kraj", country: "SK", isRange: false }],
      mountains: "Mountains",
    };

    it("says the line and keeps its picks shut until asked", () => {
      show([coverage("")]);
      expect(screen.getByRole("button", { name: "Not limited" }).getAttribute("aria-expanded")).toBe("false");
      expect(document.querySelector("#coveragePickers")).toBeNull();
    });

    it("sends what is picked, and an empty pick as blank", async () => {
      const sent = asked();
      useViewer.setState({ coveragePlaces: places });
      show([coverage('{"countries":["SK"]}', "SK")]);
      fireEvent.click(screen.getByRole("button", { name: "SK" }));
      expect(document.querySelector("#coveragePickers")).not.toBeNull();
      fireEvent.click(document.querySelector("button[data-id=SK]") as HTMLElement);
      await act(async () => {});
      const query = new URLSearchParams(sent().split("?")[1]);
      expect(query.get("layer")).toBe("L");
      expect(query.get("layerCoverage")).toBe("");
    });

    it("builds on the coverage it holds, and sends a mountain pick beside it", async () => {
      const sent = asked();
      useViewer.setState({ coveragePlaces: places });
      show([coverage('{"countries":["SK"]}', "SK")]);
      fireEvent.click(screen.getByRole("button", { name: "SK" }));
      fireEvent.click(screen.getByRole("button", { name: "Every mountain range" }));
      await act(async () => {});
      const query = new URLSearchParams(sent().split("?")[1]);
      expect(JSON.parse(query.get("layerCoverage") ?? "")).toEqual({ countries: ["SK"], mountains: true });
    });

    // 307 a range row shows its EAWS id beside its name; a range without one, and a region, show none
    it("shows a range's EAWS id on its row", () => {
      useViewer.setState({
        coveragePlaces: {
          ...places,
          regions: [
            { id: "vysoke-tatry-vychod", name: "Vysoké Tatry – východ", country: "SK", isRange: true, eaws: "SK-01" },
            { id: "pieniny", name: "Pieniny", country: "SK", isRange: true, eaws: null },
            { id: "kosicky", name: "Košický kraj", country: "SK", isRange: false, eaws: "SK-99" },
          ],
        },
        coverageOpen: new Map([["ranges", true]]),
      });
      show([coverage('{"countries":["SK"]}', "SK")]);
      fireEvent.click(screen.getByRole("button", { name: "SK" }));
      const eaws = (id: string) => document.querySelector(`#coveragePickers [data-id="${id}"] small.eaws`)?.textContent;
      expect(eaws("vysoke-tatry-vychod")).toBe("SK-01");
      expect(eaws("pieniny")).toBeUndefined();
      expect(eaws("kosicky")).toBeUndefined();
    });

    it("reads a value that is no JSON as no coverage", () => {
      useViewer.setState({ coveragePlaces: places });
      show([coverage("{countries", "Not limited")]);
      fireEvent.click(screen.getByRole("button", { name: "Not limited" }));
      expect(document.querySelectorAll("#coverageCountries [data-id][aria-pressed=true]")).toHaveLength(0);
    });
  });

  const dataSync = (more: Partial<OptionSection>): OptionSection => ({
    kind: "switch",
    title: "iCloud",
    footnote: "",
    key: "dataSync",
    label: "Sync its data with iCloud",
    layerScoped: true,
    isOn: true,
    ...more,
  });

  // 408 the switch carries the phone's line under it and is sent with its layer
  it("shows what iCloud holds and switches the layer's sync", () => {
    const sent = asked();
    show([dataSync({ detail: "In iCloud · 7 MB from iPad" })]);
    expect(screen.getByText("In iCloud · 7 MB from iPad")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Sync its data with iCloud" }));
    const query = new URLSearchParams(sent().split("?")[1]);
    expect(Object.fromEntries(query)).toMatchObject({ layer: "L", dataSync: "0" });
  });

  // 408 with iCloud off the switch cannot move and the reason stands under it
  it("locks the switch the phone would not move", () => {
    show([dataSync({ isOn: false, isLocked: true, footnote: "iCloud sync is off." })]);
    expect((screen.getByRole("switch", { name: "Sync its data with iCloud" }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText("iCloud sync is off.")).toBeTruthy();
  });
});
