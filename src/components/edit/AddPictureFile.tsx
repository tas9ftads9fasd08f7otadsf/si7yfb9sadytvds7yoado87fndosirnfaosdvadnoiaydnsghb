"use client";

import { useRef } from "react";
import { backend } from "@backend";
import { ACCEPTED, FILE_LIMIT, freeName, nameFromFile, refusedFile } from "@/lib/assets";
import type { AssetListing, DetailsLayout } from "@/lib/types";
import { changeAssets, notice } from "@/store/viewer";
import { Sym } from "../ui/Sym";

const TYPES: Record<string, string> = { png: "image/png", svg: "image/svg+xml", jpg: "image/jpeg", jpeg: "image/jpeg" };

/** A browser leaves an SVG's type empty on some systems, so the extension says what it is. */
export const typeOf = (file: File) => file.type || TYPES[file.name.split(".").pop()?.toLowerCase() ?? ""] || "";

/** 260 Add a picture from a file: PNG, SVG or JPG up to the phone's size, named from the file. */
export function AddPictureFile({
  layout,
  layerID,
  listing,
  label,
  onAdded,
}: {
  layout: DetailsLayout;
  layerID: string;
  listing?: AssetListing | null;
  label: string;
  onAdded: (name: string, listing: AssetListing) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const held = (listing?.assets ?? layout.assets ?? []).map((asset) => asset.name);
  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!file) return;
    const type = typeOf(file);
    const refused = refusedFile(
      { type, size: file.size },
      listing?.accepts ?? ACCEPTED,
      listing?.limits.file ?? FILE_LIMIT,
    );
    if (refused) return notice(layout.words[refused] ?? refused);
    const name = freeName(nameFromFile(file.name) || "picture", held);
    const typed = file.type === type ? file : new Blob([file], { type });
    const added = await changeAssets(layerID, (mapID, layer) =>
      backend.addAsset?.(mapID, layer, { name, file: typed }),
    );
    if (added) onAdded(name, added);
  };
  return (
    <>
      <button type="button" className="link add-picture" onClick={() => input.current?.click()}>
        <Sym name="photo" />
        {label}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        data-add-picture-file
        aria-label={label}
        accept={[...ACCEPTED, ".png", ".svg", ".jpg", ".jpeg"].join(",")}
        onChange={(event) => void pick(event.target.files?.[0])}
      />
    </>
  );
}
