import { groundID } from "./ground";
import { hasParts, partsOffered } from "./layer-parts";
import type { Route } from "./route";
import type { LayerOptions, Portable } from "./types";

export interface Standing {
  portable: Portable;
  options: LayerOptions | null;
  mayEdit: boolean;
}

/** 366 The nearest page that exists to an Edit map address; the same route where it stands. */
export function standingRoute(route: Route, { portable, options, mayEdit }: Standing): Route {
  if (route.screen !== "edit" && route.screen !== "details" && route.screen !== "assets") return route;
  const { map } = route;
  if (!mayEdit) return { screen: "map", map };
  if (route.layer == null) return route;
  const id = route.layer.toUpperCase();
  const isHeld = portable.stack?.some((each) => each.id.toUpperCase() === id);
  if (!isHeld || id === groundID(portable.id)) return { screen: "edit", map, tab: "layers" };
  // The phone's list comes after the map, so a part is judged only once it is known.
  const sections = options?.layers.find((each) => each.id.toUpperCase() === id)?.sections;
  if (!sections) return route;
  if (route.screen !== "edit") {
    const isLaidOut = sections.some((each) => each.kind === "details" && each.layout);
    return isLaidOut ? route : { screen: "edit", map, tab: "layers", layer: route.layer, part: "general" };
  }
  const { part = "general" } = route;
  const stands = part === "general" || (hasParts(sections) && partsOffered(sections).includes(part));
  return stands ? route : { ...route, part: "general" };
}
