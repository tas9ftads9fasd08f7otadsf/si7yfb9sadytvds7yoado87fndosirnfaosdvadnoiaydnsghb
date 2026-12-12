import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const buses = "6F1E2A10-0000-4000-8000-0000000000B7";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "api-points");
});

async function openData(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator(`#editBody [data-layer='${buses}']`);
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Data");
  return page.locator(`[data-options='${buses}']`);
}

const edits = (request) => phone(request, "api-answer-edits");

// 295: the last answer, its refresh and where it asks stand on the Data tab, not on Styling.
test("an API layer's Data tab holds its refresh, coverage and last answer", async ({ page }) => {
  const panel = await openData(page);
  await expect(panel.getByLabel("Asks again")).toHaveValue("0");
  await expect(panel.locator("#layerCoverageToggle")).toContainText("Not limited");
  await expect(panel.getByRole("switch", { name: "Keep its last answer" })).not.toBeChecked();
  const row = page.locator(`#editBody [data-layer='${buses}']`);
  await layerPart(row, "Styling");
  await expect(page.getByRole("switch", { name: "Keep its last answer" })).toHaveCount(0);
  await expect(page.locator("#layerCoverageToggle")).toHaveCount(0);
});

// 295: the switch and the rate reach the phone as the app's Edit layer would write them.
test("keeping the last answer and the refresh reach the phone", async ({ page, request }) => {
  const panel = await openData(page);
  await panel.getByRole("switch", { name: "Keep its last answer" }).click();
  await expect(panel.getByRole("switch", { name: "Keep its last answer" })).toBeChecked();
  await panel.getByLabel("Asks again").selectOption("86400");
  await expect(panel.getByLabel("Asks again")).toHaveValue("86400");
  const sent = await edits(request);
  expect(sent.map((one) => [one.layer, one.keepsAnswer, one.refresh])).toEqual([
    [buses, "1", undefined],
    [buses, undefined, "86400"],
  ]);
  await panel.getByRole("switch", { name: "Keep its last answer" }).click();
  await expect(panel.getByRole("switch", { name: "Keep its last answer" })).not.toBeChecked();
  expect((await edits(request)).at(-1).keepsAnswer).toBe("0");
});

// 295: the coverage row opens the same picks as the map's, and what is picked reaches the phone as JSON.
test("coverage is picked for the layer, and cleared again", async ({ page, request }) => {
  const panel = await openData(page);
  await panel.locator("#layerCoverageToggle").click();
  await panel.locator("#coveragePickers").getByRole("button", { name: "Every mountain range" }).click();
  await expect(panel.locator("#layerCoverageToggle")).toContainText("Every mountain range");
  await panel.locator("#coveragePickers").getByRole("button", { name: "Every mountain range" }).click();
  await expect(panel.locator("#layerCoverageToggle")).toContainText("Not limited");
  const sent = await edits(request);
  expect(JSON.parse(sent[0].layerCoverage)).toEqual({ mountains: true });
  expect(sent[1].layerCoverage).toBe("");
});

// 295: a pick on the Exclude side keeps the include side, as the map's card does.
test("a region left out is written beside the country taken in", async ({ page, request }) => {
  const panel = await openData(page);
  await panel.locator("#layerCoverageToggle").click();
  await panel.locator("#coverageCountries [data-country=SK] button[data-id=SK]").click();
  await panel.getByRole("button", { name: "Exclude", exact: true }).click();
  await panel.locator("#coverageCountries [data-country=SK] button").first().click();
  await panel.locator("#coverageCountries button.region[data-id=kosicky]").click();
  await expect(panel.locator("#layerCoverageToggle")).toContainText("SK · except kosicky");
  const sent = await edits(request);
  expect(JSON.parse(sent.at(-1).layerCoverage)).toEqual({ countries: ["SK"], exclude: { regions: ["kosicky"] } });
});
