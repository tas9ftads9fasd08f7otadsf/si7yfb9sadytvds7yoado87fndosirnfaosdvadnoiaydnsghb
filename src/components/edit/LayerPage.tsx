"use client";

import { useState } from "react";
import { LAYER_PARTS, type LayerPart } from "@/lib/layer-parts";
import type { OptionSection } from "@/lib/types";
import { setDrawn, useViewer } from "@/store/viewer";
import { MarkTile } from "../ui/MarkTile";
import { Sym } from "../ui/Sym";

/** 3725: the layer's tile, name, and its kind and map, above the tabs as Edit map's card is. */
export function LayerCard({
  symbol,
  tint,
  ink,
  name,
  facts,
}: {
  symbol?: string | null;
  tint?: string | null;
  ink?: string | null;
  name: string;
  facts: string;
}) {
  return (
    <div className="layer-card" data-layer-card>
      <MarkTile symbol={symbol} tint={tint} ink={ink} />
      <div className="words">
        <b>{name}</b>
        <small>{facts}</small>
      </div>
    </div>
  );
}

/** 3713: Edit layer's parts, one shown at a time. */
export function LayerTabs({
  parts,
  part,
  pick,
}: {
  parts: LayerPart[];
  part: LayerPart;
  pick: (part: LayerPart) => void;
}) {
  const words = useViewer((state) => state.words);
  return (
    <div className="layer-parts" role="tablist" aria-label={words.layerOptions}>
      {parts
        .filter((each) => LAYER_PARTS.includes(each))
        .map((each) => (
          <button
            key={each}
            type="button"
            role="tab"
            data-part={each}
            aria-selected={each === part}
            onClick={() => pick(each)}
          >
            {words[each]}
          </button>
        ))}
    </div>
  );
}

/** 3725: light or dark as one row that opens to its cards, shut until asked. */
export function AppearanceRow({ section, layer }: { section: OptionSection; layer: string }) {
  const [isOpen, setOpen] = useState(false);
  const options = section.options ?? [];
  const picked = options.find((option) => option.id === (section.value ?? ""));
  return (
    <div className="appearance" data-appearance={layer}>
      <button type="button" className="row add" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
        <Sym name="circle.lefthalf.filled" />
        <span className="words">
          {section.title}
          <small>{picked?.title}</small>
        </span>
        <Sym name={isOpen ? "chevron.down" : "chevron.forward"} />
      </button>
      {isOpen ? (
        <>
          <div className="appearance-cards" role="group" aria-label={section.title}>
            {options.map((option) => (
              <button
                key={option.id}
                type="button"
                data-appearance-card={option.id || "automatic"}
                aria-pressed={option.id === (section.value ?? "")}
                onClick={
                  option.id === (section.value ?? "") ? undefined : () => setDrawn({ layer, appearance: option.id })
                }
              >
                <span className="swatch" aria-hidden="true" />
                {option.title}
              </button>
            ))}
          </div>
          <div className="foot-note">{section.footnote}</div>
        </>
      ) : null}
    </div>
  );
}
