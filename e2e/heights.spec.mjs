import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { openViewer, reset } from "./phone.mjs";

const PLAIN = readFileSync(new URL("./fixtures/plain-heights.webp", import.meta.url));

/** A browser guarding against fingerprinting: each picture read back is altered, in workers too. */
const ALTERED = `(() => {
  // the page adds a script of its own to the map's worker, so this runs there twice
  if (globalThis.isAltered) return;
  globalThis.isAltered = true;
  delete globalThis.VideoFrame;
  for (const name of ["OffscreenCanvasRenderingContext2D", "CanvasRenderingContext2D"]) {
    const context = globalThis[name];
    if (!context) continue;
    const read = context.prototype.getImageData;
    context.prototype.getImageData = function (...asked) {
      const found = read.apply(this, asked);
      for (let at = 1; at < found.data.length; at += 4) found.data[at] ^= at % 7 ? 0 : 3;
      return found;
    };
  }
})();`;

test.beforeEach(async ({ request }) => {
  await reset(request);
});

// 397 TestFlight AKfz: Safari drew the plain around Bratislava as strong bumps.
test("flat land stays flat in a browser that alters what a canvas gives back", async ({ page }) => {
  // the software renderer takes long on a busy machine
  test.setTimeout(90000);
  await page.addInitScript((altered) => {
    (0, eval)(altered);
    const Whole = globalThis.Blob;
    globalThis.Blob = class extends Whole {
      constructor(parts, options) {
        super(options?.type === "text/javascript" ? [altered, ...parts] : parts, options);
      }
    };
  }, ALTERED);
  await page.route("**/heights.test/**", (route) => route.fulfill({ body: PLAIN, contentType: "image/webp" }));
  await openViewer(page);
  await page.waitForFunction(() => __riki.map.isStyleLoaded(), null, { timeout: 15000 });
  await page.evaluate(() => {
    const { map } = __riki;
    map.jumpTo({ center: [17.17, 48.15], zoom: 12 });
    map.addSource("plain", {
      type: "raster-dem",
      tiles: [`${location.origin}/heights.test/{z}/{x}/{y}.webp`],
      encoding: "terrarium",
      tileSize: 256,
      maxzoom: 14,
    });
    map.addLayer({ id: "plain", type: "hillshade", source: "plain" });
  });
  const steps = () =>
    page.evaluate(() => {
      const tiles = __riki.map.style.sourceCaches.plain;
      const read = tiles
        .getIds()
        .map((id) => tiles.getTileByID(id).dem)
        .filter(Boolean);
      let steepest = 0;
      for (const dem of read) {
        for (let y = 0; y < dem.dim; y += 1) {
          for (let x = 1; x < dem.dim; x += 1)
            steepest = Math.max(steepest, Math.abs(dem.get(x, y) - dem.get(x - 1, y)));
        }
      }
      return { read: read.length > 0, steepest };
    });
  await expect.poll(async () => (await steps()).read, { timeout: 45000 }).toBe(true);
  expect((await steps()).steepest).toBeLessThan(0.3);
  expect(await page.evaluate(() => __riki.map.getStyle().sources.plain.tiles[0])).not.toContain("riki-heights");
});
