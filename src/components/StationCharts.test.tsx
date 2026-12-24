import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailsBlock, DetailsWeather, StationCharts as Charts } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { FeatureCard } from "./FeatureCard";
import { StationCharts } from "./StationCharts";

const offer = { layer: "L", station: "43dd" };

const answer = (span: string, over: Partial<Charts> = {}): Charts => ({
  kind: "charts",
  span,
  spans: ["day", "threeDays", "week", "season"],
  start: 0,
  end: 6000,
  width: 600,
  labels: { season: "Season", loadSeason: "Load the season, %@", pictures: "The service's charts" },
  charts: [
    {
      kind: "temperature",
      title: "Temperature",
      low: -4.4,
      high: 2.2,
      domain: [-5, 3],
      unit: "°",
      digits: 0,
      lines: [
        { quantity: "airTemperature", title: "Temperature", unit: "°", digits: 0, at: [0, 10], values: [-4, 2] },
        { quantity: "dewPoint", title: "Dew point", unit: "°", digits: 0, at: [10], values: [-1] },
      ],
    },
    {
      kind: "precipitation",
      title: "Precipitation",
      domain: [0, 1],
      unit: "mm",
      digits: 1,
      running: [0.5, 1.5],
      lines: [{ quantity: "", title: "Precipitation", unit: "mm", digits: 1, at: [0, 10], values: [0.5, 1] }],
    },
  ],
  ...over,
});

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

function phone(reply: (query: URLSearchParams) => Response | Promise<Response>) {
  const asked: URLSearchParams[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const query = new URLSearchParams(String(input).split("?")[1]);
      asked.push(query);
      return reply(query);
    }),
  );
  return asked;
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

