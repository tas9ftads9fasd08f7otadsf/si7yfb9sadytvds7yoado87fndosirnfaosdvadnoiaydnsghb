import type { OptionSection } from "./types";

export type Aspect = "colour" | "mark" | "text" | "shown" | "stacking" | "linesAndAreas";
export type MarkKind = "dot" | "circled" | "alone";

export const ASPECT_WORDS = {
  colour: "apiColour",
  mark: "markAspect",
  text: "textAspect",
  shown: "shownAspect",
  stacking: "stackingAspect",
  linesAndAreas: "linesAndAreas",
} as const;

const isAPI = (kind: string) => kind.trim().toLowerCase() === "api";

/** 391: no marker leaves a layer's points to their text; the phone sends the question for a point layer. */
export const hidesMarks = (sections: OptionSection[]) =>
  sections.find((one) => one.key === "hidesMarks")?.value === "1";

/** A layer draws points where the phone offers a mark for them, or asks whether to show one. */
export const drawsPoints = (sections: OptionSection[]) =>
  sections.some((one) => one.aspect === "mark" || one.key === "hidesMarks");

/** 391: as the app's `FeatureStyleAspect.offered(for:drawing:)`: the tabs a Map content choice still sets. */
function bySelectedContent(offered: Aspect[], sections: OptionSection[]): Aspect[] {
  if (hidesMarks(sections)) return offered.filter((one) => one === "text" || one === "shown");
  const choice = sections.find((one) => one.key === "mapContent")?.value;
  if (choice === "layersOwn") return offered.filter((one) => one !== "colour" && one !== "linesAndAreas");
  if (choice === "designed") return offered.filter((one) => one !== "linesAndAreas");
  return offered;
}

/** As the app's `FeatureStyleAspect.offered`: an API stacks, a file where the phone sends it. */
export function aspectsOffered(kind: string, sections: OptionSection[]): Aspect[] {
  return bySelectedContent(kindAspects(kind, sections), sections);
}

function kindAspects(kind: string, sections: OptionSection[]): Aspect[] {
  if (!drawsPoints(sections)) return ["colour"];
  // 291: what shows where features crowd, from a phone that sends the choice
  const shown = sections.some((one) => one.aspect === "shown") ? ["shown" as const] : [];
  if (isAPI(kind)) return ["colour", "mark", "text", ...shown, "stacking"];
  // 251 TestFlight AIKo: a GeoJSON file groups its points; the phone sends the choice for it alone.
  const stacks = sections.some((one) => one.aspect === "stacking");
  // 173: a track file's lines are drawn as it says, so the phone sends no width for them.
  const lines = sections.some((one) => one.aspect === "linesAndAreas");
  return [
    "colour",
    "mark",
    "text",
    ...shown,
    ...(stacks ? ["stacking" as const] : []),
    ...(lines ? ["linesAndAreas" as const] : []),
  ];
}

export const markOf = (sections: OptionSection[]): MarkKind => {
  const value = sections.find((one) => one.key === "pointMark")?.value;
  return value === "circled" || value === "alone" ? value : "dot";
};

export const colourTitleKey = (mark: MarkKind) =>
  mark === "dot" ? "dotColour" : mark === "circled" ? "circleColour" : "iconColour";

/** What the phone sent, held to what the layer's kind is offered. */
export const offeredSections = (kind: string, sections: OptionSection[]) => {
  const offered = aspectsOffered(kind, sections);
  return sections.filter((one) => !one.aspect || offered.includes(one.aspect));
};
