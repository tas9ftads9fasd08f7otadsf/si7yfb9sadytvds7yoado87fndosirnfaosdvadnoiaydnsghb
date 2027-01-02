"use client";

import { useEffect, useState } from "react";
import { forgetArrival, useArrival } from "@/store/arrivals";
import { loadPackages, offers, toggleAddingPackages, useViewer } from "@/store/viewer";
import { MarkTile } from "../ui/MarkTile";
import { Modal } from "../ui/Modal";
import { Sym } from "../ui/Sym";
import { type AddSource, AddLayer, addSources } from "./AddLayer";

const SOURCE_LOOK: Record<
  Exclude<AddSource, "avalanche" | "saved">,
  { symbol: string; title: string; note: string }
> = {
  builtin: { symbol: "map", title: "rikiMaps", note: "builtInNote" },
  tile: { symbol: "link", title: "tileURL", note: "tileNote" },
  wms: { symbol: "square.stack.3d.up", title: "wms", note: "wmsNote" },
  wmts: { symbol: "square.grid.3x3", title: "wmts", note: "wmtsNote" },
  file: { symbol: "doc", title: "files", note: "fileNote" },
  api: { symbol: "antenna.radiowaves.left.and.right", title: "apiLayers", note: "apiNote" },
  stations: { symbol: "cloud.sun", title: "weatherStations", note: "weatherStationsNote" },
  geojson: {
    symbol: "point.topleft.down.to.point.bottomright.curvepath",
    title: "geojson",
    note: "geojsonAddressNote",
  },
  archive: { symbol: "archivebox", title: "archiveFiles", note: "archiveAddressNote" },
  server: { symbol: "server.rack", title: "servers", note: "serverNote" },
  copy: { symbol: "square.and.arrow.down", title: "anotherMap", note: "anotherMapNote" },
  shared: { symbol: "person.2", title: "sharedLayer", note: "sharedLayerNote" },
};

/** 97 The design's W11: every source on the left, the picked one's part beside it. */
export function AddLayerModal() {
  const words = useViewer((state) => state.words);
  const isOpen = useViewer((state) => state.addingPackages);
  const name = useViewer((state) => state.portable?.name ?? "");
  const style = useViewer((state) => state.portable?.styles?.find((each) => each.id === state.styleID)?.name);
  const packages = useViewer((state) => state.packages);
  const avalanche = packages?.avalanche;
  const saved = packages?.savedLayer;
  const sources = addSources(avalanche != null, saved != null, packages?.sharedPlaces != null);
  const [source, setSource] = useState<AddSource>(sources[0] ?? "tile");
  const arrivals = useArrival((state) => state.count);
  const arrived = useArrival((state) => state.source);
  const [seen, setSeen] = useState(arrivals);
  if (arrivals !== seen) {
    setSeen(arrivals);
    if (arrived) setSource(arrived);
  }
  useEffect(() => {
    if (!isOpen) forgetArrival();
  }, [isOpen]);
  useEffect(() => {
    if (isOpen && !packages && offers("addPackages")) void loadPackages();
  }, [isOpen, packages]);
  if (!isOpen) return null;
  const shown = sources.includes(source) ? source : (sources[0] ?? "tile");
  return (
    <Modal labelledBy="addLayerTitle" onClose={toggleAddingPackages}>
      <div id="addLayerDialog" className="modal wide">
        <nav className="sources" aria-labelledby="addLayerTitle">
          <h1 id="addLayerTitle">{words.addLayer}</h1>
          {sources.map((each) => {
            // 368 the phone names its own layers; every other source is the page's
            const named = each === "avalanche" ? avalanche : each === "saved" ? saved : null;
            const look = each === "avalanche" || each === "saved" ? null : SOURCE_LOOK[each];
            return (
              <button
                type="button"
                key={each}
                id={`addFrom-${each}`}
                aria-pressed={each === shown}
                onClick={() => setSource(each)}
              >
                <MarkTile symbol={look?.symbol ?? named?.symbol} small />
                <span className="words">
                  {look ? words[look.title] : named?.name}
                  <small>{look ? words[look.note] : named?.detail}</small>
                </span>
              </button>
            );
          })}
        </nav>
        <div className="source-body">
          <div className="modal-head">
            <span className="into">
              {words.into} <b>{name}</b>
              {style ? ` · ${style}` : ""}
            </span>
            <button type="button" className="tool round" aria-label={words.close} onClick={toggleAddingPackages}>
              <Sym name="xmark" />
            </button>
          </div>
          <div className="source-part" id="addLayerPart">
            <AddLayer key={arrivals} source={shown} />
          </div>
        </div>
      </div>
    </Modal>
  );
}
