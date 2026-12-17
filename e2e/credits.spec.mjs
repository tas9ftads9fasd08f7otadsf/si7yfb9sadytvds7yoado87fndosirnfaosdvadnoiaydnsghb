import { test, expect } from "@playwright/test";
import { editTab, openViewer, reset, showAllMaps } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function openGeneral(page, other = null) {
  await openViewer(page, "/e/7q4-k29");
  if (other) {
    await showAllMaps(page);
    await page.locator("#others .row", { hasText: other }).click();
    await expect(page.locator("#current .hero b")).toHaveText(other);
  }
  await page.locator("#editButton").click();
  await editTab(page, "General");
}

// 325: Edit map's General names the holders once, and opens to each one's licence, changes and layer.
test("Edit map lists the map's credits with their licences and what was changed", async ({ page }) => {
  await openGeneral(page);
  const row = page.locator("#creditsButton");
  await expect(row).toContainText("OpenStreetMap contributors, ÚGKK SR");
  await row.click();
  const list = page.locator("#creditsList");
  await expect(list).toContainText("© OpenStreetMap contributors");
  await expect(list).toContainText("Trails drawn from the extract");
  await expect(list.getByRole("link", { name: "ODbL 1.0" })).toHaveAttribute(
    "href",
    "https://opendatacommons.org/licenses/odbl/1-0/",
  );
  await expect(list).toContainText("ÚGKK SR");
  await expect(page.locator("[data-layer]")).toHaveCount(2);
});

// 325: a map whose layers credit no one says so.
test("a map with no credits says there is nothing to credit", async ({ page }) => {
  await openGeneral(page, "Bratislava");
  await expect(page.locator("#creditsButton")).toContainText("Nothing to credit");
  await page.locator("#creditsButton").click();
  await expect(page.locator("#creditsEmpty")).toContainText("names no source");
});
