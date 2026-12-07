import type { OptionChoice } from "./types";

/** The most countries the phone lets one layer name (maps-core's `countryLimit`). */
export const COUNTRY_LIMIT = 60;

/** LMK-004C: the phone's comma-joined codes as a list, empty for everywhere. */
export function pickedCountries(value: string | null | undefined): string[] {
  const codes = (value ?? "")
    .split(",")
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean);
  return [...new Set(codes)];
}

/** What to send once `code` is switched on or off: the codes joined, sorted, empty for everywhere. */
export function countriesAfter(value: string | null | undefined, code: string, isOn: boolean): string {
  const picked = pickedCountries(value).filter((each) => each !== code.toUpperCase());
  return (isOn ? [...picked, code.toUpperCase()] : picked).sort().join(",");
}

/** The picked countries first, in the phone's order; a search adds the others it matches. */
export function listedCountries(
  options: OptionChoice[],
  value: string | null | undefined,
  query: string,
): OptionChoice[] {
  const picked = new Set(pickedCountries(value));
  const wanted = query.trim().toLocaleLowerCase();
  const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
  const matches = (each: OptionChoice) =>
    fold(each.title).includes(fold(wanted)) || each.id.toLocaleLowerCase() === wanted;
  return [
    ...options.filter((each) => picked.has(each.id)),
    ...(wanted ? options.filter((each) => !picked.has(each.id) && matches(each)) : []),
  ];
}
