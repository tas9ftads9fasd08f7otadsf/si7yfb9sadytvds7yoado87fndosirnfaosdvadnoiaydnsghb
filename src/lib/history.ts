import type { ChangeRow } from "./types";

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** 323 When a change was made, worded as the app's relative time is: minutes, hours or days ago. */
export function relativeWord(at: number, now: number, locale?: string): string {
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const ago = Math.max(0, now - at);
  for (const [unit, seconds] of STEPS) if (ago >= seconds) return format.format(-Math.floor(ago / seconds), unit);
  return format.format(0, "second");
}

/** 323 `Ana · 2 hours ago`, or the time alone for a change nobody is named on. */
export function historyByline(row: Pick<ChangeRow, "at" | "author">, now: number, locale?: string): string {
  const when = relativeWord(row.at, now, locale);
  return row.author ? `${row.author} \u00B7 ${when}` : when;
}
