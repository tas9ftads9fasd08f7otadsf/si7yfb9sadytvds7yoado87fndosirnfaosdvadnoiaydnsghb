"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { edited, SIDE_KEYS } from "@/lib/coverage";
import type { Coverage, CoverageSide, OptionSection } from "@/lib/types";
import { loadCoveragePlaces, setDrawn, useViewer } from "@/store/viewer";
import { Sym } from "../ui/Sym";
import { CoverageEdit, Pickers } from "./CoverageCard";

function parsed(written?: string | null): Coverage {
  try {
    return written ? (JSON.parse(written) as Coverage) : {};
  } catch {
    return {};
  }
}

const isEmpty = (coverage: Coverage) =>
  !SIDE_KEYS.some((key) => coverage[key] != null) && !coverage.exclude;

/** 295 Where an API layer asks, as the phone's Coverage page picks it: the row says it, a tap opens the picks. */
export function LayerCoverage({
  section,
  scoped,
}: {
  section: OptionSection;
  scoped: (query: Record<string, string>) => Record<string, string>;
}) {
  const [isOpen, setOpen] = useState(false);
  const coverage = useMemo(() => parsed(section.value), [section.value]);
  const held = useRef(coverage);
  useEffect(() => {
    held.current = coverage;
  }, [coverage]);
  const queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (isOpen) void loadCoveragePlaces();
  }, [isOpen]);
  // a quick second pick builds on the first one's answer, as the map's card does
  const edit = (changeSide: (places: CoverageSide) => void) => {
    queue.current = queue.current.then(async () => {
      const side = useViewer.getState().coverageSide;
      const made = edited(held.current, side, changeSide);
      held.current = made;
      await setDrawn(scoped({ [section.key ?? "layerCoverage"]: isEmpty(made) ? "" : JSON.stringify(made) }));
    });
    queue.current = queue.current.catch(() => {});
  };
  return (
    <div className="layer-coverage" data-layer-coverage={scoped({}).layer}>
      <button
        type="button"
        className="row add"
        id="layerCoverageToggle"
        aria-expanded={isOpen}
        onClick={() => setOpen(!isOpen)}
      >
        <Sym name="globe.europe.africa" />
        <span className="words">{section.label}</span>
        <Sym name={isOpen ? "chevron.down" : "chevron.forward"} />
      </button>
      {isOpen ? (
        <CoverageEdit.Provider value={edit}>
          <Pickers coverage={coverage} />
        </CoverageEdit.Provider>
      ) : null}
    </div>
  );
}
