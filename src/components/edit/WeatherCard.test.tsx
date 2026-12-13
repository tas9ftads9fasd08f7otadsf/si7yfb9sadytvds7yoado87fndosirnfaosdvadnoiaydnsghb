import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailsLayout, DetailsWeather, WeatherCardSpec } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { FeatureCard } from "../FeatureCard";
import { APILayer } from "./APILayer";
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
  used: "2 of 10",
  full: "Full",
  card: "What the card shows",
  measured: "Measured",
  oldAfter: "Old after",
  oldAfterNote: "Marked old",
  charts: "Charts",
  unit: "Unit",
  weatherKeysNote: "Each part shows its key",
};

const offered: WeatherCardSpec = { values: [{ quantity: "airTemperature", key: "temp_k", unit: "K" }], charts: "none" };

const layout = (card: WeatherCardSpec | null, charts = false): DetailsLayout => ({
  sections: [
    {
      name: "Section 1",
      blocks: [
        {
          handle: "w1",
          kind: "weatherCard",
          name: "Weather card",
          counts: true,
          settings: {
            weather: {
              values: [
                { quantity: "airTemperature", key: "LT" },
                { quantity: "windSpeed", key: "WG" },
              ],
              timeKey: "date",
              charts: "series",
            },
          },
        },
      ],
    },
  ],
  used: 1,
  limit: 10,
  parts: [],
  keys: ["LT", "WG", "date"],
  offers: [...(card ? [{ id: "weatherCard", title: "Weather card" }] : []), { id: "text", title: "Text" }],
  words,
  weather: card,
  choices: {
    weatherQuantities: [
      { id: "airTemperature", title: "Temperature", detail: "°C" },
      { id: "snowDepth", title: "Snow depth", detail: "cm" },
      { id: "windSpeed", title: "Wind", detail: "km/h" },
    ],
    weatherUnits: [
      { id: "°C", title: "K" },
      { id: "km/h", title: "m/s" },
    ],
    ...(charts
      ? {
          weatherCharts: [
            { id: "series", title: "Measured series" },
            { id: "none", title: "No charts" },
          ],
        }
      : {}),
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

describe("the weather card in the editor", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 234 Add content lacked the weather card the app offers; it adds the core's card
  it("adds the offered card whole, and offers none where the layer's points carry no weather", () => {
    const query = asked();
    show(layout(offered));
    fireEvent.click(screen.getByRole("button", { name: "Add content" }));
    const kinds = screen.getByRole("combobox", { name: "Add content" });
    fireEvent.change(kinds, { target: { value: "weatherCard" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Add content" }).at(-1)!);
    const sent = query();
    expect([sent.get("details"), sent.get("kind"), sent.get("section"), sent.get("place")]).toEqual([
      "add",
      "weatherCard",
      "0",
      "1",
    ]);
    expect(JSON.parse(sent.get("card") ?? "")).toEqual(offered);
  });

  it("lists no weather card where the core offers none", () => {
    show(layout(null));
    fireEvent.click(screen.getByRole("button", { name: "Add content" }));
    const options = [...screen.getByRole("combobox", { name: "Add content" }).querySelectorAll("option")];
    expect(options.map((option) => option.value)).not.toContain("weatherCard");
  });

  // 234 the card's settings page sends the card back whole with the key or unit changed
  it("sets a quantity's key and unit, and offers charts only where the core lists them", () => {
    const query = asked();
    show(layout(offered));
    fireEvent.click(screen.getByRole("button", { name: /^Weather card/ }));
    expect(screen.queryByRole("combobox", { name: "Charts" })).toBeNull();
    // a field with keys to pick from is a combobox
    const snow = screen.getByRole("combobox", { name: "Snow depth" });
    fireEvent.change(snow, { target: { value: "{HS}" } });
    snow.dispatchEvent(new Event("change", { bubbles: true }));
    let sent = query();
    expect([sent.get("details"), sent.get("section"), sent.get("block"), sent.get("was")]).toEqual([
      "weatherCard",
      "0",
      "0",
      "w1",
    ]);
    expect(JSON.parse(sent.get("card") ?? "").values.map((value: { key: string }) => value.key)).toEqual([
      "LT",
      "HS",
      "WG",
    ]);
    fireEvent.change(screen.getByRole("combobox", { name: "Unit Wind" }), { target: { value: "m/s" } });
    sent = query();
    // 306 the unit goes on top of the key just sent, whose listing has not come back
    const values = JSON.parse(sent.get("card") ?? "").values as { quantity: string; key: string; unit?: string }[];
    expect(values.find((value) => value.quantity === "windSpeed")).toEqual({
      quantity: "windSpeed",
      key: "WG",
      unit: "m/s",
    });
    expect(values.find((value) => value.quantity === "snowDepth")?.key).toBe("HS");
  });

  it("offers the charts on a station network layer", () => {
    const query = asked();
    show(layout(null, true));
    fireEvent.click(screen.getByRole("button", { name: /^Weather card/ }));
    fireEvent.change(screen.getByRole("combobox", { name: "Charts" }), { target: { value: "none" } });
    expect(JSON.parse(query().get("card") ?? "").charts).toBe("none");
  });
});

describe("the weather card on the tap card", () => {
  const weather = (isOld: boolean): DetailsWeather => ({
    measured: "2026-12-01T19:00:00Z",
    isOld,
    labels: { measured: "Measured %@", old: "Old, measured %@" },
    tiles: [
      {
        kind: "temperature",
        title: "Temperature",
        lead: true,
        lines: [{ quantity: "airTemperature", value: -3.5, unit: "°C", doubtful: false }],
      },
      {
        kind: "humidity",
        title: "Humidity",
        lead: false,
        lines: [
          { quantity: "relativeHumidity", value: 3.7, unit: "%", doubtful: true },
          { quantity: "dewPoint", label: "Dew point", value: -4, unit: "°C", doubtful: false },
        ],
      },
    ],
  });

  // 234 the page skipped a weather block; it draws the core's card, without charts
  it("draws each tile, a doubtful value marked and old values said so", () => {
    const { container } = render(
      <FeatureCard
        properties={{ LT: "-3.5" }}
        layer="Stations"
        details={{ keys: ["LT"], sections: [{ title: "Now", blocks: [{ kind: "weather", weather: weather(true) }] }] }}
      />,
    );
    expect([...container.querySelectorAll(".weather-tile")].map((tile) => tile.getAttribute("data-tile"))).toEqual([
      "temperature",
      "humidity",
    ]);
    expect(container.querySelector(".weather-tile.lead b")?.textContent).toContain("°C");
    expect(container.querySelector(".weather-line.doubtful")?.textContent).toContain("?");
    expect(screen.getByText(/^Old, measured /)).toBeTruthy();
    expect(screen.getByText("Dew point")).toBeTruthy();
  });
});

describe("Add layer › API on a station network", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  const answer = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        id: "43dd7dc6",
        geometry: { type: "Point", coordinates: [11.1, 47.2, 1850] },
        properties: { name: "Norderbergalm", LT: -3.5, HS: 145 },
      },
    ],
  };

  // 234 the editor offered keys to map where the app reads the network's stations
  it("reads a station network as its stations and adds it showing what was picked", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        calls.push(String(input));
        const body = String(input).includes("read-api")
          ? {
              reading: {
                itemsPath: "features",
                spelling: "position",
                latitudeKey: "",
                longitudeKey: "",
                positionKey: "geometry.coordinates",
                nameKey: "name",
              },
              paths: ["features"],
              keys: ["name", "LT", "HS"],
              points: 1,
              name: "static.avalanche.report",
              said: "Answered · 1 points",
              answer,
              choices: { spellings: [], orders: [], refresh: [{ value: "300", title: "5 min" }], cookieAges: [] },
            }
          : String(input).includes("add-api")
            ? { id: "a", name: "Tirol" }
            : { maps: [] };
        return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
      }),
    );
    useViewer.setState({ mapID: "a", editToken: "t", device: { maps: [] } as never });
    render(<APILayer />);
    fireEvent.change(screen.getByRole("textbox", { name: useViewer.getState().words.apiAddress }), {
      target: { value: "https://static.avalanche.report/weather_stations/stations.geojson" },
    });
    fireEvent.click(screen.getByRole("button", { name: useViewer.getState().words.apiRead }));
    const wind = await screen.findByRole("radio", { name: "Wind" });
    expect(screen.getByRole("radio", { name: "Snow depth" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByRole("combobox", { name: useViewer.getState().words.name })).toBeNull();
    fireEvent.click(wind);
    fireEvent.click(screen.getByRole("button", { name: useViewer.getState().words.add }));
    await waitFor(() => expect(calls.some((call) => call.includes("add-api"))).toBe(true));
    const added = new URLSearchParams(calls.find((call) => call.includes("add-api"))!.split("?")[1]);
    expect(JSON.parse(added.get("reading") ?? "")).toMatchObject({
      stations: { shown: "wind" },
      nameKey: "riki_name",
      colourKey: "riki_color",
      headingKey: "riki_heading",
      refreshSeconds: 600, // 242 every 10 min, as stations send
    });
  });
});
