import { test, expect } from "@playwright/test";
import { openViewer, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

// 362 the build's version stands at the page's bottom left, on the map and in Edit map
test("the editor's version stands at the bottom left", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  const version = page.locator("#editorVersion");
  for (const edit of [false, true]) {
    if (edit) await page.locator("#editButton").click();
    await expect(version).toHaveText(/^v\d+\.\d+\.\d+/);
    const box = await version.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(84);
    expect(box.y + box.height).toBeLessThanOrEqual(900);
    expect(box.y).toBeGreaterThan(840);
  }
});

// 362 a phone's rail is its tab bar, which has no room for it
test("a phone's tab bar leaves the version out", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openViewer(page, "/e/7q4-k29");
  await expect(page.locator("#railMap")).toBeVisible();
  await expect(page.locator("#editorVersion")).toBeHidden();
});
