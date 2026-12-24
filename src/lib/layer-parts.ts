import type { OptionSection } from "./types";

export type LayerPart = "general" | "styling" | "details" | "data";

/** The app's Edit layer order: General, Styling, Details, Data. */
export const LAYER_PARTS: LayerPart[] = ["general", "styling", "details", "data"];

/** 251: tabs only where the phone says which each section stands on; an older one gets one column. */
export const hasParts = (sections?: OptionSection[]) => !sections || sections.every((one) => one.part);

/** What a tap asks of a server, which the app files under Details with the sheet and its pictures. */
const TAP_REQUESTS = new Set(["answersFromServer", "identifyRequest"]);

/** 327 The sheet's layout and its pictures, and a server's tap requests: the app's Details part. */
const isDetails = (one: OptionSection) => one.kind === "details" || (one.key != null && TAP_REQUESTS.has(one.key));

/** Whether a section has something to show on a tab; the phone files Details' sections under Styling and Data. */
export const onPart = (one: OptionSection, part: LayerPart) =>
  part === "details" ? isDetails(one) : !isDetails(one) && one.part === part;

/** The app's Edit layer shows Data and Details only for a layer that has something there. */
export const partsOffered = (sections?: OptionSection[]): LayerPart[] =>
  LAYER_PARTS.filter((each) => (each !== "data" && each !== "details") || sections?.some((one) => onPart(one, each)));

/** What a tab holds of the phone's sections. */
export const inPart = (sections: OptionSection[], part: LayerPart) => sections.filter((one) => onPart(one, part));

/** 347 An API layer nothing places yet: its keys stand on Styling, and its look follows them. */
export const awaitsPlace = (sections?: OptionSection[]) =>
  sections?.some((one) => one.key === "coordinates" && one.part === "styling") === true;

export const isAppearance = (one: OptionSection) => one.key === "appearance" && one.kind === "choice";
