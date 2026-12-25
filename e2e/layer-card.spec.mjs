import { test, expect } from "@playwright/test";
import { addFrom, openViewer, phone, reset } from "./phone.mjs";

const ski = "6F1E2A10-0000-4000-8000-0000000000F1";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

// 301: the name stands over the kind and the tile is as large wherever the card is drawn
async function expectCardRead(card) {
  await expect(card.locator("small")).toBeVisible();
  // 370 bug: read one by one while the page slid in, the places were of different moments
  const [tile, name, kind] = await card.evaluate((one) =>
    [".mark", "b", "small"].map((part) => one.querySelector(part).getBoundingClientRect().toJSON()),
  );
  expect(Math.round(tile.width)).toBe(44);
  expect(Math.round(tile.height)).toBe(44);
  expect(kind.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
  // the words sit beside the tile, not under it
  expect(name.x).toBeGreaterThan(tile.x + tile.width);
}

test("the card on Edit layer reads as tile, name and kind", async ({ page, request }) => {
  await phone(request, "ski-and-rail");
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator(`#editBody [data-layer='${ski}']`);
  await row.getByRole("button", { name: "Options" }).click();
  await expectCardRead(row.locator("[data-layer-card]"));
});

test("the card on a server's layer page reads the same", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, "server");
  await page.locator("#serverKind").selectOption("api");
  await page.locator("#serverAddress").fill("https://api.caffes.test/v1/items.json");
  await page.locator("#serverName").fill("Caffès");
  await page.locator("#addServer").click();
  await expect(page.locator("[data-server]").filter({ hasText: "Caffès" })).toBeVisible();
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#railServers").click();
  await page.locator("[data-server-card]", { hasText: "Caffès" }).getByRole("button", { name: "View Caffès" }).click();
  await page.locator("#serverLayers").getByRole("button", { name: "items" }).click();
  const card = page.locator("#serverLookEditor [data-layer-card]");
  await expect(card).toContainText("items");
  await expectCardRead(card);
});
