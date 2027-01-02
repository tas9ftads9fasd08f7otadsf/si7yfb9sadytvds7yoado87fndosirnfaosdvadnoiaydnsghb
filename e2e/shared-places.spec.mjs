import { test, expect } from "@playwright/test";
import { addFrom, openViewer, phone, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function openAddLayer(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
}

// 414 an older phone lists no shared places, so the source is not offered
test("Add layer offers no shared layer where the phone names none", async ({ page }) => {
  await openAddLayer(page);
  await page.locator("#addFrom-builtin").waitFor();
  await expect(page.locator("#addFrom-shared")).toHaveCount(0);
});

// 414
test("a named layer of shared places is added with its kinds", async ({ page, request }) => {
  await phone(request, "shared-places-offer");
  await openAddLayer(page);
  await addFrom(page, "shared");
  await expect(page.locator("#addSharedPlaces")).toBeDisabled();
  await page.locator("#sharedName").fill("Springs");
  await page.locator('#sharedKinds [data-kind="line"] .switch').click();
  const asked = page.waitForRequest((asking) => asking.url().includes("/add-shared-places?"));
  await page.locator("#addSharedPlaces").click();
  expect(new URL((await asked).url()).searchParams.get("kinds")).toBe("point,line");
  await expect(page.locator("#addLayerDialog")).toHaveCount(0);
  await expect(page.locator("#editBody input[value=Springs]")).toHaveCount(1);
});
