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

// 415 an older phone lists no saved layer, so the source is not offered
test("Add layer offers no saved places where the phone names none", async ({ page }) => {
  await openAddLayer(page);
  await page.locator("#addFrom-builtin").waitFor();
  await expect(page.locator("#addFrom-saved")).toHaveCount(0);
});

// 415
test("saved places are added with the ticked folders, and only once", async ({ page, request }) => {
  await phone(request, "saved-layer-offer");
  await openAddLayer(page);
  await addFrom(page, "saved");
  await page.locator("#savedFolders").getByRole("button", { name: "Lakes" }).click();
  const asked = page.waitForRequest((asking) => asking.url().includes("/add-built-in?"));
  await page.locator("#addSavedLayer").click();
  const query = new URL((await asked).url()).searchParams;
  expect(query.get("kind")).toBe("saved");
  expect(query.get("folders")).toBe("F0000000-0000-4000-8000-000000000001,00000000-0000-0000-0000-000000000000");
  await expect(page.locator("#addLayerDialog")).toHaveCount(0);
  await expect(page.locator("#editBody input[value=Saved]")).toHaveCount(1);

  await page.locator("#addLayer").click();
  await page.locator("#addFrom-builtin").waitFor();
  await expect(page.locator("#addFrom-saved")).toHaveCount(0);
});
