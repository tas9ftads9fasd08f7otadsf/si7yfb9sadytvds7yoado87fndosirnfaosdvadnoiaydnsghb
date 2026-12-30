import { describe, expect, it, vi } from "vitest";
import { base64Of, cutOf, ICON_BYTES, sizedPicture, VIEW_BYTES, type Painter } from "./pictures";

const painter = (width: number, height: number, png = 10): Painter<string> => ({
  open: vi.fn(async () => ({ width, height, source: "picture" })),
  paint: vi.fn(async (_source, _cut, type) => new Blob([new Uint8Array(type === "image/png" ? png : 5)], { type })),
});

describe("the site's pictures", () => {
  // 202 the phone squares an icon to 132 pixels and fills a preview to 720 by 540, taking the middle
  it("cuts the middle of the picture in the target's shape", () => {
    expect(cutOf({ width: 400, height: 200 }, { width: 132, height: 132 }, true)).toEqual({
      sx: 100,
      sy: 0,
      sw: 200,
      sh: 200,
      width: 132,
      height: 132,
    });
    expect(cutOf({ width: 1440, height: 1440 }, { width: 720, height: 540 }, false)).toEqual({
      sx: 0,
      sy: 180,
      sw: 1440,
      sh: 1080,
      width: 720,
      height: 540,
    });
  });

  // 202 MapIconSnapshot.fitted never enlarges a preview past what was drawn
  it("draws a small preview at its own size, in the preview's shape, and enlarges an icon", () => {
    expect(cutOf({ width: 400, height: 300 }, { width: 720, height: 540 }, false)).toMatchObject({
      width: 400,
      height: 300,
    });
    expect(cutOf({ width: 40, height: 40 }, { width: 132, height: 132 }, true)).toMatchObject({
      width: 132,
      height: 132,
    });
  });

  it("makes an icon a PNG, and a JPEG when the PNG weighs more than the phone keeps", async () => {
    const light = painter(300, 300);
    expect((await sizedPicture("icon", new Blob(["x"]), light))?.type).toBe("image/png");
    const heavy = painter(300, 300, ICON_BYTES + 1);
    expect((await sizedPicture("styleIcon", new Blob(["x"]), heavy))?.type).toBe("image/jpeg");
    expect(vi.mocked(heavy.paint).mock.calls.map((call) => call[2])).toEqual(["image/png", "image/jpeg"]);
  });

  it("makes a preview a JPEG, and says nothing of a file that is no picture", async () => {
    expect((await sizedPicture("preview", new Blob(["x"]), painter(1000, 800)))?.type).toBe("image/jpeg");
    const unreadable: Painter<string> = { open: async () => null, paint: vi.fn() };
    expect(await sizedPicture("icon", new Blob(["x"]), unreadable)).toBeNull();
    expect(unreadable.paint).not.toHaveBeenCalled();
  });

  // 404 VWS-008C the core's ViewPicture: 3:2, at most 480 by 320 and 40 KB
  it("makes a view's preview a 3:2 JPEG no bigger than the core takes, never enlarged", async () => {
    for (const [width, height, wanted] of [
      [1920, 1080, { sx: 150, sy: 0, sw: 1620, sh: 1080, width: 480, height: 320 }],
      [300, 200, { sx: 0, width: 300, height: 200 }],
      [400, 900, { sx: 0, width: 400, height: 267 }],
    ] as const) {
      const drawn = painter(width, height);
      expect((await sizedPicture("viewPreview", new Blob(["x"]), drawn))?.type).toBe("image/jpeg");
      const cut = vi.mocked(drawn.paint).mock.calls[0]![1];
      expect(cut).toMatchObject(wanted);
    }
  });

  // 404 a heavy picture loses quality first and then pixels, until it is at most 40 KB
  it("lowers a view's quality, then its size, until it weighs no more than the core takes", async () => {
    const sizes: [number, number | undefined][] = [];
    const heavy: Painter<string> = {
      open: async () => ({ width: 960, height: 640, source: "p" }),
      paint: async (_source, cut, type, quality) => {
        sizes.push([cut.width, quality]);
        return new Blob([new Uint8Array(cut.width < 480 ? VIEW_BYTES : VIEW_BYTES + 1)], { type });
      },
    };
    expect((await sizedPicture("viewPreview", new Blob(["x"]), heavy))?.size).toBe(VIEW_BYTES);
    expect(sizes).toEqual([
      [480, 0.85],
      [480, 0.7],
      [480, 0.55],
      [480, 0.4],
      [360, 0.85],
    ]);
  });

  // 404 no size fits, and a file that is no picture: both refused
  it("answers null when no size fits or the file cannot be drawn", async () => {
    const huge: Painter<string> = {
      open: async () => ({ width: 30, height: 20, source: "p" }),
      paint: async () => new Blob([new Uint8Array(VIEW_BYTES + 1)]),
    };
    expect(await sizedPicture("viewPreview", new Blob(["x"]), huge)).toBeNull();
    const unreadable: Painter<string> = { open: async () => null, paint: vi.fn() };
    expect(await sizedPicture("viewPreview", new Blob(["x"]), unreadable)).toBeNull();
  });

  it("writes the bytes as base64", async () => {
    expect(await base64Of(new Blob([new Uint8Array([0, 255, 1])]))).toBe("AP8B");
  });
});
