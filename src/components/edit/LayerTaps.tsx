"use client";

import type { DetailsLayout } from "@/lib/types";
import { setLayout, useViewer } from "@/store/viewer";
import { Switch } from "../ui/Switch";

/** 327 The Details part's taps: one switch for the layer, its shapes shown only while it is on, as the app's. */
export function LayerTaps({ layer, layout }: { layer: string; layout: DetailsLayout }) {
  const words = useViewer((state) => state.words);
  const taps = layout.taps ?? [];
  if (!taps.length) return null;
  const answers = taps.some((tap) => tap.isOn);
  const set = (kind: string, on: boolean) => setLayout({ layer, details: "taps", kind, on: on ? "1" : "0" });
  // Every shape on or off at once, one after another so the phone keeps each change whole.
  const switchAll = async (on: boolean) => {
    for (const tap of taps) if (tap.isOn !== on) await set(tap.kind, on);
  };
  return (
    <>
      <h2 className="title">{words.whenTapped}</h2>
      <div className="card layer-taps" data-layer-taps={layer}>
        <div className="row">
          <span className="words">{words.answersTaps}</span>
          <Switch isOn={answers} label={words.answersTaps} onChange={(on) => void switchAll(on)} />
        </div>
        {answers
          ? taps.map((tap) => (
              <div className="row" key={tap.kind} data-tap={tap.kind}>
                <span className="words">{tap.name}</span>
                <Switch isOn={tap.isOn} label={tap.name} onChange={(on) => void set(tap.kind, on)} />
              </div>
            ))
          : null}
        <small className="foot-note">{layout.words.tapsNote}</small>
      </div>
    </>
  );
}
