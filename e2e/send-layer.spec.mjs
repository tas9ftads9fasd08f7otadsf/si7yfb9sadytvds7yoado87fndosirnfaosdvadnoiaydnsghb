import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const layer = "6F1E2A10-0000-4000-8000-0000000000C1";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "network-tiles");
});

async function openData(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator("input[value='Aerial']") });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Data");
  return row;
}

// 4684: Edit layer's address row offers Send to Servers, and the phone keeps the address as a server.
test("a layer's address is sent to Servers", async ({ page, request }) => {
  const row = await openData(page);
  await row.getByRole("button", { name: /Send to Servers/ }).click();
  await expect(row.locator(`[data-send-to-servers='${layer}']`)).toContainText("Added");
  expect(await (await request.get("/__test/sent-layers")).json()).toEqual([layer]);
  await page.locator("#railServers").click();
  await expect(page.locator("[data-server-card]", { hasText: "tiles.example" })).toHaveCount(1);
});

// 4684: General and Styling hold no address, so no button is drawn there.
test("the button stands on Data only", async ({ page }) => {
  const row = await openData(page);
  await layerPart(row, "General");
  await expect(row.getByRole("button", { name: /Send to Servers/ })).toHaveCount(0);
});

// 376: the kept server takes a name where it was sent, as on the phone.
test("the sent server is named at once", async ({ page }) => {
  const row = await openData(page);
  await row.getByRole("button", { name: /Send to Servers/ }).click();
  const name = row.locator("#serverLook").getByLabel("Name");
  await expect(name).toHaveValue(/tiles\.example/);
  await name.fill("Aerial photos");
  await name.press("Enter");
  await page.locator("#railServers").click();
  await expect(page.locator("[data-server-card]", { hasText: "Aerial photos" })).toHaveCount(1);
});
