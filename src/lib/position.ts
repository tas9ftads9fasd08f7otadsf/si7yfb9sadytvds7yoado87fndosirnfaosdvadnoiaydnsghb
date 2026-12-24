import { answerItems, answerKeys, coordinateParts, itemValue, numberOf } from "./answer";
import type { APIReading } from "./types";

/** Where one point of an answer lands, read as the phone's `APIFeatureReader.position` reads it. */
export interface Place {
  lat: number;
  lon: number;
}

export type Order = "latitudeFirst" | "longitudeFirst";

// a number past ±90 settles which way round, whatever was picked
function placed(first: number, second: number, order: Order): Place {
  const made = order === "latitudeFirst" ? { lat: first, lon: second } : { lat: second, lon: first };
  return Math.abs(made.lat) > 90 && Math.abs(made.lon) <= 90 ? { lat: made.lon, lon: made.lat } : made;
}

/** `48°08'53.2"N` and plainer spellings; NaN where it is not a coordinate. */
export function degrees(text: string): number {
  let sign = 1;
  const numbers: number[] = [];
  for (const part of text.toUpperCase().match(/[0-9.\-NSEW]+/g) ?? []) {
    if (/^[SW]|[SW]$/.test(part)) sign = -1;
    const digits = part.replace(/[NSEW]/g, "");
    if (digits && Number.isFinite(Number(digits))) numbers.push(Number(digits));
  }
  const [whole, minutes = 0, seconds = 0] = numbers;
  if (whole === undefined) return Number.NaN;
  return (whole < 0 ? -1 : sign) * (Math.abs(whole) + minutes / 60 + seconds / 3600);
}

/** Both coordinates from one value: a list as GeoJSON, or a text such as "47.4, 19.0". */
function both(value: unknown, order: Order | null): Place | null {
  if (Array.isArray(value) && value.length >= 2) {
    const [first, second] = [numberOf(value[0]), numberOf(value[1])];
    if (!Number.isNaN(first) && !Number.isNaN(second)) return placed(first, second, order ?? "longitudeFirst");
  }
  if (typeof value !== "string") return null;
  const parts = value.split(/[,;|/ ]+/).filter(Boolean);
  const numbers = parts.map((part) => (Number.isNaN(Number(part)) ? degrees(part) : Number(part)));
  const [first, second] = numbers.filter((each) => !Number.isNaN(each));
  return first === undefined || second === undefined ? null : placed(first, second, order ?? "latitudeFirst");
}

const trimmed = (key: string | undefined) => (key ?? "").trim();
const setOrder = (reading: APIReading) => (reading.positionOrder || null) as Order | null;

/** Whether enough is said for a point to be made at all. */
export function namesAPosition(reading: APIReading): boolean {
  return reading.spelling === "position"
    ? trimmed(reading.positionKey) !== ""
    : trimmed(reading.latitudeKey) !== "" && trimmed(reading.longitudeKey) !== "";
}

/** Where the first point lands, null with no key picked or none that holds a place. */
export function placeOf(item: unknown, reading: APIReading): Place | null {
  if (item === undefined || !namesAPosition(reading)) return null;
  const at = (key: string) => itemValue(item, key.trim());
  let made: Place | null;
  if (reading.spelling === "position") made = both(at(reading.positionKey), setOrder(reading));
  else {
    const read = (key: string) => {
      const value = at(key);
      if (reading.spelling !== "degreesMinutesSeconds") return numberOf(value);
      return typeof value === "string" || typeof value === "number" ? degrees(String(value)) : Number.NaN;
    };
    made = { lat: read(reading.latitudeKey), lon: read(reading.longitudeKey) };
  }
  return made && Math.abs(made.lat) <= 90 && Math.abs(made.lon) <= 180 ? made : null;
}

/** The first thing the points are read from. */
export function firstItem(answer: unknown, reading: APIReading): unknown {
  return answerItems(answer, reading.itemsPath)[0];
}

/** The keys that place the first point; with none, every key that could hold a place. */
export function candidates(answer: unknown, reading: APIReading): string[] {
  const first = firstItem(answer, reading);
  const possible = answerKeys(answer, reading.itemsPath, true).filter(
    (node) => node.kind === "text" || node.kind === "list",
  );
  const paths = possible.map((node) => node.path);
  const placing = paths.filter((path) => {
    const value = itemValue(first, path);
    // the keys list shows a pair joined, so the value itself is asked
    return (coordinateParts(value) !== null || typeof value === "string") && both(value, null) !== null;
  });
  return placing.length ? placing : paths;
}

/** Latitude and longitude read from two keys, as the picker names them; "" otherwise. */
export function pairOf(reading: APIReading): string {
  if (reading.spelling === "position" || !namesAPosition(reading)) return "";
  return `${trimmed(reading.latitudeKey)}, ${trimmed(reading.longitudeKey)}`;
}

/** `latLng` and `lat_lon` say latitude first; `lngLat` and `lonlat` say the other. */
export function orderNamed(key: string): Order | null {
  const name = (key.split(".").pop() ?? key).toLowerCase();
  if (name.startsWith("lat")) return "latitudeFirst";
  return name.startsWith("lng") || name.startsWith("lon") ? "longitudeFirst" : null;
}

/** The order a one-key point is read in now: the one set, or the reader's guess for its kind. */
export function orderOf(reading: APIReading, item: unknown): Order {
  const set = setOrder(reading);
  if (set) return set;
  return Array.isArray(itemValue(item, reading.positionKey)) ? "longitudeFirst" : "latitudeFirst";
}
