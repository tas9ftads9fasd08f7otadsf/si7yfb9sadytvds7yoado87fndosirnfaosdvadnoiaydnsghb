import { test, expect } from "@playwright/test";
import { openViewer, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

// 320 AEzw: two maps side by side, the border dragged, the right map's layers its own
test("the split view shows a second map beside the first and moves its border", async ({ page }) => {
  await openViewer(page);
  await expect(page.locator("#splitMap")).toBeHidden();
  const asked = page.waitForRequest((request) => /\/maps\/[^/?]+$/.test(new URL(request.url()).pathname));
  await page.locator("#splitToggle").click();
  await asked;
  await expect(page.locator("#splitToggle")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#splitMapPicker")).toBeVisible();
  await expect(page.locator("#splitMap")).toBeVisible();
  await expect(page.locator("#splitMap")).toHaveCSS("clip-path", /inset\(0(px)? 0(px)? 0(px)? 50%\)/);

  const map = await page.locator("#map").boundingBox();
  const border = page.locator("#splitBorder");
  const at = await border.boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(map.x + map.width * 0.3, at.y + at.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(border).toHaveAttribute("aria-valuenow", "30");
  await expect(page.locator("#splitMap")).toHaveCSS("clip-path", /inset\(0(px)? 0(px)? 0(px)? 30%\)/);

  await page.locator("#splitLayers > button").click();
  await expect(page.locator("#splitLayers [role=dialog]")).toBeVisible();

  await page.locator("#splitToggle").click();
  await expect(page.locator("#splitMap")).toBeHidden();
  await expect(page.locator("#splitBorder")).toHaveCount(0);
});
