import { create } from "zustand";
import { backend } from "@backend";
import type { UndoState } from "@/backend/types";
import { editing, notice, takeUndone, useViewer } from "./viewer";

/** 377 This browser's steps back and forward in the open map. */
export interface Undoing {
  mapID: string | null;
  /** Null until the phone said how many; it stays so for a phone without undo. */
  steps: UndoState | null;
  busy: boolean;
}

const FIRST: Undoing = { mapID: null, steps: null, busy: false };

export const useUndo = create<Undoing>(() => FIRST);

const set = useUndo.setState;
const get = useUndo.getState;

export const resetUndo = () => set(FIRST, true);

/** 377 Read after every change; an answer for a map no longer shown is dropped. */
export async function loadUndo() {
  const { mapID, editToken } = useViewer.getState();
  if (!mapID || !editToken || !backend.undoState) return;
  if (get().mapID !== mapID) set({ ...FIRST, mapID });
  const answer = await editing(() => backend.undoState!(mapID), { quiet: true });
  if (get().mapID !== mapID) return;
  set({ steps: answer?.ok ? answer.value : null });
}

/** 377 One step back, or forward with `redo`; a second press waits for the first. */
export async function undoStep(redo = false) {
  const { mapID, steps, busy } = get();
  if (!mapID || busy || !(redo ? steps?.redo : steps?.undo)) return;
  set({ busy: true });
  const answer = await editing(() => backend.undo!(mapID, redo));
  if (answer?.ok) await takeUndone(mapID, answer.value);
  else if (answer) {
    const words = useViewer.getState().words;
    notice(answer.status === 412 ? words.undoChanged : answer.status === 404 ? words.nothingToUndo : answer.said);
  }
  set({ busy: false });
  await loadUndo();
}
