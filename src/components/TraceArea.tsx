"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import type { Spot } from "@/lib/trace";
import { endTrace, finishTrace, useTrace } from "@/store/trace";
import { useViewer } from "@/store/viewer";

/** 374 Over the map while the area to download is drawn, so that a drag draws instead of moving the map. */
export function TraceArea() {
  const isOn = useTrace((state) => state.isOn);
  return isOn ? <TraceSurface /> : null;
}

function TraceSurface() {
  const words = useViewer((state) => state.words);
  const mapID = useViewer((state) => state.mapID);
  const editing = useViewer((state) => state.editing);
  const wasTooSmall = useTrace((state) => state.wasTooSmall);
  const [path, setPath] = useState<Spot[]>([]);
  // Moves come faster than the page draws, so the path is kept beside what is shown of it.
  const drawn = useRef<Spot[]>([]);
  const pointer = useRef<number | null>(null);

  useEffect(() => endTrace, [mapID, editing]);

  useEffect(() => {
    // Before the shell's own Escape, which would close Edit map.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      endTrace();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  const keep = (spots: Spot[]) => {
    drawn.current = spots;
    setPath(spots);
  };
  const add = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    const next = { x: event.clientX - box.left, y: event.clientY - box.top };
    const last = drawn.current.at(-1);
    if (!last || Math.hypot(next.x - last.x, next.y - last.y) >= 4) keep([...drawn.current, next]);
  };
  const lift = () => {
    pointer.current = null;
    const spots = drawn.current;
    keep([]);
    return spots;
  };

  return (
    <div
      id="traceArea"
      onPointerDown={(event) => {
        // A second finger would join two paths into one.
        if (pointer.current != null || event.button !== 0) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        pointer.current = event.pointerId;
        keep([]);
        add(event);
      }}
      onPointerMove={(event) => {
        if (event.pointerId === pointer.current) add(event);
      }}
      onPointerUp={(event) => {
        if (event.pointerId !== pointer.current) return;
        add(event);
        void finishTrace(lift());
      }}
      onPointerCancel={(event) => {
        if (event.pointerId === pointer.current) lift();
      }}
    >
      <svg aria-hidden="true">
        <polygon points={path.map(({ x, y }) => `${x},${y}`).join(" ")} />
      </svg>
      <div className="glass" role="status">
        {wasTooSmall && !path.length ? words.traceTooSmall : words.traceHint}
        <button
          type="button"
          className="text-button"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={endTrace}
        >
          {words.cancel}
        </button>
      </div>
    </div>
  );
}
