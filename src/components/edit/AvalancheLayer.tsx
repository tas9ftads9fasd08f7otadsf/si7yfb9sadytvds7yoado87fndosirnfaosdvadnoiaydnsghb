"use client";

import { useEffect, useState } from "react";
import { addAvalanche, askAvalanche, useViewer } from "@/store/viewer";
import { Skeleton } from "../Overlays";
import { Sym } from "../ui/Sym";
import { Ticks } from "./OptionsPanel";

/** 368 Add layer's built-in Avalanche bulletin: its continents ticked before it is added, as in the app. */
export function AvalancheLayer() {
  const words = useViewer((state) => state.words);
  const offer = useViewer((state) => state.packages?.avalanche);
  const [adding, setAdding] = useState(false);
  const [isUnanswered, setUnanswered] = useState(false);
  const isUnasked = offer != null && offer.continents == null;
  const read = async () => {
    setUnanswered(false);
    await askAvalanche();
    setUnanswered(true);
  };
  useEffect(() => {
    if (isUnasked) void askAvalanche().then(() => setUnanswered(true));
  }, [isUnasked]);
  useEffect(() => {
    // An index not read before may be by now, so the page asks again each time it opens.
    if (useViewer.getState().packages?.avalanche?.continents?.items?.length === 0) void askAvalanche();
  }, []);
  if (!offer) return null;
  const { continents } = offer;
  const add = async () => {
    setAdding(true);
    await addAvalanche();
    setAdding(false);
  };
  return (
    <>
      <h2 className="title">{continents?.title ?? offer.name}</h2>
      {continents ? (
        <>
          {continents.items?.length ? (
            <div className="list" id="avalancheContinents">
              <Ticks section={continents} onTick={(item) => void askAvalanche(item.id)} />
            </div>
          ) : null}
          <div className="foot-note" id="avalancheSummary" role="status">
            {continents.footnote}
          </div>
        </>
      ) : isUnanswered ? (
        <button type="button" className="action" id="avalancheReadAgain" onClick={read}>
          {words.readAgain}
        </button>
      ) : (
        <Skeleton />
      )}
      <div className="foot-note">{offer.footnote}</div>
      <button type="button" className="action" id="addAvalanche" disabled={!continents || adding} onClick={add}>
        <Sym name="plus" />
        {words.add}
      </button>
    </>
  );
}
