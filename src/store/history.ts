import { create } from "zustand";
import { backend } from "@backend";
import type { ChangesHistory } from "@/lib/types";
import { editing, offers, told, useViewer } from "./viewer";

/** 323 Edit map › Sharing's Changes card: a shared map's history, as the phone lists it. */
export interface HistoryState {
  mapID: string | null;
  history: ChangesHistory | null;
  /** The change being put back, while the phone's person is asked. */
  restoring: string | null;
}

const FIRST: HistoryState = { mapID: null, history: null, restoring: null };

export const useHistory = create<HistoryState>(() => FIRST);

const set = useHistory.setState;
const get = useHistory.getState;

export const resetHistory = () => set(FIRST, true);

/** 323 Read for each map opened; an answer for a map no longer shown is dropped. */
export async function loadHistory(mapID: string) {
  if (!useViewer.getState().editToken || !offers("history")) return;
  if (get().mapID !== mapID) set({ ...FIRST, mapID });
  const answer = await editing(() => backend.history(mapID), { quiet: true });
  if (answer?.ok && get().mapID === mapID) set({ history: answer.value });
}

/** 323 Undo asks the page's person first, then the phone's, whose refusal is shown as it words it. */
export async function restoreChange(change: string): Promise<boolean> {
  const { mapID, restoring } = get();
  if (!mapID || restoring) return false;
  const words = useViewer.getState().words;
  if (!confirm(`${words.historyUndoAsk}\n\n${words.historyUndoNote}`)) return false;
  set({ restoring: change });
  const history = told(await editing(() => backend.restoreChange(mapID, change)));
  if (get().mapID !== mapID) return false;
  set({ restoring: null });
  if (!history) return false;
  set({ history });
  return true;
}
