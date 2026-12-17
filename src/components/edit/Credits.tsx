"use client";

import { useEffect, useState } from "react";
import type { MapCredit } from "@/lib/types";
import { loadCredits, useCredits } from "@/store/credits";
import { useViewer } from "@/store/viewer";
import { Sym } from "../ui/Sym";

/** The holders in one line, each once, as the phone's row under Credits says them. */
export function creditsSummary(credits: MapCredit[], none: string): string {
  const holders = credits.map((credit) => credit.heading.replace(/^© /, ""));
  return holders.length ? [...new Set(holders)].join(", ") : none;
}

function Credit({ credit }: { credit: MapCredit }) {
  return (
    <div className="credit">
      <strong>{credit.heading}</strong>
      {credit.work ? <small>{credit.work}</small> : null}
      {credit.changes ? <small>{credit.changes}</small> : null}
      {credit.license ? (
        <small>
          <Sym name="doc.text" />
          {credit.licenseURL ? (
            <a href={credit.licenseURL} target="_blank" rel="noopener noreferrer">
              {credit.license}
            </a>
          ) : (
            credit.license
          )}
        </small>
      ) : null}
      {credit.sourceURL ? (
        <small>
          <Sym name="link" />
          <a href={credit.sourceURL} target="_blank" rel="noopener noreferrer">
            {new URL(credit.sourceURL).host}
          </a>
        </small>
      ) : null}
    </div>
  );
}

/** 325 Edit map's Credits: whose data the map draws, on what terms and what was changed; read only. */
export function Credits() {
  const mapID = useViewer((state) => state.mapID);
  const words = useViewer((state) => state.words);
  const credits = useCredits((state) => (state.mapID === mapID ? state.credits : null));
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === mapID;
  useEffect(() => {
    if (mapID) void loadCredits(mapID);
  }, [mapID]);
  if (!credits) return null;
  return (
    <>
      <h2 className="title">{words.creditsTitle}</h2>
      <div className="list" id="credits">
        <button
          type="button"
          className="row"
          id="creditsButton"
          aria-expanded={open}
          title={words.creditsHint}
          onClick={() => setOpenFor(open ? null : mapID)}
        >
          <span className="tile">
            <Sym name="c.circle" />
          </span>
          <span className="words">
            {words.creditsSheet}
            <small>{creditsSummary(credits.contributors, words.nothingToCredit)}</small>
          </span>
        </button>
      </div>
      {open ? (
        <div className="card" id="creditsList">
          {credits.contributors.length === 0 ? (
            <div className="field" id="creditsEmpty">
              <strong>{words.nothingToCredit}</strong>
              <small>{words.nothingToCreditNote}</small>
            </div>
          ) : (
            credits.contributors.map((credit) => (
              <div
                className="field"
                key={`${credit.heading}|${credit.work ?? ""}|${credit.license ?? ""}|${credit.changes ?? ""}`}
              >
                <Credit credit={credit} />
              </div>
            ))
          )}
        </div>
      ) : null}
      {open && credits.layers.length > 0 ? (
        <>
          <h2 className="title">{words.layers}</h2>
          {credits.layers.map((layer) => (
            <div className="card" key={layer.layer} data-layer={layer.layer}>
              <div className="field">
                <strong>{layer.name}</strong>
              </div>
              {layer.credits.map((credit, index) => (
                <div className="field" key={index}>
                  <Credit credit={credit} />
                </div>
              ))}
            </div>
          ))}
        </>
      ) : null}
    </>
  );
}
