import type { APIReading } from "./types";

/** AVB-010C The level a region is coloured by, as the core's `LevelPart` names it. */
export const LEVEL_PARTS = ["highest", "above", "below", "morning", "afternoon"] as const;
export type LevelPart = (typeof LEVEL_PARTS)[number];

/** The page's word for each, a key of `ENGLISH`. */
export const LEVEL_WORDS: Record<LevelPart, string> = {
  highest: "avalancheHighest",
  above: "avalancheAbove",
  below: "avalancheBelow",
  morning: "avalancheMorning",
  afternoon: "avalancheAfternoon",
};

export const AVALANCHE_LABELS = ["icon", "number"] as const;
export type AvalancheLabels = (typeof AVALANCHE_LABELS)[number];

/** How a layer reads bulletins, as the core's `AvalancheReading` is written. */
export interface AvalancheReading {
  shown: LevelPart;
  labels?: AvalancheLabels | null;
  outlines?: string | null;
  [other: string]: unknown;
}

const FEATURE_KEY = { name: "riki_name", colour: "riki_color" };
/** Bulletins come at 17:00 and are updated by 08:00, so half an hour is often enough. */
const BULLETINS_REFRESH = 1800;
const DANGER_LEVELS = new Set(["low", "moderate", "considerable", "high", "very_high", "no_snow", "no_rating"]);

function text(value: unknown): string | null {
  if (typeof value === "string") return value === "" ? null : value;
  return typeof value === "number" && Number.isFinite(value) ? String(value) : null;
}

/** The regions a bulletin names, where it also rates a level, as `AvalancheBulletins.bulletin`. */
function regionsOf(item: unknown): string[] {
  if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
  const { regions, dangerRatings } = item as { regions?: unknown; dangerRatings?: unknown };
  const rated =
    Array.isArray(dangerRatings) &&
    dangerRatings.some((rating) => DANGER_LEVELS.has(text((rating as { mainValue?: unknown })?.mainValue) ?? ""));
  if (!rated || !Array.isArray(regions)) return [];
  return regions.map((region) => text((region as { regionID?: unknown })?.regionID)).filter((id) => id !== null);
}

function items(answer: unknown): unknown[] {
  if (Array.isArray(answer)) return answer;
  if (typeof answer !== "object" || answer === null) return [];
  const listed = (answer as { bulletins?: unknown }).bulletins;
  return Array.isArray(listed) ? listed : [answer];
}

/** AVB-010C The regions CAAML v6 bulletins name, as `APIFeatureReader.regions(namedIn:)`; 0 is none. */
export function bulletinRegions(answer: unknown): number {
  return new Set(items(answer).flatMap(regionsOf)).size;
}

/** Whether an API's answer is avalanche bulletins, by the core's `AvalancheBulletins.isBulletins`. */
export const isBulletins = (answer: unknown) => bulletinRegions(answer) > 0;

/** How the reading reads bulletins, or null where it reads none. */
export function avalancheOf(reading: APIReading | null | undefined): AvalancheReading | null {
  const avalanche = reading?.avalanche;
  if (typeof avalanche !== "object" || avalanche === null) return null;
  const shown = (avalanche as { shown?: unknown }).shown;
  return {
    ...(avalanche as AvalancheReading),
    shown: LEVEL_PARTS.includes(shown as LevelPart) ? (shown as LevelPart) : "highest",
  };
}

export const labelsOf = (avalanche: AvalancheReading): AvalancheLabels =>
  avalanche.labels === "number" ? "number" : "icon";

/** AVB-010C The reading drawing bulletins as `avalanche` says, as `AvalancheReading.reading(over:)`. */
export function readingBulletins(reading: APIReading, avalanche: AvalancheReading): APIReading {
  return {
    ...reading,
    nameKey: FEATURE_KEY.name,
    colourKey: FEATURE_KEY.colour,
    headingKey: null,
    tintKey: null,
    refreshSeconds: reading.refreshSeconds ?? BULLETINS_REFRESH,
    keepsLastAnswer: reading.keepsLastAnswer ?? true,
    avalanche,
  };
}

/** The reading no longer read as bulletins, its keys left to be guessed as in the app. */
export function readingNoBulletins(reading: APIReading): APIReading {
  return { ...reading, avalanche: null, nameKey: null, colourKey: null };
}

