"use client";

import { useEffect, useState } from "react";
import { backend } from "@backend";
import type { DetailsLayout, DetailsSheet, LayoutSample } from "@/lib/types";
import { useViewer } from "@/store/viewer";
import { FeatureCard } from "../FeatureCard";

/** 309 Every field the point carries, to pick keys from, as the app's All fields lists them. */
export function sampleFields(properties: Record<string, string>): [string, string][] {
  return Object.entries(properties)
    .filter(([key]) => !key.startsWith("riki_") && !key.startsWith("_"))
    .sort(([one], [two]) => one.localeCompare(two, undefined, { numeric: true, sensitivity: "base" }));
}

/** 79: the sheet filled from one of the layer's points by the phone, so no rule is copied here. */
export function DetailsPreview({ layout, layer }: { layout: DetailsLayout; layer: string }) {
  const words = useViewer((state) => state.words);
  const mapID = useViewer((state) => state.mapID);
  // 309 a server layer's look has no map: the phone fills its layout from the look it keeps
  const look = useViewer((state) => state.serverLook);
  const samples = layout.samples;
  const [at, setAt] = useState(0);
  const [listing, setListing] = useState(false);
  const [answered, setAnswered] = useState<{ point: LayoutSample; sheet: DetailsSheet | null; at: number } | null>(
    null,
  );
  const point = samples?.[Math.min(at, samples.length - 1)];
  // Each change is saved on the phone at once, so a new layout is a new fill.
  const laidOut = JSON.stringify([layout.sections, layout.header]);

  useEffect(() => {
    if ((!mapID && !look) || !point) return;
    let current = true;
    const asked = look
      ? backend.serverLookDetails(look.server, look.layer, look.service, point.properties)
      : backend.details(mapID!, layer, point.properties, true);
    asked.then(
      (sheet) => current && setAnswered({ point, sheet, at: Date.now() }),
      () => current && setAnswered({ point, sheet: null, at: Date.now() }),
    );
    return () => {
      current = false;
    };
  }, [mapID, look, layer, point, laidOut]);

  if (!samples) return null;
  const fields = point ? sampleFields(point.properties) : [];
  return (
    <div className="details-preview" role="group" aria-label={words.sheetPreview}>
      <div className="row">
        <span className="words">
          <small>{point?.caption ?? layout.sampleNote}</small>
        </span>
        {samples.length > 1 ? (
          <button type="button" className="link" onClick={() => setAt((at + 1) % samples.length)}>
            {words.another}
          </button>
        ) : null}
      </div>
      {point ? (
        <FeatureCard
          properties={point.properties}
          layer=""
          details={answered?.point === point ? answered.sheet : null}
          asked={answered?.at}
        />
      ) : null}
      {fields.length ? (
        <div className="sample-fields">
          <button type="button" className="link" aria-expanded={listing} onClick={() => setListing(!listing)}>
            {layout.words.allFields ?? ""} ({fields.length})
          </button>
          {listing ? (
            <>
              <dl>
                {fields.map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <small>{layout.words.fieldsNote}</small>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
