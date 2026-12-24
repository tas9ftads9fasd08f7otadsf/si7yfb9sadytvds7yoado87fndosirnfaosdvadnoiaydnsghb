import type { APIReading, DetailsWeather, WeatherCardSpec, WeatherValue } from "./types";

/** 234 What a station network layer's stations show, as the core's `StationShown` names them. */
export const STATION_SHOWN = ["snowDepth", "airTemperature", "newSnow", "precipitation", "wind", "humidity"] as const;
export type StationShown = (typeof STATION_SHOWN)[number];

/** The page's word for each, a key of `ENGLISH`. */
export const STATION_WORDS: Record<StationShown, string> = {
  snowDepth: "stationsSnowDepth",
  airTemperature: "stationsTemperature",
  newSnow: "stationsNewSnow",
  precipitation: "stationsPrecipitation",
  wind: "stationsWind",
  humidity: "stationsHumidity",
};

/** The keys the core's `FeatureKey` writes on each station. */
const FEATURE_KEY = { name: "riki_name", colour: "riki_color", heading: "riki_heading" };
/** Stations send every 10 minutes, so asking more often only fetches the same answer. */
const STATIONS_REFRESH = 600;

const NETWORK_KEYS = new Set([
  "LT",
  "LT_MAX",
  "LT_MIN",
  "RH",
  "TD",
  "HS",
  "LD",
  "WG",
  "WG_BOE",
  "WR",
  "GS_O",
  "GS_U",
  "OFT",
]);

/** Whether a property is the network's, as `StationQuantity(networkKey:)` reads it. */
export function isNetworkKey(key: string): boolean {
  if (NETWORK_KEYS.has(key)) return true;
  const hours = key.startsWith("HSD") ? key.slice(3) : key.startsWith("N") ? key.slice(1) : null;
  return hours !== null && /^[+-]?\d+$/.test(hours);
}

function text(value: unknown): string | null {
  if (typeof value === "string") return value === "" ? null : value;
  return typeof value === "number" && Number.isFinite(value) ? String(value) : null;
}

function number(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || value.trim() === "") return null;
  const read = Number(value);
  return Number.isFinite(read) ? read : null;
}

/** A feature the core would read as a station, and whether it sends any known value. */
function station(feature: unknown): { sends: boolean } | null {
  if (typeof feature !== "object" || feature === null) return null;
  const { id, geometry, properties } = feature as { id?: unknown; geometry?: unknown; properties?: unknown };
  if (text(id) === null || typeof geometry !== "object" || geometry === null) return null;
  const position = (geometry as { coordinates?: unknown }).coordinates;
  if (!Array.isArray(position) || position.length < 2 || number(position[0]) === null || number(position[1]) === null) {
    return null;
  }
  const held = typeof properties === "object" && properties !== null ? Object.entries(properties) : [];
  return { sends: held.some(([key, value]) => isNetworkKey(key) && number(value) !== null) };
}

/** 234 Whether an API's answer is a station network, by the core's `StationNetwork.isNetwork`. */
export function isStationNetwork(answer: unknown): boolean {
  if (typeof answer !== "object" || answer === null || Array.isArray(answer)) return false;
  const features = (answer as { features?: unknown }).features;
  if (!Array.isArray(features)) return false;
  const stations = features.map(station).filter((each) => each !== null);
  return stations.length > 0 && stations.filter((each) => each.sends).length * 2 >= stations.length;
}

/** What the reading shows, or null where it reads no station network. */
export function stationShown(reading: APIReading | null | undefined): StationShown | null {
  const shown = (reading?.stations as { shown?: unknown } | null | undefined)?.shown;
  if (reading?.stations == null) return null;
  return STATION_SHOWN.includes(shown as StationShown) ? (shown as StationShown) : "snowDepth";
}

/** 234 The reading showing `shown` at each station, as `StationShown.reading(over:)`. */
export function readingStations(reading: APIReading, shown: StationShown): APIReading {
  return {
    ...reading,
    nameKey: FEATURE_KEY.name,
    colourKey: FEATURE_KEY.colour,
    headingKey: shown === "wind" ? FEATURE_KEY.heading : null,
    tintKey: null,
    refreshSeconds: reading.refreshSeconds ?? STATIONS_REFRESH,
    keepsLastAnswer: reading.keepsLastAnswer ?? true,
    stations: { ...(typeof reading.stations === "object" && reading.stations !== null ? reading.stations : {}), shown },
  };
}

/** The reading no longer read as stations, its keys left to be guessed as in the app. */
export function readingNoStations(reading: APIReading): APIReading {
  return { ...reading, stations: null, nameKey: null, colourKey: null, headingKey: null };
}

/** 234 Every quantity the core lists, then any other the card already reads. */
export function cardNames(card: WeatherCardSpec, listed: string[]): string[] {
  const names = [...listed];
  for (const value of card.values) if (!names.includes(value.quantity)) names.push(value.quantity);
  return names;
}

export function keyOf(card: WeatherCardSpec, name: string): string {
  return card.values.find((value) => value.quantity === name)?.key ?? "";
}

/**
 * A cleared key drops its value; a new one takes its place in the card's order, as
 * `DetailWeatherCardSettings.setting(key:of:in:)`.
 */
export function withKey(card: WeatherCardSpec, name: string, key: string, order: string[]): WeatherCardSpec {
  const written = key.trim();
  if (!written) return { ...card, values: card.values.filter((value) => value.quantity !== name) };
  if (card.values.some((value) => value.quantity === name)) {
    return {
      ...card,
      values: card.values.map((value) => (value.quantity === name ? { ...value, key: written } : value)),
    };
  }
  const rank = (quantity: string) => {
    const at = order.indexOf(quantity);
    return at < 0 ? order.length : at;
  };
  const values = [...card.values];
  const place = values.findIndex((value) => rank(value.quantity) > rank(name));
  const made: WeatherValue = { quantity: name, key: written };
  values.splice(place < 0 ? values.length : place, 0, made);
  return { ...card, values };
}

/** The quantity's own unit is stored as none, so the card stays as the core writes it. */
export function withUnit(card: WeatherCardSpec, name: string, unit: string, usual: string): WeatherCardSpec {
  return {
    ...card,
    values: card.values.map((value) => {
      if (value.quantity !== name) return value;
      return unit === usual ? { quantity: value.quantity, key: value.key } : { ...value, unit };
    }),
  };
}

/** A ratio has no unit sign of its own. */
export const unitWritten = (unit: string) => (unit === "1" ? "0–1" : unit);

const DECIMALS: Record<string, number> = { "°C": 1, mm: 1 };

/** A tenth for temperatures and rain, whole otherwise; a rise signed. */
export function valueWritten(line: DetailsWeather["tiles"][number]["lines"][number]): string {
  if (line.text) return line.text;
  const decimals = DECIMALS[line.unit] ?? 0;
  const rounded = Number(line.value.toFixed(decimals));
  const signed = line.quantity.startsWith("snowChange") && rounded > 0 ? "+" : "";
  const shown = `${signed}${rounded.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
  return line.unit === "°" ? `${shown}°` : `${shown} ${unitWritten(line.unit)}`;
}

/** A lone `{key}` is kept bare, as the core keeps a card's key; anything more as written. */
export function storedKey(written: string): string {
  const line = written.trim();
  const lone = /^\{([^{}]+)\}$/.exec(line);
  return lone ? lone[1]!.trim() : line;
}

/** A bare key is shown as the template it reads. */
export const shownKey = (stored: string | null | undefined) =>
  !stored ? "" : stored.includes("{") ? stored : `{${stored}}`;
