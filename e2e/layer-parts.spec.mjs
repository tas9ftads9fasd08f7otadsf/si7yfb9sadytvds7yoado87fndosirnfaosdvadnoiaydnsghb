import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const ski = "6F1E2A10-0000-4000-8000-0000000000F1";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "ski-and-rail");
});

async function openLayer(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator(`#editBody [data-layer='${ski}']`);
  await row.getByRole("button", { name: "Options" }).click();
  return row;
}

// 289 (3725): the layer's card stands above the tabs, with its kind and its map under the name
test("an opened layer shows its card above General, Styling and Data", async ({ page }) => {
  const row = await openLayer(page);
  const card = row.locator("[data-layer-card]");
  await expect(card).toContainText("Ski & winter");
  await expect(card).toContainText("Tatras");
  const tabs = row.getByRole("tablist", { name: "Options" });
  expect(await tabs.getByRole("tab").allInnerTexts()).toEqual(["General", "Styling"]);
  const cardBox = await card.boundingBox();
  const tabsBox = await tabs.boundingBox();
  expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(tabsBox.y);
});

// 289 (3713): one part at a time, General first
test("General, Styling and Data show one at a time", async ({ page }) => {
  const row = await openLayer(page);
  await expect(row.getByRole("tab", { name: "General" })).toHaveAttribute("aria-selected", "true");
  await expect(row.getByRole("button", { name: "Delete layer" })).toBeVisible();
  // 301 General holds the icon and its colours, none of Styling's cards
  await expect(row.locator("[data-options]")).toBeVisible();
  await expect(row.locator("[data-appearance]")).toHaveCount(0);
  await expect(row.getByRole("slider", { name: "Opacity" })).toHaveCount(0);

  await layerPart(row, "Styling");
  await expect(row.getByRole("slider", { name: "Opacity" })).toBeVisible();
  await expect(row.locator("[data-options]")).toBeVisible();
  await expect(row.getByRole("button", { name: "Delete layer" })).toHaveCount(0);
  await expect(row.getByRole("switch", { name: "Lifts" })).toBeVisible();
});

// 289 (3725): light or dark is a shut row until it is asked
test("Appearance is one row that opens to its cards", async ({ page }) => {
  const row = await openLayer(page);
  await layerPart(row, "Styling");
  const appearance = row.getByRole("button", { name: /Appearance/ });
  await expect(appearance).toHaveAttribute("aria-expanded", "false");
  await expect(row.getByRole("combobox", { name: "Appearance" })).toHaveCount(0);
  await appearance.click();
  await expect(row.locator("[data-appearance-card]")).toHaveCount(3);
  await expect(row.locator("[data-appearance-card=automatic]")).toHaveAttribute("aria-pressed", "true");
  const asked = page.waitForRequest((request) => request.url().includes("/edit?"));
  await row.locator("[data-appearance-card=light]").click();
  expect(new URL((await asked).url()).searchParams.get("appearance")).toBe("light");
  await expect(row.locator("[data-appearance-card=light]")).toHaveAttribute("aria-pressed", "true");
});
