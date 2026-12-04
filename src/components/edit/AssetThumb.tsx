"use client";

import { backend } from "@backend";
import type { LayerAsset } from "@/lib/types";
import { useViewer } from "@/store/viewer";
import { Sym } from "../ui/Sym";

/** 260 A picture of the layer as a tile; a link that holds `{keys}` has no one picture to show. */
export function AssetThumb({ asset, layerID }: { asset: LayerAsset; layerID: string }) {
  const mapID = useViewer((state) => state.mapID);
  const keyed = asset.url !== undefined && /\{[^}]*\}/.test(asset.url);
  const src =
    asset.file !== undefined && mapID ? backend.assetURL?.(mapID, layerID, asset.name) : keyed ? undefined : asset.url;
  return (
    <span className="asset-thumb" data-kind={asset.file !== undefined ? "file" : "link"}>
      {src ? (
        <span
          className="picture"
          data-src={src}
          style={{ backgroundImage: `url("${src.replace(/["\\\n]/g, encodeURIComponent)}")` }}
        />
      ) : (
        <Sym name="link" />
      )}
    </span>
  );
}
