"use client";

import { useEffect, useState } from "react";
import type { BuiltInMap } from "@/lib/types";
import { filledIn } from "@/lib/words";
import { builtInMaps, useViewer } from "@/store/viewer";
import { MarkTile } from "./ui/MarkTile";

/** 413 New map's built-in maps, as the phone's New map lists them; nothing where none is offered. */
export function BuiltInMaps({ busy, onAdd }: { busy: boolean; onAdd: (id: string) => void }) {
  const words = useViewer((state) => state.words);
  const offered = useViewer((state) => state.builtInOffered);
  const token = useViewer((state) => state.editToken);
  const [maps, setMaps] = useState<BuiltInMap[]>([]);
  useEffect(() => {
    let gone = false;
    void builtInMaps().then((found) => {
      if (!gone) setMaps(found);
    });
    return () => {
      gone = true;
    };
  }, [offered, token]);
  if (!maps.length) return null;
  return (
    <div className="built-ins" role="group" aria-label={words.builtInMaps}>
      <span className="group-title">{words.builtInMaps}</span>
      {maps.map((each) => (
        <div className="built-in" key={each.id}>
          <MarkTile symbol={each.symbol} />
          <span>
            <b>{each.name}</b>
            <small>{each.summary}</small>
          </span>
          <button
            type="button"
            disabled={busy}
            aria-label={filledIn(words.addBuiltInMap, "map", each.name)}
            onClick={() => onAdd(each.id)}
          >
            {words.add}
          </button>
        </div>
      ))}
    </div>
  );
}
