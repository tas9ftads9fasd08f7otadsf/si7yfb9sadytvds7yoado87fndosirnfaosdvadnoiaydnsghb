import { test, expect } from "@playwright/test";
import { editTab, openViewer, phone, reset, showAllMaps } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function openGeneral(page, other) {
  await openViewer(page, "/e/7q4-k29");
  if (other) {
    await showAllMaps(page);
    await page.locator("#others .row", { hasText: other }).click();
    await expect(page.locator("#current .hero b")).toHaveText(other);
  }
  await page.locator("#editButton").click();
  await editTab(page, "General");
}

// 326: a copy's missing keys are blank fields with the author's note and manual; a map missing none shows no card.
test("Edit map lists the keys a copy came without, and none on a map that misses none", async ({ page }) => {
  await openGeneral(page, "Bratislava");
  await expect(page.locator("#authorsNote")).toContainText("Ask the author for a key");
  await expect(page.locator("#mapManual")).toHaveAttribute("href", "https://manual.example/bratislava");
  await expect(page.locator("#missingKeys input")).toHaveCount(2);
  await expect(page.locator("#saveKeys")).toBeDisabled();
  await page.reload();
  await editTab(page, "General");
  await expect(page.locator("#missingKeys input")).toHaveCount(2);
});

test("a map that misses no key shows no keys card", async ({ page }) => {
  await openGeneral(page, null);
  await expect(page.locator("#category")).toBeVisible();
  await expect(page.locator("#missingKeys")).toHaveCount(0);
});

// 326: a typed key goes to the phone once, and is never shown again; the other stays to enter.
test("entering a key writes it to the phone and the field goes", async ({ page, request }) => {
  await openGeneral(page, "Bratislava");
  await page.locator("[id='key-header tiles.example X-Api-Key']").fill("s3cret");
  await page.locator("#saveKeys").click();
  await expect(page.locator("#missingKeys input")).toHaveCount(1);
  expect(await phone(request, "key-entries")).toEqual([{ "header tiles.example X-Api-Key": "s3cret" }]);
  await expect(page.locator("body")).not.toContainText("s3cret");
  await page.reload();
  await editTab(page, "General");
  await expect(page.locator("#missingKeys input")).toHaveCount(1);
  await expect(page.locator("#missingKeys input")).toHaveValue("");
});
