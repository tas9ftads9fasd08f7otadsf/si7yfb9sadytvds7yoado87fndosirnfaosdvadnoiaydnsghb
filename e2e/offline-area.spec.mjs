import { test, expect } from "@playwright/test";
import { editTab, openViewer, phone, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function openTiles(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await editTab(page, "Offline");
  await page.locator("#downloadTiles").click();
  await expect(page.locator("#offlineArea")).toHaveText("43 km²");
}

async function drawSquare(page, side) {
  const box = await page.locator("#traceArea").boundingBox();
  const [x, y] = [box.x + box.width / 2 - side / 2, box.y + box.height / 2 - side / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const [dx, dy] of [
    [side, 0],
    [side, side],
    [0, side],
    [0, 6],
  ])
    await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
}

const asked = (page, method) =>
  page
    .waitForRequest((request) => request.url().includes("/tile-download?") && request.method() === method)
    .then((request) => Object.fromEntries(new URL(request.url()).searchParams));

// 374 the area drawn is counted, kept through a zoom and queued; the view chosen again ends it
test("an area drawn on the map is counted and downloaded", async ({ page }) => {
  await openTiles(page);
  await page.locator("#traceOfflineArea").click();
  let read = asked(page, "GET");
  await drawSquare(page, 200);
  const outline = (await read).outline.split(",").map(Number);
  expect(outline.length).toBeGreaterThanOrEqual(8);
  expect(outline.every(Number.isFinite)).toBe(true);
  await expect(page.locator("#traceArea")).toHaveCount(0);
  await expect(page.locator("#offlineArea")).toHaveText("61 km²");

  read = asked(page, "GET");
  await page.getByRole("slider", { name: "Maximum zoom" }).fill("12");
  expect((await read).outline).toBe(outline.map((each) => each.toFixed(5)).join(","));
  await expect(page.locator("#offlineTotal")).toHaveText("≈ 12 MB");
  const started = asked(page, "POST");
  await page.locator("#startOfflineDownload").click();
  expect((await started).outline).toBeTruthy();
  await page.locator("#cancelOfflineDownload").click();

  read = asked(page, "GET");
  await page.locator("#chooseOfflineArea").click();
  expect((await read).outline).toBeUndefined();
  await expect(page.locator("#offlineArea")).toHaveText("120 km²");
});

// 374 a slip asks nothing, and Escape ends the drawing alone
test("too small a shape is said, and Escape leaves Edit map open", async ({ page }) => {
  await openTiles(page);
  await page.locator("#traceOfflineArea").click();
  await drawSquare(page, 20);
  await expect(page.getByText("That shape is too small. Draw a larger one.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#traceArea")).toHaveCount(0);
  await expect(page.locator("#editTitle")).toHaveText("Edit map");
  await expect(page.locator("#offlineArea")).toHaveText("43 km²");
});

// 374 an older phone would store the whole box round the shape
test("a phone that reads no drawn area is offered none", async ({ page, request }) => {
  await phone(request, "without-tracing");
  await openTiles(page);
  await expect(page.locator("#chooseOfflineArea")).toBeVisible();
  await expect(page.locator("#traceOfflineArea")).toHaveCount(0);
});
