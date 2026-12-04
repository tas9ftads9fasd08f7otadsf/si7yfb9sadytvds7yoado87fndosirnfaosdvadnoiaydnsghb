import type { DetailPicture, DetailsLayout, LayerAsset } from "./types";

/** 260 A name the format allows, as `layerAsset` spells it. */
export const ASSET_NAME = /^[a-z0-9-]{1,40}$/;

/** What the phone's own pictures list says it takes, until it says otherwise. */
export const ACCEPTED = ["image/png", "image/svg+xml", "image/jpeg"];
export const FILE_LIMIT = 2 * 1024 * 1024;

export const assetRef = (name: string) => `asset:${name}`;

/** 260 A file's name made into one the format allows, empty where nothing is left. */
export function nameFromFile(fileName: string): string {
  const stem = fileName.replace(/\.[^.]+$/, "");
  return stem
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

/** The first of `name`, `name-2`, `name-3` the layer does not hold, kept to forty letters. */
export function freeName(name: string, held: string[]): string {
  const taken = new Set(held);
  if (!taken.has(name)) return name;
  for (let n = 2; ; n++) {
    const tail = `-${n}`;
    const candidate = name.slice(0, 40 - tail.length) + tail;
    if (!taken.has(candidate)) return candidate;
  }
}

/** Why a picked file cannot be a layer's picture, as a key of the layout's words; null if it can. */
export function refusedFile(file: { type: string; size: number }, accepts = ACCEPTED, limit = FILE_LIMIT) {
  if (!accepts.includes(file.type)) return "assetWrongType";
  if (file.size > limit) return "assetTooBig";
  return null;
}

/** A link a picture may be read from: `https`, with `{keys}` allowed in it. */
export const isPictureLink = (address: string) => /^https:\/\/[^\s/]+\S*$/i.test(address.trim());

/** The names a picture source reads. */
export function assetsOf(picture: DetailPicture | null | undefined, value?: string): string[] {
  const names = new Set<string>();
  if (picture?.asset) names.add(picture.asset);
  if (picture?.byValue) {
    for (const name of Object.values(picture.byValue.map)) names.add(name);
    if (picture.byValue.otherwise) names.add(picture.byValue.otherwise);
  }
  if (picture?.fromData?.otherwise) names.add(picture.fromData.otherwise);
  const written = /^asset:([a-z0-9-]{1,40})$/.exec((value ?? "").trim());
  if (written) names.add(written[1] as string);
  return [...names];
}

/** One place a picture is read: the block's section and place and the words to name it by. */
export interface AssetUse {
  section: number;
  block: number;
  handle: string;
  title: string;
}

/** 260 Every place of the layout that reads each name, which the core's `uses(in:)` will answer. */
export function assetUses(layout: DetailsLayout): Map<string, AssetUse[]> {
  const uses = new Map<string, AssetUse[]>();
  layout.sections.forEach((section, s) =>
    section.blocks.forEach((block, b) => {
      if (block.kind !== "image") return;
      for (const name of assetsOf(block.settings?.picture, block.value)) {
        const places = uses.get(name) ?? [];
        places.push({
          section: s,
          block: b,
          handle: block.handle,
          title: `${section.title || section.name} · ${block.name}`,
        });
        uses.set(name, places);
      }
    }),
  );
  return uses;
}

export type AssetFilter = "all" | "files" | "links" | "unused";
export const ASSET_FILTERS: AssetFilter[] = ["all", "files", "links", "unused"];

/** The pictures a filter keeps. */
export function filtered(assets: LayerAsset[], filter: AssetFilter, uses: Map<string, AssetUse[]>): LayerAsset[] {
  switch (filter) {
    case "files":
      return assets.filter((asset) => asset.file !== undefined);
    case "links":
      return assets.filter((asset) => asset.url !== undefined);
    case "unused":
      return assets.filter((asset) => !uses.has(asset.name));
    default:
      return assets;
  }
}

/** 260 The asset a point's picture block shows, or null where it shows a link's own picture. */
export function pickedAsset(picture: DetailPicture | null | undefined, values: Record<string, string>): string | null {
  if (picture?.asset) return picture.asset;
  if (picture?.byValue) {
    const held = (values[picture.byValue.key] ?? "").trim().toLowerCase();
    const found = Object.entries(picture.byValue.map).find(([value]) => value.trim().toLowerCase() === held);
    return found?.[1] ?? picture.byValue.otherwise ?? null;
  }
  return null;
}

/** A picture source and the link a block holds, which a delete or rename rewrites together. */
export interface PictureHeld {
  picture?: DetailPicture | null;
  value?: string;
}

const written = (value: string | undefined) => /^asset:([a-z0-9-]{1,40})$/.exec((value ?? "").trim())?.[1];

/** 260 What deleting an asset leaves: an empty frame, dropped map entries and no stale name. */
export function withoutAsset({ picture, value }: PictureHeld, name: string): PictureHeld {
  const next: PictureHeld = { picture, value: written(value) === name ? "" : value };
  if (!picture) return next;
  if (picture.asset === name) next.picture = { ...picture, asset: "" };
  if (picture.byValue) {
    const map = Object.fromEntries(Object.entries(picture.byValue.map).filter(([, each]) => each !== name));
    const { otherwise, ...rest } = picture.byValue;
    next.picture = { byValue: { ...rest, map, ...(otherwise && otherwise !== name ? { otherwise } : {}) } };
  }
  if (picture.fromData) {
    next.picture = { fromData: picture.fromData.otherwise === name ? {} : picture.fromData };
  }
  return next;
}

/** 260 What renaming an asset rewrites: every place that names it, `asset:<name>` templates too. */
export function renamedAsset({ picture, value }: PictureHeld, name: string, to: string): PictureHeld {
  const swap = (each: string | undefined) => (each === name ? to : each);
  const next: PictureHeld = { picture, value: written(value) === name ? assetRef(to) : value };
  if (!picture) return next;
  if (picture.asset !== undefined) next.picture = { ...picture, asset: swap(picture.asset) };
  if (picture.byValue) {
    const { otherwise, ...rest } = picture.byValue;
    next.picture = {
      byValue: {
        ...rest,
        map: Object.fromEntries(Object.entries(picture.byValue.map).map(([key, each]) => [key, swap(each) as string])),
        ...(otherwise ? { otherwise: swap(otherwise) as string } : {}),
      },
    };
  }
  if (picture.fromData) {
    const { otherwise } = picture.fromData;
    next.picture = { fromData: otherwise ? { otherwise: swap(otherwise) as string } : picture.fromData };
  }
  return next;
}