// 345
describe("a station's charts", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  it("says it is loading, then draws a chart a kind, read at the latest instant", async () => {
    const asked = phone((query) => json(answer(query.get("span")!)));
    const { container } = render(<StationCharts mapID="a" offer={offer} />);
    expect(screen.getByRole("status").textContent).toBe("Loading…");
    await screen.findByText("Dew point");
    expect(Object.fromEntries(asked[0]!)).toEqual({ layer: "L", station: "43dd", span: "day" });
    expect([...container.querySelectorAll("figure")].map((each) => each.dataset.chart)).toEqual([
      "temperature",
      "precipitation",
    ]);
    expect(screen.getByRole("img", { name: "Temperature: 2°, Dew point -1°; -4° – 2°" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Precipitation: 1 mm; Sum 1.5 mm" })).toBeTruthy();
    expect(container.querySelector(".station-rule")).toBeNull();
  });

  it("reads every chart where the slider stands, a line silent there left out", async () => {
    phone((query) => json(answer(query.get("span")!)));
    const { container } = render(<StationCharts mapID="a" offer={offer} />);
    const slider = await screen.findByRole("slider", { name: "Time" });
    expect([slider.getAttribute("max"), (slider as HTMLInputElement).value]).toEqual(["10", "10"]);
    fireEvent.change(slider, { target: { value: "0" } });
    expect(screen.getByRole("img", { name: "Temperature: -4°; -4° – 2°" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Precipitation: 0.5 mm; Sum 1.5 mm" })).toBeTruthy();
    expect(container.querySelectorAll(".station-rule")).toHaveLength(2);
  });

  it("follows the pointer across any chart", async () => {
    phone((query) => json(answer(query.get("span")!)));
    const { container } = render(<StationCharts mapID="a" offer={offer} />);
    await screen.findByText("Dew point");
    const plots = container.querySelector(".station-plots")!;
    vi.spyOn(plots, "getBoundingClientRect").mockReturnValue({ left: 100, width: 200 } as DOMRect);
    fireEvent(plots, new MouseEvent("pointermove", { clientX: 200, bubbles: true }));
    expect((screen.getByRole("slider") as HTMLInputElement).value).toBe("5");
  });

  it("lists the values as a table once it is opened", async () => {
    phone((query) => json(answer(query.get("span")!)));
    const { container } = render(<StationCharts mapID="a" offer={offer} />);
    await screen.findByText("Dew point");
    expect(container.querySelector("table")).toBeNull();
    const details = container.querySelector("details")!;
    details.open = true;
    fireEvent(details, new Event("toggle"));
    expect([...container.querySelectorAll("table caption")].map((each) => each.textContent)).toEqual([
      "Temperature",
      "Precipitation",
    ]);
    expect([...container.querySelectorAll("table")[0]!.querySelectorAll("td")].map((each) => each.textContent)).toEqual(
      ["-4°", "", "2°", "-1°"],
    );
  });

  it("asks for each span once, and for the season only when told, its size said first", async () => {
    const asked = phone((query) => (query.has("size") ? json({ size: "1.5 MB" }) : json(answer(query.get("span")!))));
    render(<StationCharts mapID="a" offer={offer} />);
    await screen.findByText("Dew point");
    press("7 days");
    await screen.findByText("Dew point");
    press("24 h");
    expect(screen.getByText("Dew point")).toBeTruthy();
    press("Season");
    const load = await screen.findByRole("button", { name: "Load the season, 1.5 MB" });
    expect(asked.map((query) => query.get("span") ?? "size")).toEqual(["day", "week", "size"]);
    fireEvent.click(load);
    await screen.findByText("Dew point");
    expect(asked.map((query) => query.get("span") ?? "size")).toEqual(["day", "week", "size", "season"]);
  });

  it("still offers the season where its size is not known", async () => {
    phone((query) => (query.has("size") ? new Response("", { status: 502 }) : json(answer(query.get("span")!))));
    render(<StationCharts mapID="a" offer={offer} />);
    await screen.findByText("Dew point");
    press("Season");
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Load the season, …" })).toBeTruthy();
  });

  it("says the service did not answer, and asks again when told", async () => {
    let up = false;
    const asked = phone((query) => (up ? json(answer(query.get("span")!)) : new Response("down", { status: 502 })));
    render(<StationCharts mapID="a" offer={offer} />);
    await screen.findByText(/did not answer/);
    up = true;
    press("Try again");
    await screen.findByText("Dew point");
    expect(asked).toHaveLength(2);
  });

  it("keeps the other spans when one fails", async () => {
    phone((query) =>
      query.get("span") === "week" ? new Response("", { status: 502 }) : json(answer(query.get("span")!)),
    );
    render(<StationCharts mapID="a" offer={offer} />);
    await screen.findByText("Dew point");
    press("7 days");
    await screen.findByText(/did not answer/);
    press("24 h");
    expect(screen.getByText("Dew point")).toBeTruthy();
    expect(screen.queryByText(/did not answer/)).toBeNull();
  });

  it("says so where nothing was measured", async () => {
    phone(() => json(answer("day", { start: 0, end: 0, charts: [] })));
    render(<StationCharts mapID="a" offer={offer} />);
    await screen.findByText("Nothing was measured in this time.");
    expect(screen.queryByRole("slider")).toBeNull();
  });

  it("draws the service's pictures, and says when one does not come", async () => {
    phone(() => json(answer("", { kind: "pictures", span: null, spans: ["tag", "woche", "winter"], charts: [] })));
    render(<StationCharts mapID="a" offer={offer} />);
    const picture = await screen.findByRole("img");
    expect(picture.getAttribute("src")).toBe("/riki/v1/maps/a/station-charts?layer=L&station=43dd&picture=woche");
    expect(picture.getAttribute("alt")).toBe("The service's charts, 7 days");
    fireEvent.error(picture);
    expect(screen.queryByRole("img")).toBeNull();
    press("Season");
    expect(screen.getByRole("img").getAttribute("src")).toContain("picture=winter");
  });

  it("draws nothing for a kind it does not know", async () => {
    phone(() => json(answer("", { kind: "globe" })));
    const { container } = render(<StationCharts mapID="a" offer={offer} />);
    await waitFor(() => expect(container.innerHTML).toBe(""));
  });
});

// 345
describe("the weather card's charts", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  const weather: DetailsWeather = {
    isOld: false,
    labels: { measured: "Measured %@", old: "Old, measured %@" },
    tiles: [
      {
        kind: "temperature",
        title: "Temperature",
        lead: true,
        lines: [{ quantity: "airTemperature", value: -3.5, unit: "°C", doubtful: false, text: "26°" }],
      },
    ],
  };
  const rows = [{ title: "Humidity", value: "3.7 % ?" }];
  const card = (block: DetailsBlock) =>
    render(<FeatureCard properties={{}} layer="Stations" details={{ keys: [], sections: [{ blocks: [block] }] }} />);

  it("draws the phone's card in the phone's units in place of its rows, the charts under it", async () => {
    phone((query) => json(answer(query.get("span")!)));
    useViewer.setState({ mapID: "a" });
    const { container } = card({ kind: "rows", rows, weather, charts: offer });
    expect(container.querySelector(".weather-tile b")?.textContent).toBe("26°");
    expect(screen.queryByText("3.7 % ?")).toBeNull();
    await screen.findByText("Dew point");
  });

  it("asks for no charts where the phone offers none, and draws an older phone's rows", () => {
    const asked = phone(() => json({}));
    useViewer.setState({ mapID: "a" });
    card({ kind: "rows", rows, weather });
    card({ kind: "rows", rows });
    expect(screen.getByText("3.7 % ?")).toBeTruthy();
    expect(document.querySelector(".station-charts")).toBeNull();
    expect(asked).toEqual([]);
  });
});
