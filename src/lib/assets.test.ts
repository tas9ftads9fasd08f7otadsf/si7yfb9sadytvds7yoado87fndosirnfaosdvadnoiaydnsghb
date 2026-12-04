import { describe, expect, it } from "vitest";
import {
  ASSET_NAME,
  assetUses,
  assetsOf,
  filtered,
  freeName,
  isPictureLink,
  nameFromFile,
  pickedAsset,
  renamedAsset,
  withoutAsset,
  refusedFile,
} from "./assets";
import type { DetailsLayout, LayerAsset } from "./types";

const layout = {
  sections: [
    {
      name: "Section 1",
      title: "Stop",
      blocks: [
        {
          handle: "i1",
          kind: "image",
          name: "Picture",
          counts: true,
          value: "{photo}",
          settings: { picture: { byValue: { key: "type", map: { tram: "tram", bus: "bus" }, otherwise: "bus" } } },
        },
        { handle: "t1", kind: "text", name: "Text", counts: true },
      ],
    },
    {
      name: "Section 2",
      blocks: [
        { handle: "i2", kind: "image", name: "Picture", counts: true, settings: { picture: { asset: "tram" } } },
        { handle: "i3", kind: "image", name: "Picture", counts: true, value: "asset:logo" },
      ],
    },
  ],
} as unknown as DetailsLayout;

describe("assets", () => {
  // 260 a name the format allows, made from a file's
  it("makes a name of a file's", () => {
    expect(nameFromFile("Tram Stop (2).PNG")).toBe("tram-stop-2");
    expect(nameFromFile("ČŽ.png")).toBe("");
    expect(ASSET_NAME.test(nameFromFile("a".repeat(60) + ".jpg"))).toBe(true);
  });

  // 260 a copy takes the next free name
  it("finds a free name within forty letters", () => {
    expect(freeName("tram", ["bus"])).toBe("tram");
    expect(freeName("tram", ["tram", "tram-2"])).toBe("tram-3");
    expect(freeName("a".repeat(40), ["a".repeat(40)])).toBe("a".repeat(38) + "-2");
  });

  // 260 PNG, SVG and JPG up to 2 MB
  it("refuses a file of another type or over two megabytes", () => {
    expect(refusedFile({ type: "image/png", size: 10 })).toBeNull();
    expect(refusedFile({ type: "image/gif", size: 10 })).toBe("assetWrongType");
    expect(refusedFile({ type: "image/jpeg", size: 2 * 1024 * 1024 + 1 })).toBe("assetTooBig");
    expect(refusedFile({ type: "image/svg+xml", size: 2 * 1024 * 1024 })).toBeNull();
  });

  // 260 a link is https and may hold keys
  it("takes https links, with keys", () => {
    expect(isPictureLink("https://example.org/stops/{stop_id}.jpg")).toBe(true);
    expect(isPictureLink("http://example.org/a.png")).toBe(false);
    expect(isPictureLink("https://")).toBe(false);
  });

  // 260 every picture source names its assets
  it("names the assets a picture source reads", () => {
    expect(assetsOf({ asset: "a" })).toEqual(["a"]);
    expect(assetsOf({ byValue: { key: "k", map: { x: "a", y: "b" }, otherwise: "a" } }).sort()).toEqual(["a", "b"]);
    expect(assetsOf({ fromData: { otherwise: "c" } })).toEqual(["c"]);
    expect(assetsOf(null, "asset:d")).toEqual(["d"]);
    expect(assetsOf(null, "{photo}")).toEqual([]);
  });

  // 260 uses name each place once, even where a block reads a name twice
  it("lists where each asset is used", () => {
    const uses = assetUses(layout);
    expect(uses.get("bus")).toHaveLength(1);
    expect(uses.get("tram")?.map((use) => use.handle)).toEqual(["i1", "i2"]);
    expect(uses.get("logo")?.[0]).toMatchObject({ section: 1, block: 1, title: "Section 2 · Picture" });
    expect(uses.get("tram")?.[0]?.title).toBe("Stop · Picture");
  });

  // 260 Files, Links and Not used
  it("filters by kind and by use", () => {
    const assets: LayerAsset[] = [
      { name: "tram", file: "assets/tram.png" },
      { name: "logo", url: "https://example.org/l.png" },
      { name: "spare", file: "assets/spare.png" },
    ];
    const uses = assetUses(layout);
    expect(filtered(assets, "all", uses)).toHaveLength(3);
    expect(filtered(assets, "files", uses).map((a) => a.name)).toEqual(["tram", "spare"]);
    expect(filtered(assets, "links", uses).map((a) => a.name)).toEqual(["logo"]);
    expect(filtered(assets, "unused", uses).map((a) => a.name)).toEqual(["spare"]);
  });

  // 260 a value picks its asset, then Anything else
  it("picks the asset a point shows", () => {
    const byValue = { byValue: { key: "type", map: { Tram: "tram" }, otherwise: "bus" } };
    expect(pickedAsset({ asset: "x" }, {})).toBe("x");
    expect(pickedAsset(byValue, { type: " tram " })).toBe("tram");
    expect(pickedAsset(byValue, { type: "boat" })).toBe("bus");
    expect(pickedAsset({ byValue: { key: "type", map: {} } }, {})).toBeNull();
    expect(pickedAsset({ fromData: {} }, {})).toBeNull();
  });

  // 260 as maps-core deletes one: an empty frame, dropped entries, no stale name
  it("deletes an asset the way the core does", () => {
    expect(withoutAsset({ picture: { asset: "tram" } }, "tram").picture).toEqual({ asset: "" });
    expect(withoutAsset({ picture: { asset: "bus" } }, "tram").picture).toEqual({ asset: "bus" });
    const byValue = { byValue: { key: "t", map: { a: "tram", b: "bus" }, otherwise: "tram" } };
    expect(withoutAsset({ picture: byValue }, "tram").picture).toEqual({ byValue: { key: "t", map: { b: "bus" } } });
    expect(withoutAsset({ picture: { byValue: { ...byValue.byValue, otherwise: "bus" } } }, "tram").picture).toEqual({
      byValue: { key: "t", map: { b: "bus" }, otherwise: "bus" },
    });
    expect(withoutAsset({ picture: { fromData: { otherwise: "tram" } } }, "tram").picture).toEqual({ fromData: {} });
    expect(withoutAsset({ picture: { fromData: { otherwise: "bus" } } }, "tram").picture).toEqual({
      fromData: { otherwise: "bus" },
    });
    expect(withoutAsset({ value: "asset:tram" }, "tram").value).toBe("");
    expect(withoutAsset({ value: "asset:bus" }, "tram").value).toBe("asset:bus");
  });

  // 260 a rename rewrites every place, templates included
  it("renames an asset in every place that names it", () => {
    expect(renamedAsset({ picture: { asset: "tram" } }, "tram", "t2").picture).toEqual({ asset: "t2" });
    const byValue = { byValue: { key: "t", map: { a: "tram", b: "bus" }, otherwise: "tram" } };
    expect(renamedAsset({ picture: byValue }, "tram", "t2").picture).toEqual({
      byValue: { key: "t", map: { a: "t2", b: "bus" }, otherwise: "t2" },
    });
    expect(renamedAsset({ picture: { fromData: { otherwise: "tram" } } }, "tram", "t2").picture).toEqual({
      fromData: { otherwise: "t2" },
    });
    expect(renamedAsset({ value: "asset:tram" }, "tram", "t2").value).toBe("asset:t2");
    expect(renamedAsset({ value: "{photo}" }, "tram", "t2").value).toBe("{photo}");
  });
});
