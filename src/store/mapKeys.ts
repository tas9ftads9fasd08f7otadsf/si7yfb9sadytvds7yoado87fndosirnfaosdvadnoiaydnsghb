import { create } from "zustand";
import { backend } from "@backend";
import type { MapKeys } from "@/lib/types";
import { drawStyle, editing, offers, told, useViewer } from "./viewer";

/** 326 Edit map's missing keys: only what the phone names, never a value it holds. */
export interface MapKeysState {
  mapID: string | null;
  keys: MapKeys | null;
  saving: boolean;
}

const FIRST: MapKeysState = { mapID: null, keys: null, saving: false };

export const useMapKeys = create<MapKeysState>(() => FIRST);

const set = useMapKeys.setState;
const get = useMapKeys.getState;

export const resetMapKeys = () => set(FIRST, true);

/** An answer for a map no longer shown is dropped. */
export async function loadMapKeys(mapID: string) {
  if (!useViewer.getState().editToken || !offers("mapKeys")) return;
  if (get().mapID !== mapID) set({ mapID, keys: null, saving: false });
  const answer = await editing(() => backend.mapKeys(mapID), { quiet: true });
  if (answer?.ok && get().mapID === mapID) set({ keys: answer.value });
}

/** The keys written by id; blank ones are left out. True once the phone took them, which redraws the map. */
export async function enterMapKeys(values: Record<string, string>): Promise<boolean> {
  const { mapID, saving } = get();
  const given = Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim() !== ""));
  if (!mapID || saving || Object.keys(given).length === 0) return false;
  set({ saving: true });
  const answer = told(await editing(() => backend.enterMapKeys(mapID, given)));
  if (get().mapID !== mapID) return false;
  set({ saving: false, ...(answer ? { keys: answer } : {}) });
  if (answer) drawStyle();
  return answer != null;
}
