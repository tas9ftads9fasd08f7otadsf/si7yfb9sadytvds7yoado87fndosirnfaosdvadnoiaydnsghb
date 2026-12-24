import { describe, expect, it } from "vitest";
import { dropPlace, gapAt, placeOf } from "./block-drag";
import type { LayoutBlock } from "./types";

const block = (handle: string): LayoutBlock => ({ handle, kind: "text", name: handle, counts: true });
const layout = (...sections: string[][]) =>
  sections.map((handles, index) => ({ name: `Section ${index + 1}`, blocks: handles.map(block) }));

/** What the phone's `LayerDetailsChange.move` does: the block comes out, then goes in at the place. */
const phoneMoves = (sections: string[][], from: { section: number; block: number }, to: typeof from) => {
  const after = sections.map((each) => [...each]);
  const [moved] = after[from.section]!.splice(from.block, 1);
  after[to.section]!.splice(Math.min(to.block, after[to.section]!.length), 0, moved!);
  return after;
};

describe("block-drag", () => {
  // 341: the phone counts a place without the block, so a gap below it is one less.
  it("lands a block in the very gap it is dropped in, from every place to every gap", () => {
    const before = [["a", "b", "c", "d"], [], ["e"]];
    before.forEach((blocks, section) =>
      blocks.forEach((handle, place) =>
        before.forEach((target, to) => {
          for (let gap = 0; gap <= target.length; gap += 1) {
            const wanted = before.map((each) => each.map((one) => (one === handle ? "" : one)));
            wanted[to]!.splice(gap, 0, handle);
            const expected = wanted.map((each) => each.filter(Boolean));
            const landed = dropPlace({ section, block: place }, to, gap);
            const got = landed ? phoneMoves(before, { section, block: place }, landed) : before;
            expect(got, `${handle} to ${to}.${gap}`).toEqual(expected);
          }
        }),
      ),
    );
  });

  // 341
  it("goes nowhere from the gap above or below itself", () => {
    expect(dropPlace({ section: 0, block: 1 }, 0, 1)).toBeNull();
    expect(dropPlace({ section: 0, block: 1 }, 0, 2)).toBeNull();
    expect(dropPlace({ section: 0, block: 0 }, 0, 2)).toEqual({ section: 0, block: 1 });
    expect(dropPlace({ section: 0, block: 1 }, 1, 1)).toEqual({ section: 1, block: 1 });
  });

  // 341
  it("counts the rows whose middle is above the pointer", () => {
    const rows = [
      { top: 0, height: 40 },
      { top: 50, height: 40 },
    ];
    expect([-5, 19, 21, 69, 71, 900].map((y) => gapAt(y, rows))).toEqual([0, 0, 1, 1, 2, 2]);
    expect(gapAt(10, [])).toBe(0);
  });

  // 341
  it("finds a block by its handle once it moved, and none once it is gone", () => {
    const sections = layout(["a", "b"], ["c"]);
    expect(placeOf(sections, { section: 0, block: 1 }, "b")).toEqual({ section: 0, block: 1 });
    expect(placeOf(sections, { section: 0, block: 0 }, "c")).toEqual({ section: 1, block: 0 });
    expect(placeOf(sections, { section: 4, block: 9 }, "a")).toEqual({ section: 0, block: 0 });
    expect(placeOf(sections, { section: 0, block: 0 }, "z")).toBeNull();
    // equal blocks of a default layout share a handle, so the place decides
    expect(placeOf(layout(["a", "a"]), { section: 0, block: 1 }, "a")).toEqual({ section: 0, block: 1 });
  });
});
