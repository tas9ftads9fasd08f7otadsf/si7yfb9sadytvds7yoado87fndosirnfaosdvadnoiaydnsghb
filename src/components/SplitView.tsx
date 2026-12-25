"use client";

import { useEffect, useRef, useState } from "react";
import { borderAt } from "@/lib/split";
import { moveSplit, pickSplitMap, setSplitLayerShown, showSplit, useViewer } from "@/store/viewer";
import { foldsOnEscape } from "./ui/fold";
import { Sym } from "./ui/Sym";

/** AEzw Screens that cover the map leave the split to the map behind them. */
const COVERING = ["details", "assets", "data", "settings", "maps"];
/** A fresh empty list on each read would render the toggle without end. */
const NO_MAPS: never[] = [];

/** AEzw Beside the map's name: the split turned on, and the second map named. */
export function SplitToggle() {
  const words = useViewer((state) => state.words);
  const split = useViewer((state) => state.split);
  const maps = useViewer((state) => state.device?.maps ?? NO_MAPS);
  const onMap = useViewer((state) => !state.editing && !COVERING.includes(state.route.screen));
  if (!onMap || maps.length === 0) return null;
  return (
    <>
      <button
        type="button"
        id="splitToggle"
        className="tool round"
        aria-pressed={split.shown}
        aria-label={words.splitView}
        title={words.splitView}
        onClick={() => showSplit(!split.shown)}
      >
        <Sym name="rectangle.split.2x1" />
      </button>
      {split.shown ? (
        <select
          id="splitMapPicker"
          aria-label={words.splitRightMap}
          value={split.mapID ?? ""}
          onChange={(event) => void pickSplitMap(event.target.value)}
        >
          {maps.map((each) => (
            <option key={each.id} value={each.id}>
              {each.name}
            </option>
          ))}
        </select>
      ) : null}
    </>
  );
}

/** AEzw The border to drag, and the right map's own layers at its top left. */
export function SplitOverlay() {
  const words = useViewer((state) => state.words);
  const split = useViewer((state) => state.split);
  const onMap = useViewer((state) => !state.editing && !COVERING.includes(state.route.screen));
  const [isOpen, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [isOpen]);
  if (!split.shown || !onMap) return null;
  const left = `${(split.at * 100).toFixed(2)}%`;

  function drag(event: React.PointerEvent<HTMLDivElement>) {
    const map = document.getElementById("map")?.getBoundingClientRect();
    if (!map) return;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const moved = (more: PointerEvent) => moveSplit(borderAt(more.clientX, map.left, map.width));
    const done = () => {
      handle.removeEventListener("pointermove", moved);
      handle.removeEventListener("pointerup", done);
    };
    handle.addEventListener("pointermove", moved);
    handle.addEventListener("pointerup", done);
  }

  return (
    <div id="splitOverlay">
      <div
        id="splitBorder"
        role="separator"
        aria-orientation="vertical"
        aria-label={words.splitBorder}
        aria-valuenow={Math.round(split.at * 100)}
        tabIndex={0}
        style={{ left }}
        onPointerDown={drag}
        onKeyDown={(event) => {
          const step = event.key === "ArrowLeft" ? -0.05 : event.key === "ArrowRight" ? 0.05 : 0;
          if (step) moveSplit(borderAt((split.at + step) * 100, 0, 100));
        }}
      />
      <div
        id="splitLayers"
        ref={box}
        style={{ left: `calc(${left} + 12px)` }}
        onKeyDown={foldsOnEscape(isOpen, () => setOpen(false))}
      >
        <button
          type="button"
          className="glass"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={() => setOpen(!isOpen)}
        >
          <Sym name="square.3.layers.3d" />
          {words.layers}
        </button>
        {isOpen ? (
          <div role="dialog" aria-label={words.layers} className="glass">
            <ul>
              {(split.portable?.stack ?? []).map((layer) => (
                <li key={layer.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!split.hidden.has(layer.id)}
                      onChange={(event) => setSplitLayerShown(layer.id, event.target.checked)}
                    />
                    {layer.name}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
