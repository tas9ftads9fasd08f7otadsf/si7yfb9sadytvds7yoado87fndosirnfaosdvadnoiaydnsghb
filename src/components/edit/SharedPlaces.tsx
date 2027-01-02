"use client";

import { useState } from "react";
import type { SharedPlacesOffer } from "@/lib/types";
import { listed } from "@/lib/words";
import { addSharedPlaces, useViewer } from "@/store/viewer";
import { Switch } from "../ui/Switch";
import { Sym } from "../ui/Sym";
import { Swatch } from "./Styling";

/** WED-005C: a new layer of shared places, as the phone's Add layer makes one. */
export function SharedPlaces({ offer }: { offer: SharedPlacesOffer }) {
  const words = useViewer((state) => state.words);
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState(offer.symbol);
  const [kinds, setKinds] = useState(() => new Set(offer.kinds.slice(0, 1).map((kind) => kind.id)));
  const [adding, setAdding] = useState(false);
  const symbols = [...new Set([offer.symbol, ...listed(words.layerSymbols)])];
  const take = (id: string, isOn: boolean) =>
    setKinds((was) => {
      const next = new Set(was);
      if (isOn) next.add(id);
      else next.delete(id);
      return next;
    });
  const add = async () => {
    setAdding(true);
    const picked = offer.kinds.map((kind) => kind.id).filter((id) => kinds.has(id));
    await addSharedPlaces(name.trim(), symbol, picked);
    setAdding(false);
  };
  return (
    <>
      <h2 className="title">{words.sharedLayer}</h2>
      <div className="card">
        <div className="field">
          <label htmlFor="sharedName">{words.name}</label>
          <input
            type="text"
            id="sharedName"
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="field">
          <label>{words.icon}</label>
        </div>
        <div className="swatches" role="group" id="sharedSymbols" aria-label={words.icon}>
          {symbols.map((each) => (
            <Swatch
              key={each}
              label={each}
              isPicked={each === symbol}
              data={{ "data-symbol": each }}
              onPick={() => setSymbol(each)}
            >
              <Sym name={each} />
            </Swatch>
          ))}
        </div>
      </div>
      <h2 className="title">{words.entriesCanBe}</h2>
      <div className="list" id="sharedKinds">
        {offer.kinds.map((kind) => (
          <div className="row" key={kind.id} data-kind={kind.id}>
            <Sym name={kind.symbol} />
            <div className="words">{kind.title}</div>
            <Switch isOn={kinds.has(kind.id)} label={kind.title} onChange={(isOn) => take(kind.id, isOn)} />
          </div>
        ))}
      </div>
      <div className="foot-note">{words.sharedInviteOnPhone}</div>
      <button
        type="button"
        className="action"
        id="addSharedPlaces"
        disabled={!name.trim() || kinds.size === 0 || adding}
        onClick={() => void add()}
      >
        <Sym name="plus" />
        {words.add}
      </button>
    </>
  );
}
