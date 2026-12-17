import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const layer = "6F1E2A10-0000-4000-8000-0000000000A6";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "picture-layer");
});

// 314 Import a set from a link, as the app's page: the phone fetches the set and keeps its pictures.
test("a set is imported from a link, and an address the phone cannot fetch is refused", async ({ page, request }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator("input[value='Stops']") });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Details");
  await page.locator(`[data-options='${layer}'] [data-layer-assets]`).click();
  const panel = page.locator("#assets");
  await panel.locator(".asset-grid").waitFor();
  const form = panel.getByRole("form", { name: "Import a set from a link" });
  const address = form.getByRole("textbox", { name: "Address" });

  await address.fill("https://example.org/gone.laysets");
  await form.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.locator("#notice")).toContainText("The set could not be downloaded");
  await expect(address).toHaveValue("https://example.org/gone.laysets");
  await expect(panel.locator(".asset-card")).toHaveCount(4);

  await address.fill("https://example.org/eaws.laysets");
  await form.getByRole("button", { name: "Import", exact: true }).click();
  await expect(panel.locator(".asset-card")).toHaveCount(6);
  await expect(panel.locator(".asset-card[data-asset='eaws-danger-1']")).toBeVisible();
  await expect(address).toHaveValue("");
  const calls = (await (await request.get("/__test/asset-calls")).json()).filter((call) => call.method === "POST");
  expect(calls.map((call) => call.query.set)).toEqual([
    "https://example.org/gone.laysets",
    "https://example.org/eaws.laysets",
  ]);
});
