import { create } from "zustand";
import { backend } from "@backend";
import type { MapCredits } from "@/lib/types";
import { editing, offers, useViewer } from "./viewer";

/** 325 Edit map's Credits: what the phone lists of the map on screen, read for each map opened. */
export interface CreditsState {
  mapID: string | null;
  credits: MapCredits | null;
}

const FIRST: CreditsState = { mapID: null, credits: null };

export const useCredits = create<CreditsState>(() => FIRST);

export const resetCredits = () => useCredits.setState(FIRST, true);

/** An answer for a map no longer shown is dropped. */
export async function loadCredits(mapID: string) {
  if (!useViewer.getState().editToken || !offers("credits")) return;
  if (useCredits.getState().mapID !== mapID) useCredits.setState({ mapID, credits: null });
  const answer = await editing(() => backend.credits(mapID), { quiet: true });
  if (answer?.ok && useCredits.getState().mapID === mapID) useCredits.setState({ credits: answer.value });
}
