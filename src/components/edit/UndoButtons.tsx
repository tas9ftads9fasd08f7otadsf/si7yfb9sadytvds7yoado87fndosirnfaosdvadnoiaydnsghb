"use client";

import { useEffect } from "react";
import { loadUndo, undoStep, useUndo } from "@/store/undo";
import { useViewer } from "@/store/viewer";
import { Sym } from "../ui/Sym";

// 377 A switch or a slider that keeps the focus is no text field.
const NOT_TYPED = new Set(["checkbox", "radio", "range", "button", "color", "file", "submit", "reset"]);

export function typesInto(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !NOT_TYPED.has(target.type);
  return (
    target.tagName === "TEXTAREA" ||
    target.isContentEditable ||
    target.closest("[contenteditable]:not([contenteditable=false])") != null
  );
}

/** ⌘Z or Ctrl+Z is "undo"; ⇧⌘Z, Ctrl+Shift+Z or Ctrl+Y is "redo". */
export function undoKey(event: KeyboardEvent): "undo" | "redo" | null {
  if (event.altKey || !(event.metaKey || event.ctrlKey)) return null;
  const key = event.key.toLowerCase();
  if (key === "z") return event.shiftKey ? "redo" : "undo";
  return key === "y" && event.ctrlKey && !event.shiftKey ? "redo" : null;
}

/** 377 Edit map's Undo and Redo, with their keys, for this browser's own changes. */
export function UndoButtons() {
  const words = useViewer((state) => state.words);
  const mapID = useViewer((state) => state.mapID);
  const portable = useViewer((state) => state.portable);
  const token = useViewer((state) => state.editToken);
  const steps = useUndo((state) => (state.mapID === mapID ? state.steps : null));
  const busy = useUndo((state) => state.busy);
  useEffect(() => {
    void loadUndo();
  }, [mapID, portable, token]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const asked = undoKey(event);
      if (!asked || event.defaultPrevented || event.repeat || typesInto(event.target)) return;
      // A window over the page holds its own work, which this would change behind it.
      if (document.querySelector("dialog[open]")) return;
      const held = useUndo.getState().steps;
      if (!held) return;
      event.preventDefault();
      void undoStep(asked === "redo");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  if (!steps) return null;
  return (
    <>
      <button
        type="button"
        className="tool round"
        id="editUndo"
        aria-label={words.editUndo}
        title={words.editUndo}
        aria-keyshortcuts="Control+Z Meta+Z"
        disabled={busy || !steps.undo}
        onClick={() => void undoStep()}
      >
        <Sym name="arrow.uturn.backward" />
      </button>
      {steps.redo ? (
        <button
          type="button"
          className="tool round"
          id="editRedo"
          aria-label={words.editRedo}
          title={words.editRedo}
          aria-keyshortcuts="Control+Y Meta+Shift+Z"
          disabled={busy}
          onClick={() => void undoStep(true)}
        >
          <Sym name="arrow.uturn.forward" />
        </button>
      ) : null}
    </>
  );
}
