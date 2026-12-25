import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const TATRAS = "6F1E2A10-0000-4000-8000-000000000001";
const SKI = "6F1E2A10-0000-4000-8000-0000000000F1";
const RAIL = "6F1E2A10-0000-4000-8000-0000000000F2";
const STOPS = "6F1E2A10-0000-4000-8000-0000000000A6";
const LIST = `/maps/${TATRAS}/edit/layers`;
const path = (page) => new URL(page.url()).pathname;
const row = (page, id) => page.locator(`#editBody [data-layer='${id}']`);
const isAt = (page, address) => expect.poll(() => path(page)).toBe(address);
const opened = (page, id, name) => expect(row(page, id).locator("[role=tab][aria-selected=true]")).toHaveText(name);

test.beforeEach(async ({ page, request }) => {
  await reset(request);
  await phone(request, "ski-and-rail");
  await phone(request, "picture-layer");
  await openViewer(page, "/e/7q4-k29");
});

// 366 an opened layer is a step in the history, its parts are not
test("Back leaves a layer in one step, whatever parts were seen, and Forward returns to the last", async ({ page }) => {
  await page.locator("#editButton").click();
  await row(page, SKI).getByRole("button", { name: "Options" }).click();
  await isAt(page, `${LIST}/${SKI}/general`);
  await layerPart(row(page, SKI), "Styling");
  await isAt(page, `${LIST}/${SKI}/styling`);
  await row(page, RAIL).getByRole("button", { name: "Options" }).click();
  await opened(page, RAIL, "General");
  await expect(page.locator("#editBody .layer-item.open")).toHaveCount(1);

  await page.goBack();
  await opened(page, SKI, "Styling");
  await page.goBack();
  await isAt(page, LIST);
  await expect(page.locator("#editBody .layer-item.open")).toHaveCount(0);
  await page.goForward();
  await opened(page, SKI, "Styling");
});

// 366 a reload, and a link in another tab, open the same layer and part in view
test("a reload opens the same layer and part, scrolled into view", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 620 });
  const address = `${LIST}/${STOPS}/details`;
  await openViewer(page, address);
  for (const again of [false, true]) {
    if (again) await page.reload();
    await opened(page, STOPS, "Details");
    // 378 bug: a scroll stops at whole pixels, which cuts a part of one off the row
    await expect(row(page, STOPS).locator(".row").first()).toBeInViewport({ ratio: 0.95 });
    await expect(row(page, STOPS).locator("[data-layer-assets]")).toBeVisible();
    await isAt(page, address);
  }
  expect(await page.locator("#side").evaluate((side) => side.scrollLeft)).toBe(0);
});

// 366 grouped by source, the group that holds the layer is open
test("a layer in a folded source opens with its source", async ({ page }) => {
  await page.locator("#editButton").click();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.locator("#groupBySource").getByRole("switch").click();
  await expect(page.locator("button.row.origin").first()).toBeVisible();
  await expect(row(page, RAIL)).toHaveCount(0);
  await page.goto(`${LIST}/${RAIL}/styling`);
  await opened(page, RAIL, "Styling");
  await expect(row(page, RAIL).locator(".row").first()).toBeInViewport();
});

// 366 the Details editor and the pictures go back to the layer they were opened from
test("Done in Details and in the pictures returns to the layer", async ({ page }) => {
  await openViewer(page, `${LIST}/${STOPS}/details`);
  await row(page, STOPS).locator("[data-layer-details]").click();
  await page.locator("#detailsDone").click();
  await opened(page, STOPS, "Details");
  await row(page, STOPS).locator("[data-layer-assets]").click();
  await page.locator("#assetsBack").click();
  await opened(page, STOPS, "Details");
  await isAt(page, `${LIST}/${STOPS}/details`);
});

// 366 a layer that is gone, a part it lacks and the Details it has not open the nearest page
test("an address of what is not there opens the nearest page", async ({ page }) => {
  for (const [address, nearest] of [
    [`${LIST}/GONE/data`, LIST],
    [`${LIST}/${SKI}/data`, `${LIST}/${SKI}/general`],
    [`/maps/${TATRAS}/layers/GONE/details`, LIST],
    [`/maps/${TATRAS}/layers/${SKI}/details`, `${LIST}/${SKI}/general`],
  ]) {
    await page.goto(address);
    await isAt(page, nearest);
    await expect(page.locator("#editBody .list").first()).toBeVisible();
  }
});

// 366 deleting the opened layer leaves its address too
test("a deleted layer's address goes with it", async ({ page }) => {
  await openViewer(page, `${LIST}/${RAIL}/general`);
  page.once("dialog", (dialog) => void dialog.accept());
  await row(page, RAIL).getByRole("button", { name: "Delete layer" }).click();
  await expect(row(page, RAIL)).toHaveCount(0);
  await isAt(page, LIST);
});

// 366 a browser without the edit key is shown the map itself
test("a layer's address opens the map for a browser that may not edit", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await openViewer(page, `${LIST}/${SKI}/styling`);
  await isAt(page, `/maps/${TATRAS}`);
  await context.close();
});
