import { test, expect } from "@playwright/test";
import { addFrom, openViewer, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function openRow(page, row) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, row);
}

// 241 TestFlight AH1E: WMS and WMTS are rows of their own, beside Tile URL
test("Add layer lists the WMS, WMTS, GeoJSON and PMTiles / MBTiles rows", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  for (const row of ["wms", "wmts", "geojson", "archive"]) await expect(page.locator(`#addFrom-${row}`)).toBeVisible();
});

// 241 TestFlight AH1E: the WMS row reads any address as a WMS
test("the WMS row reads an address by its kind and adds the ticked layer", async ({ page }) => {
  await openRow(page, "wms");
  await page.locator("#serviceAddress").fill("https://maps.example.org/ows");
  const read = page.waitForRequest((request) => request.url().includes("/read-address?"));
  await page.locator("#readService").click();
  expect(new URL((await read).url()).searchParams.get("kind")).toBe("wms");
  await page.locator("[data-service-layer=rocks]").click();
  const asked = page.waitForRequest((request) => request.url().includes("/add-service-layers?"));
  await page.locator("#addServiceLayers").click();
  expect(new URL((await asked).url()).searchParams.get("kind")).toBe("wms");
  await expect(page.locator("#editBody input[value='Rocks']")).toHaveCount(1);
});

// 241 TestFlight ABcj: a GeoJSON is downloaded by the phone from its address
test("the GeoJSON row downloads a file by its address", async ({ page }) => {
  await openRow(page, "geojson");
  await page.locator("#fileAddress").fill("https://example.org/mountain_huts.geojson");
  await page.locator("#fileFirstStep").click();
  await expect(page.locator("#editBody input[value='Mountain huts']")).toHaveCount(1);
});

// 241 a .pmtiles address offers the whole file with its size, or only the tiles in view
test("the archive row offers the whole file with its size or only the tiles in view", async ({ page }) => {
  await openRow(page, "archive");
  await page.locator("#fileAddress").fill("https://tiles.example.org/area.pmtiles");
  await page.locator("#fileFirstStep").click();
  await expect(page.locator("#fileWhole")).toContainText("84 MB");
  const asked = page.waitForRequest((request) => request.url().includes("/add-tiles?"));
  await page.locator("#fileInView").click();
  expect(new URL((await asked).url()).searchParams.get("template")).toBe("https://tiles.example.org/area.pmtiles");
});
