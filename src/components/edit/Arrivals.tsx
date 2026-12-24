"use client";

import { useEffect, useRef, useState } from "react";
import { isTyped } from "@/lib/typing";
import { addressArrived, addressIn, arrivalRefusal, fileArrived, takesArrivals } from "@/store/arrivals";
import { shownMapOf, useViewer } from "@/store/viewer";
import { Sym } from "../ui/Sym";

const holdsFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;

/** A picker takes a dropped file itself, and another part of the page may have taken it. */
const isTaken = (event: DragEvent) =>
  event.defaultPrevented || (event.target instanceof HTMLInputElement && event.target.type === "file");

/** 344 A file dropped on the page or an address pasted there, given to Add layer. */
export function Arrivals() {
  const [isOver, setOver] = useState(false);
  useEffect(() => {
    const over = (event: DragEvent) => {
      if (!holdsFiles(event) || isTaken(event)) return;
      // Always taken: left to the browser, it would open the file in place of the page.
      event.preventDefault();
      const isTaking = takesArrivals();
      if (event.dataTransfer) event.dataTransfer.dropEffect = isTaking ? "copy" : "none";
      setOver(isTaking);
    };
    const leave = (event: DragEvent) => {
      if (event.relatedTarget == null) setOver(false);
    };
    const drop = (event: DragEvent) => {
      setOver(false);
      if (!holdsFiles(event) || isTaken(event)) return;
      event.preventDefault();
      const file = event.dataTransfer?.files[0];
      if (file) fileArrived(file);
    };
    const paste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || isTyped(event.target) || isTyped(document.activeElement)) return;
      const address = addressIn(event.clipboardData?.getData("text/plain") ?? "");
      if (!address || !takesArrivals()) return;
      event.preventDefault();
      addressArrived(address);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    document.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      document.removeEventListener("paste", paste);
    };
  }, []);
  return isOver ? <DropOverlay /> : null;
}

function DropOverlay() {
  const words = useViewer((state) => state.words);
  const name = useViewer((state) => shownMapOf(state)?.name);
  const box = useRef<HTMLDivElement>(null);
  const refusal = arrivalRefusal("addFile");
  useEffect(() => {
    // Only the top layer stands over Add layer's own window; a browser without it draws below.
    box.current?.showPopover?.();
  }, []);
  return (
    <div id="dropOverlay" ref={box} popover="manual" className={refusal ? "refused" : undefined}>
      <div role="status">
        <Sym name={refusal ? "lock" : "square.and.arrow.down"} />
        <b>{refusal ?? words.dropToAdd}</b>
        {refusal ? null : <small>{name}</small>}
      </div>
    </div>
  );
}
