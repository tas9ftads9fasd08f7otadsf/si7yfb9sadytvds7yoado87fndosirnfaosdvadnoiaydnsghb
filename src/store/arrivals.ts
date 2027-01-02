import { create } from "zustand";
import { notice, offers, showSwitcher, shownMapOf, toggleAddingPackages, useViewer } from "./viewer";

/** 344 The parts of Add layer that a dropped file or a pasted address opens. */
export type ArrivalSource = "file" | "tile" | "wms" | "wmts" | "geojson" | "archive";

/** 344 What was last dropped or pasted on the page, for Add layer to take. */
export interface Arrival {
  /** Counts each arrival, so Add layer's part starts anew with it; 0 is none. */
  count: number;
  source: ArrivalSource | null;
  address: string;
  file: File | null;
}

const NONE = { source: null, address: "", file: null };

export const useArrival = create<Arrival>(() => ({ count: 0, ...NONE }));

const get = useArrival.getState;
const set = useArrival.setState;

const COVERING = ["details", "assets", "data", "settings", "maps", "unlock"];

/** 344 Whether the map is on screen with no other window over it, so an arrival is meant for it. */
export function takesArrivals(): boolean {
  const viewer = useViewer.getState();
  if (viewer.standing !== "admitted" || !shownMapOf(viewer) || COVERING.includes(viewer.route.screen)) return false;
  return viewer.addingPackages || document.querySelector("dialog[open]") == null;
}

/** 344 Why this browser may not add to the map on screen, in words; null where it may. */
export function arrivalRefusal(feature: "addFile" | "addLayer"): string | null {
  const viewer = useViewer.getState();
  const { words } = viewer;
  const shown = shownMapOf(viewer);
  if (!offers(feature)) return words.notOnSite;
  if (!viewer.editToken) return words.arrivalNeedsEdit;
  if (shown?.role === "view") return words.arrivalReadOnly;
  return shown?.isLocked ? words.arrivalLocked : null;
}

function arrive(feature: "addFile" | "addLayer", arrival: Omit<Arrival, "count">) {
  if (!takesArrivals()) return;
  const refusal = arrivalRefusal(feature);
  if (refusal) return notice(refusal);
  set({ count: get().count + 1, ...arrival });
  const { addingPackages, switcherOpen } = useViewer.getState();
  if (switcherOpen) showSwitcher(false);
  useViewer.setState({ serviceRead: null, gpRead: null });
  if (!addingPackages) toggleAddingPackages();
}

export const fileArrived = (file: File) => arrive("addFile", { source: "file", address: "", file });

export const addressArrived = (address: string) =>
  arrive("addLayer", { source: sourceOf(address), address, file: null });

/** 344 The dropped file, handed over once. */
export function takeFile(): File | null {
  const { file } = get();
  if (file) set({ file: null });
  return file;
}

export function forgetArrival() {
  if (get().source) set(NONE);
}

/** 344 The pasted text where it is one web address and nothing else, its tile slots kept. */
export function addressIn(text: string): string | null {
  const address = text.trim();
  return /^https?:\/\/[^\s/?#]\S*$/i.test(address) ? address : null;
}

/** 344 The part that reads an address; Tile URL asks what any other one is. */
export function sourceOf(address: string): ArrivalSource {
  const [path = "", query = ""] = address.split("#")[0]!.split(/\?(.*)/s);
  if (offers("addFile")) {
    if (/\.geojson$/i.test(path)) return "geojson";
    if (/\.(pmtiles|mbtiles)$/i.test(path)) return "archive";
  }
  // A template with slots is a tile's address, even one made of a service's request.
  if (!offers("readService") || address.includes("{")) return "tile";
  const service = /(?:^|&)service=(wmts|wms)(?:&|$)/i.exec(query)?.[1]?.toLowerCase();
  if (service) return service as "wms" | "wmts";
  return /\/wmtscapabilities\.xml$/i.test(path) ? "wmts" : "tile";
}
