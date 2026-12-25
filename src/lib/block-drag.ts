import type { DetailsLayout } from "./types";

export type BlockPlace = { section: number; block: number };
type Sections = DetailsLayout["sections"];

/** 341 The gap a drop falls in: how many of a section's rows have their middle above it. */
export const gapAt = (y: number, rows: { top: number; height: number }[]) =>
  rows.filter((row) => row.top + row.height / 2 < y).length;

/** 341 Where a block dropped in a gap goes, or null when it stays where it was. */
export function dropPlace(from: BlockPlace, section: number, gap: number): BlockPlace | null {
  if (section !== from.section) return { section, block: gap };
  if (gap === from.block || gap === from.block + 1) return null;
  // the phone takes the block out before it counts the place
  return { section, block: gap > from.block ? gap - 1 : gap };
}

/** 341 Where a block is now: its own place while it holds it, else wherever its handle went. */
export function placeOf(sections: Sections, place: BlockPlace, handle: string): BlockPlace | null {
  if (sections[place.section]?.blocks[place.block]?.handle === handle) return place;
  for (const [section, { blocks }] of sections.entries()) {
    const block = blocks.findIndex((each) => each.handle === handle);
    if (block >= 0) return { section, block };
  }
  return null;
}
