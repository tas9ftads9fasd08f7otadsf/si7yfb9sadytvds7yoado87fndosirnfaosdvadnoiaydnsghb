"use client";

import { useEffect, useState } from "react";
import { hasParts, inPart, LAYER_PARTS, type LayerPart } from "@/lib/layer-parts";
import type { ServerLayerKey } from "@/lib/route";
import { closeServerLook, loadServerLook, useViewer } from "@/store/viewer";
import { LayerCard, LayerTabs } from "./LayerPage";
import { OptionsPanel } from "./OptionsPanel";

/** 294 The look carries no Details layout nor Test here: both belong to a map's layer on the page. */
const NOT_HERE = ["details", "probe"];

/** 294 Edit layer's options for an API server's layer, as the app opens it, kept on the server. */
export function ServerLookEditor({ server, keyed }: { server: string; keyed: ServerLayerKey }) {
  const held = useViewer((state) => state.serverLook);
  const [picked, pick] = useState<LayerPart | null>(null);
  const { layer, service } = keyed;
  useEffect(() => {
    void loadServerLook(server, { layer, service });
    return closeServerLook;
  }, [server, layer, service]);
  if (!held || held.server !== server || held.layer !== layer) return null;
  const { look } = held;
  const sections = look.sections.filter((one) => !NOT_HERE.includes(one.kind));
  const parted = hasParts(sections);
  // the app's General holds a map's name, order and removal, none of which a look has
  const parts = LAYER_PARTS.filter((each) => inPart(sections, each).length > 0);
  const part = picked && parts.includes(picked) ? picked : (parts[0] ?? "styling");
  return (
    <div className="server-look-editor" id="serverLookEditor" data-look={look.layer}>
      <LayerCard symbol={look.symbol} tint={look.tintHex} name={look.name} facts={look.kind} />
      {parted && parts.length > 1 ? <LayerTabs parts={parts} part={part} pick={pick} /> : null}
      <OptionsPanel id={look.layer} sections={sections} kind={look.kind} part={parted ? part : undefined} />
    </div>
  );
}
