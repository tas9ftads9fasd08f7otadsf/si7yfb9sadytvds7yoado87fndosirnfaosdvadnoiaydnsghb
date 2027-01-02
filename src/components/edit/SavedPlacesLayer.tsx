"use client";

import { useState } from "react";
import type { SavedLayerOffer } from "@/lib/types";
import { addSavedLayer, useViewer } from "@/store/viewer";
import { MarkTile } from "../ui/MarkTile";
import { Sym } from "../ui/Sym";

/** The row that draws every folder, those made later too. */
const EVERYTHING = "everything";

/** WED-004C: the layer of saved places, its folders ticked as the phone's Add layer does. */
export function SavedPlacesLayer({ offer }: { offer: SavedLayerOffer }) {
  const words = useViewer((state) => state.words);
  // null is Everything
  const [chosen, setChosen] = useState<Set<string> | null>(null);
  const [adding, setAdding] = useState(false);
  const every = offer.folders.map((folder) => folder.id).filter((id) => id !== EVERYTHING);
  const picked = chosen && every.filter((id) => chosen.has(id));
  const isTicked = (id: string) => chosen === null || chosen.has(id);
  const tick = (id: string) => {
    if (id === EVERYTHING) {
      setChosen(chosen === null ? new Set() : null);
      return;
    }
    const next = new Set(chosen ?? every);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  };
  const add = async () => {
    setAdding(true);
    await addSavedLayer(picked ? picked.join(",") : EVERYTHING);
    setAdding(false);
  };
  return (
    <>
      <h2 className="title">{offer.foldersTitle}</h2>
      <div className="list" id="savedFolders" role="group" aria-label={offer.foldersTitle}>
        {offer.folders.map((folder) => (
          <button
            type="button"
            key={folder.id}
            className={isTicked(folder.id) ? "row picked" : "row"}
            data-folder={folder.id}
            aria-pressed={isTicked(folder.id)}
            onClick={() => tick(folder.id)}
          >
            <MarkTile symbol={folder.symbol} small />
            <span className="words">{folder.title}</span>
            <Sym name={isTicked(folder.id) ? "checkmark.circle.fill" : "circle"} />
          </button>
        ))}
      </div>
      <div className="foot-note">{offer.footnote}</div>
      <button
        type="button"
        className="action"
        id="addSavedLayer"
        disabled={picked?.length === 0 || adding}
        onClick={() => void add()}
      >
        <Sym name="plus" />
        {words.add}
      </button>
    </>
  );
}
