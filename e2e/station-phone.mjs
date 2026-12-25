// 345 A weather station as the phone answers it: `PeerWebDetails`' card and `PeerWebStationCharts`.

const TEN_MINUTES = 600;
const DAY = 86_400;
const END = Date.UTC(2026, 11, 1, 20, 0) / 1000;
const SPANS = { day: DAY, threeDays: 3 * DAY, week: 7 * DAY, season: 365 * DAY };
const PICTURES = ["tag", "dreitage", "woche", "monat", "winter"];
const LABELS = { season: "Season", loadSeason: "Load the season, %@", pictures: "The service's charts" };
export const STATION = "43dd7dc6-62ae-b649-09f9-877cdd59adf6";

export const stationProperties = {
  station: "Norderbergalm",
  stationID: STATION,
  LT: "-3.2",
  HS: "145",
  RH: "3.7",
  WG: "18",
  WR: "270",
  date: "2026-12-01T20:00:00Z",
};

const line = (quantity, label, value, unit, text, doubtful = false) => ({
  quantity,
  ...(label ? { label } : {}),
  value,
  unit,
  doubtful,
  text,
});

export function stationSheet(layer, state) {
  const rows = [
    { title: "", value: "Measured 3 min ago" },
    { title: "Temperature", value: "-3°" },
    { title: "Humidity", value: "3.7 % ?" },
  ];
  const weather = {
    measured: "2026-12-01T20:00:00Z",
    isOld: false,
    labels: { measured: "Measured %@", old: "Old, measured %@" },
    tiles: [
      {
        kind: "temperature",
        title: "Temperature",
        lead: true,
        lines: [line("airTemperature", null, -3.2, "°C", "-3°")],
      },
      { kind: "snow", title: "Snow depth", lead: true, lines: [line("snowDepth", null, 145, "cm", "145 cm")] },
      { kind: "wind", title: "Wind", lead: false, lines: [line("windSpeed", null, 18, "km/h", "18 km/h")] },
      {
        kind: "humidity",
        title: "Humidity",
        lead: false,
        lines: [line("relativeHumidity", null, 3.7, "%", "3.7 %", true)],
      },
    ],
  };
  const card =
    state === "older"
      ? { kind: "rows", rows }
      : { kind: "rows", rows, weather, ...(state === "uncharted" ? {} : { charts: { layer, station: STATION } }) };
  return {
    title: "Norderbergalm",
    keys: Object.keys(stationProperties),
    sections: [{ title: "Now", blocks: [card] }],
  };
}

const kept = (value) => Math.round(value * 1000) / 1000;

function chart(kind, title, lines, { digits, unit, summed = false }) {
  const scaled = lines.filter((one) => one.quantity !== "windDirection").flatMap((one) => one.values);
  const [low, high] = [Math.min(...scaled), Math.max(...scaled)];
  const margin = high - low > 0.5 ? (high - low) / 10 : 1;
  let total = 0;
  return {
    kind,
    title,
    ...(summed ? {} : { low: kept(low), high: kept(high) }),
    domain: [kept(low - margin), kept(high + margin)],
    unit,
    digits,
    lines,
    ...(summed ? { running: lines[0].values.map((value) => kept((total += value))) } : {}),
  };
}

/** Snow comes hourly and the rest each bucket, but for three hours the thermometer was silent. */
export function stationCharts(span, state = "series") {
  const width = span === "season" ? DAY : TEN_MINUTES;
  const start = Math.floor((END - SPANS[span]) / width) * width;
  const count = Math.floor((END - start) / width) + 1;
  const every = (step, from = 0) => Array.from({ length: count }, (_, at) => at).filter((at) => at % step === from);
  const wave = (at, period, base, swing) => kept(base + swing * Math.sin((at * width * 2 * Math.PI) / period));
  const quantity = (name, title, unit, digits, at, value) => ({
    quantity: name,
    title,
    unit,
    digits,
    at,
    values: at.map(value),
  });
  const spans = ["day", "threeDays", "week", "season"];
  const base = { kind: "charts", span, spans, start, end: END, width, labels: LABELS };
  if (state === "empty") return { ...base, start: 0, end: 0, charts: [], spans: spans.slice(0, 3) };
  const all = every(1);
  const heard = all.filter((at) => span === "season" || at < 40 || at > 58);
  const hourly = every(span === "season" ? 1 : 6);
  return {
    ...base,
    charts: [
      chart(
        "temperature",
        "Temperature",
        [
          quantity("airTemperature", "Temperature", "°", 0, heard, (at) => wave(at, DAY * 1.3, -3, 6)),
          quantity("dewPoint", "Dew point", "°", 0, heard, (at) => wave(at, DAY * 1.7, -9, 4)),
        ],
        { unit: "°", digits: 0 },
      ),
      chart(
        "snowDepth",
        "Snow depth",
        [quantity("snowDepth", "Snow depth", "cm", 1, hourly, (at) => wave(at, DAY * 9, 130, 15))],
        { unit: "cm", digits: 1 },
      ),
      chart(
        "precipitation",
        "Precipitation",
        [quantity("", "Precipitation", "mm", 1, all, (at) => (at % 24 < 6 ? 0.2 : 0))],
        { unit: "mm", digits: 1, summed: true },
      ),
      chart(
        "wind",
        "Wind",
        [
          quantity("windSpeed", "Wind", "km/h", 0, all, (at) => wave(at, DAY / 2, 20, 12)),
          quantity("windGust", "Gusts", "km/h", 0, all, (at) => wave(at, DAY / 2, 34, 18)),
          quantity("windDirection", "Wind direction", "°", 0, all, (at) => (wave(at, DAY * 2, 270, 80) + 360) % 360),
        ],
        { unit: "km/h", digits: 0 },
      ),
    ],
  };
}

const PICTURE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/** The status and the body the phone gives, by `PeerWebStationChartsRoute`. */
export function stationChartsAnswer(query, layer, state) {
  if (!query.get("layer") || !query.get("station")) return { status: 400 };
  if (query.get("layer") !== layer || query.get("station") !== STATION) return { status: 404 };
  if (state === "failing") return { status: 502, text: "The station's service did not answer" };
  const picture = query.get("picture");
  if (picture) return PICTURES.includes(picture) ? { status: 200, png: PICTURE } : { status: 400 };
  if (query.get("size") === "1") return { status: 200, json: { size: "1.5 MB" } };
  const span = query.get("span") ?? "day";
  if (!(span in SPANS)) return { status: 400 };
  if (state === "pictures")
    return { status: 200, json: { kind: "pictures", spans: PICTURES, charts: [], labels: LABELS } };
  return { status: 200, json: stationCharts(span, state) };
}
