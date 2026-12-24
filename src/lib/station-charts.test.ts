import { describe, expect, it } from "vitest";
import {
  across,
  barsPath,
  bucketAt,
  chartValue,
  directionMarks,
  lastBucket,
  linePath,
  momentWritten,
  spanTitle,
  tableRows,
  valueAt,
} from "./station-charts";
import type { StationChart, StationChartLine, StationCharts } from "./types";

const line = (over: Partial<StationChartLine> = {}): StationChartLine => ({
  quantity: "snowDepth",
  title: "Snow depth",
  unit: "cm",
  digits: 1,
  at: [0, 1, 3],
  values: [10, 12.34, 20],
  ...over,
});

const charts = (over: Partial<StationCharts> = {}): StationCharts => ({
  kind: "charts",
  span: "day",
  spans: ["day"],
  start: 0,
  end: 6000,
  width: 600,
  charts: [],
  labels: { season: "Season", loadSeason: "Load the season, %@", pictures: "Pictures" },
  ...over,
});

const chart = (lines: StationChartLine[], kind = "snowDepth"): StationChart => ({
  kind,
  title: "Snow depth",
  domain: [0, 20],
  unit: "cm",
  digits: 1,
  lines,
});

// 345
describe("a station chart's values", () => {
  it.each([
    [{ unit: "°", digits: 0, quantity: "airTemperature" }, -3.4, "-3°"],
    [{ unit: "°", digits: 0, quantity: "airTemperature" }, -0.2, "0°"],
    [{ unit: "°", digits: 0, quantity: "windDirection" }, 359.7, "0°"],
    [{ unit: "km/h", digits: 0, quantity: "windSpeed" }, 5.508, "6 km/h"],
    [{ unit: "%", digits: 1, quantity: "relativeHumidity" }, 3.72, "3.7 %"],
    [{ unit: "cm", digits: 1, quantity: "snowDepth" }, 15, "15 cm"],
  ])("writes %o %d as %s", (of, value, said) => expect(chartValue(of, value)).toBe(said));

  it("reads a bucket only where it holds a reading", () => {
    expect([0, 1, 2, 3].map((bucket) => valueAt(line(), bucket))).toEqual([10, 12.34, null, 20]);
  });
});

describe("a station chart's geometry", () => {
  it("numbers the buckets, kept inside the span", () => {
    expect(lastBucket(charts())).toBe(10);
    expect(lastBucket(charts({ start: 0, end: 0 }))).toBe(0);
    expect(lastBucket(charts({ start: null, end: null, width: null }))).toBe(0);
    expect([-1, 0, 0.55, 1, 2].map((fraction) => bucketAt(charts(), fraction))).toEqual([0, 0, 5, 10, 10]);
    expect(bucketAt(charts({ end: 0 }), 0.5)).toBe(0);
    expect([across(charts(), 5), across(charts(), 10, 0.5)]).toEqual([0.5, 1]);
  });

  it("joins a line over silent buckets as the app does, and draws one reading as a dot", () => {
    expect(linePath(charts(), [0, 1, 3], [0, 10, 20], [0, 20])).toBe("M15 64L45 32L105 0");
    expect(linePath(charts(), [0], [10], [0, 20])).toBe("M15 32h0.01");
    expect(linePath(charts(), [], [], [0, 20])).toBe("");
    expect(linePath(charts(), [0, 1], [5, 5], [5, 5])).not.toContain("NaN");
  });

  it("draws a bar for each wet bucket alone", () => {
    expect(barsPath(charts(), line({ at: [0, 1, 2], values: [0, 1, 2] }))).toBe("M30 64v-32h29v32zM60 64v-64h29v64z");
    expect(barsPath(charts(), line({ values: [0, 0, 0] }))).toBe("");
    expect(barsPath(charts(), line({ at: [], values: [] }))).toBe("");
  });

  it("thins the wind's arrows and points them where it blows", () => {
    const at = Array.from({ length: 144 }, (_, bucket) => bucket);
    const marks = directionMarks(charts({ end: 144 * 600 }), line({ at, values: at.map(() => 270) }));
    expect([marks.length, marks[0]!.turn]).toEqual([12, 90]);
    expect(directionMarks(charts(), line({ at: [4], values: [10] }))).toHaveLength(1);
  });
});

describe("a station chart as a table", () => {
  it("gathers an hour a row, the last value of each line, and sums the rain", () => {
    const snow = chart([line({ at: [0, 5, 6], values: [1, 2, 3] }), line({ at: [12], values: [9] })]);
    expect(tableRows(charts(), snow)).toEqual([
      { bucket: 0, cells: ["2 cm", ""] },
      { bucket: 6, cells: ["3 cm", ""] },
      { bucket: 12, cells: ["", "9 cm"] },
    ]);
    const rain = chart([line({ unit: "mm", at: [0, 5, 6], values: [0.2, 0.3, 1] })], "precipitation");
    expect(tableRows(charts(), rain).map((row) => row.cells[0])).toEqual(["0.5 mm", "1 mm"]);
    expect(tableRows(charts({ span: "new" }), chart([]))).toEqual([]);
  });
});

describe("a station chart's words", () => {
  it("names each span, and one it does not know by the season's word", () => {
    const names = ["day", "threeDays", "week", "season", "tag", "dreitage", "woche", "monat", "winter"];
    expect(names.map((span) => spanTitle(span, "Season"))).toEqual([
      "24 h",
      "3 days",
      "7 days",
      "Season",
      "24 h",
      "3 days",
      "7 days",
      "1 month",
      "Season",
    ]);
  });

  it("writes the season's days alone, in the days the phone counted them", () => {
    expect(momentWritten(Date.UTC(2026, 11, 1) / 1000, true)).toMatch(/1.*2026/);
    expect(momentWritten(Date.UTC(2026, 11, 1) / 1000, true)).not.toContain(":");
    expect(momentWritten(0, false)).toContain(":");
  });
});