const EUREGIO_LANGUAGES = ["en", "de", "it", "fr", "es", "ca", "oc", "sl"];
const SWISS_LANGUAGES = ["de", "fr", "it", "en"];

function service(address: string): "euregio" | "swiss" | null {
  let host: string;
  try {
    host = new URL(address.trim()).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (host === "avalanche.report" || host.endsWith(".avalanche.report")) return "euregio";
  if (host === "aws.slf.ch" || host.endsWith(".slf.ch")) return "swiss";
  return null;
}

/** Two lowercase letters between `_` and `_`, or between slashes, the last in the path. */
function languageAt(address: string): number | null {
  const query = address.indexOf("?");
  const path = query < 0 ? address : address.slice(0, query);
  let found: number | null = null;
  for (let at = 0; at + 3 < path.length; at += 1) {
    const opening = path[at];
    if (
      (opening === "_" || opening === "/") &&
      path[at + 3] === opening &&
      /^[a-z]{2}$/.test(path.slice(at + 1, at + 3))
    ) {
      found = at + 1;
      at += 2;
    }
  }
  return found;
}

/** The language the address asks for: Euregio's `_en_`, SLF's `/en/`. */
export function languageOf(address: string): string | null {
  const at = languageAt(address);
  return at === null ? null : address.slice(at, at + 2);
}

/** AVB-010C The languages the address's service offers, its own first where the list lacks it. */
export function languagesOf(address: string): string[] | null {
  const current = languageOf(address);
  if (current === null) return null;
  const kind = service(address);
  const offered = kind === "euregio" ? EUREGIO_LANGUAGES : kind === "swiss" ? SWISS_LANGUAGES : [];
  return offered.includes(current) ? offered : [current, ...offered];
}

/** The same address in another language; unchanged where it names none. */
export function addressIn(address: string, language: string): string {
  const at = languageAt(address);
  return at === null ? address : address.slice(0, at) + language + address.slice(at + 2);
}

/** A bulletin card as the core's `DetailAvalancheCard` writes it, sent back whole. */
export interface AvalancheCardSpec {
  parts?: string[] | null;
  texts?: string | null;
  link?: string | null;
}

/** The parts shown, in order; every part where the card lists none. */
export function shownParts(card: AvalancheCardSpec, all: string[]): string[] {
  return card.parts ? card.parts.filter((part) => all.includes(part)) : all;
}

/** The parts shown, then the rest, as `DetailAvalancheCardSettings.listed`. */
export function listedParts(card: AvalancheCardSpec, all: string[]): string[] {
  const shown = shownParts(card, all);
  return [...shown, ...all.filter((part) => !shown.includes(part))];
}

/** Every part on in the default order stores nothing; parts this page does not know stay. */
function storing(card: AvalancheCardSpec, shown: string[], all: string[]): AvalancheCardSpec {
  const unknown = (card.parts ?? []).filter((part) => !all.includes(part));
  const plain = unknown.length === 0 && shown.length === all.length && shown.every((part, at) => part === all[at]);
  return { ...card, parts: plain ? null : [...shown, ...unknown] };
}

/** AVB-010C A part on or off, back in its listed place, as `DetailAvalancheCardSettings.switching`. */
export function switchedPart(card: AvalancheCardSpec, part: string, on: boolean, all: string[]): AvalancheCardSpec {
  const shown = shownParts(card, all).filter((each) => each !== part);
  if (on) {
    const before = listedParts(card, all).slice(0, listedParts(card, all).indexOf(part));
    const last = before.filter((each) => shown.includes(each)).at(-1);
    shown.splice(last === undefined ? 0 : shown.indexOf(last) + 1, 0, part);
  }
  return storing(card, shown, all);
}

/** AVB-010C A shown part one place up (-1) or down (1) among the shown. */
export function movedPart(card: AvalancheCardSpec, part: string, by: -1 | 1, all: string[]): AvalancheCardSpec {
  const shown = shownParts(card, all);
  const at = shown.indexOf(part);
  const to = at + by;
  if (at < 0 || to < 0 || to >= shown.length) return card;
  shown.splice(at, 1);
  shown.splice(to, 0, part);
  return storing(card, shown, all);
}
