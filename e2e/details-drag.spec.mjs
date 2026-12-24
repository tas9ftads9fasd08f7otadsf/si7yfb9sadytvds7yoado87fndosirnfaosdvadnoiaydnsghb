import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const layer = "6F1E2A10-0000-4000-8000-0000000000A5";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "laid-out-layer");
});

const isMove = (request) => request.url().includes("details=move");
const queryOf = (request) => Object.fromEntries(new URL(request.url()).searchParams);

async function openLayout(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator("input[value='Trams']") });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Details");
  await page.locator(`[data-options='${layer}'] [data-layer-details]`).click();
  await page.locator("#details .layout-pane .layout-item").first().waitFor();
}

const blocks = (page, section) =>
  page
    .locator(`.layout-section[data-section='${section}'] .layout-item`)
    .evaluateAll((rows) => rows.map((row) => row.dataset.handle));

/** Holds a block by its lines over a place of `target`, leaving the button down. */
async function hold(page, handle, target, down) {
  await page.locator(`.layout-item[data-handle='${handle}'] .handle`).hover();
  await page.mouse.down();
  const box = await target.boundingBox();
  // Chromium starts a drag on the second move
  await page.mouse.move(box.x + 60, box.y + box.height * down, { steps: 4 });
  await page.mouse.move(box.x + 62, box.y + box.height * down);
}

// 341: a block is dragged down its section, to a new empty one, and back, each where its line showed.
test("a Details block is dragged within a section and into an empty one", async ({ page }) => {
  await openLayout(page);
  expect(await blocks(page, 0)).toEqual(["r1", "t1"]);
  const text = page.locator(".layout-item[data-handle='t1']");

  await hold(page, "r1", text, 0.9);
  await expect(text).toHaveAttribute("data-drop", "after");
  let asked = page.waitForRequest(isMove);
  await page.mouse.up();
  expect(queryOf(await asked)).toMatchObject({
    layer,
    section: "0",
    block: "0",
    was: "r1",
    toSection: "0",
    toPlace: "1",
  });
  await expect.poll(() => blocks(page, 0)).toEqual(["t1", "r1"]);
  await expect(page.locator("[data-drop], [data-dragged]")).toHaveCount(0);

  await page.getByRole("button", { name: "Add section" }).click();
  const second = page.locator(".layout-section[data-section='1']");
  await hold(page, "t1", second, 0.7);
  await expect(second).toHaveAttribute("data-drop", "into");
  asked = page.waitForRequest(isMove);
  await page.mouse.up();
  expect(queryOf(await asked)).toMatchObject({ was: "t1", toSection: "1", toPlace: "0" });
  await expect.poll(() => blocks(page, 1)).toEqual(["t1"]);

  const rows = page.locator(".layout-item[data-handle='r1']");
  await hold(page, "t1", rows, 0.1);
  await expect(rows).toHaveAttribute("data-drop", "before");
  await page.mouse.up();
  await expect.poll(() => blocks(page, 0)).toEqual(["t1", "r1"]);
});

// 341
test("a Details block let go where it was asks the phone nothing", async ({ page }) => {
  await openLayout(page);
  const moves = [];
  page.on("request", (request) => isMove(request) && moves.push(request.url()));
  await hold(page, "t1", page.locator(".layout-item[data-handle='r1']"), 0.9);
  await expect(page.locator("[data-dragged]")).toHaveCount(1);
  await expect(page.locator("[data-drop]")).toHaveCount(0);
  await page.mouse.up();
  await expect(page.locator("[data-dragged]")).toHaveCount(0);
  expect(await blocks(page, 0)).toEqual(["r1", "t1"]);
  expect(moves).toEqual([]);
});
