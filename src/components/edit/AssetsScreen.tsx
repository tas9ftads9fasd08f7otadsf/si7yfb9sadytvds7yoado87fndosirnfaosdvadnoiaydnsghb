"use client";

import { useEffect } from "react";
import { go, loadLayerOptions, useViewer } from "@/store/viewer";
import { Sym } from "../ui/Sym";
import { AssetsPanel } from "./AssetsPanel";
import "./rules-assets.css";

/** 260 A layer's pictures at their own address, with Done back to Edit map. */
export function AssetsScreen() {
  const route = useViewer((state) => state.route);
  const words = useViewer((state) => state.words);
  const mapID = useViewer((state) => state.mapID);
  const loaded = useViewer((state) => state.layerOptions != null);
  const layerID = route.screen === "assets" ? route.layer.toUpperCase() : "";
  const found = useViewer((state) => state.layerOptions?.layers.find((each) => each.id.toUpperCase() === layerID));
  const layer = useViewer((state) => state.portable?.stack?.find((each) => each.id.toUpperCase() === layerID));
  useEffect(() => {
    if (layerID && !loaded && mapID) void loadLayerOptions();
  }, [layerID, loaded, mapID]);
  if (route.screen !== "assets") return null;
  const layout = found?.sections.find((each) => each.kind === "details")?.layout;
  const back = () => go({ screen: "edit", map: route.map, tab: "layers", layer: route.layer, part: "details" });
  return (
    <main id="assets" aria-labelledby="assetsTitle">
      <div className="pane-head">
        <button type="button" className="tool round" id="assetsBack" aria-label={words.edit} onClick={back}>
          <Sym name="chevron.backward" />
        </button>
        <h1>
          <span id="assetsTitle">{layout?.words.assets ?? words.details}</span>
          <small>{layer?.name ?? ""}</small>
        </h1>
        <button type="button" className="head-done" id="assetsDone" onClick={back}>
          {words.done}
        </button>
      </div>
      {layout?.assets ? (
        <AssetsPanel layout={layout} layerID={found?.id ?? route.layer} />
      ) : (
        <div className="empty">{layout ? layout.words.assetsNone : words.loading}</div>
      )}
    </main>
  );
}
