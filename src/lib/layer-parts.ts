import type { OptionSection } from "./types";

export type LayerPart = "general" | "styling" | "data";

export const LAYER_PARTS: LayerPart[] = ["general", "styling", "data"];

/** 251: tabs only where the phone says which each section stands on; an older one gets one column. */
export const hasParts = (sections?: OptionSection[]) => !sections || sections.every((one) => one.part);

/** The Details section's pictures are the app's Assets row, which stands on Data, its layout on Styling. */
const hasAssets = (one: OptionSection) => one.kind === "details" && one.layout?.assets !== undefined;

/** Whether a section has something to show on a tab. */
export const onPart = (one: OptionSection, part: LayerPart) => one.part === part || (part === "data" && hasAssets(one));

/** The app's Edit layer shows Data only for a layer that has something to read or reach. */
export const partsOffered = (sections?: OptionSection[]): LayerPart[] =>
  LAYER_PARTS.filter((each) => each !== "data" || sections?.some((one) => onPart(one, "data")));

/** What a tab holds of the phone's sections. */
export const inPart = (sections: OptionSection[], part: LayerPart) => sections.filter((one) => onPart(one, part));

export const isAppearance = (one: OptionSection) => one.key === "appearance" && one.kind === "choice";
