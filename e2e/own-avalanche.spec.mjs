import { test, expect } from "@playwright/test";
import { addFrom, layerPart, openViewer, phone, reset } from "./phone.mjs";

const BULLETIN = "https://bulletins.example/b.json";
const AREAS = "https://areas.example/a.json";
const HEIGHTS = "https://areas.example/h.json";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function readBulletins(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, "api");
  await page.locator("#apiAddress").fill(BULLETIN);
  await page.locator("#readAPI").click();
  await expect(page.locator("#apiSaid")).toHaveText("Answered · 0 points");
}

const areas = (page) => page.getByLabel("Areas, GeoJSON");
const heights = (page) => page.getByLabel("Split heights, GeoJSON");
const add = (page) => page.getByRole("button", { name: "Add as its own layer" });

// 407: areas are required, a refusal is said with nothing lost, and the layer's Data tab changes it after.
test("a layer of one's own is added from a bulletin address and changed in Edit layer", async ({ page, request }) => {
  await readBulletins(page);
  await expect(page.locator("#addAPI")).toHaveCount(0);
  await add(page).click();
  await expect(page.locator("#apiAvalancheSaid")).toHaveText(
    "Each avalanche bulletin needs the areas it rates, as GeoJSON.",
  );
  await areas(page).fill(AREAS);
  await heights(page).fill("ftp://areas.example/h.json");
  await page.locator("#apiParts [data-part='styling']").click();
  await page.locator("#apiLayerName").fill("Tatry");
  await page.locator("#apiParts [data-part='details']").click();
  await add(page).click();
  await expect(page.locator("#apiAvalancheSaid")).toHaveText("Only web links starting with http or https can be read.");
  await expect(areas(page)).toHaveValue(AREAS);
  await expect(heights(page)).toHaveValue("ftp://areas.example/h.json");
  expect(await phone(request, "own-avalanche-adds")).toEqual([]);

  await heights(page).fill(HEIGHTS);
  await add(page).click();
  await expect(page.locator("#editBody input[value='Tatry']")).toHaveCount(1);
  expect(await phone(request, "own-avalanche-adds")).toEqual([
    { address: BULLETIN, areas: AREAS, heights: HEIGHTS, name: "Tatry" },
  ]);

  const row = page.locator("#editBody [data-layer]").filter({ has: page.locator("input[value='Tatry']") });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Data");
  await expect(row.getByText(BULLETIN)).toBeVisible();
  await expect(areas(row)).toHaveValue(AREAS);
  await heights(row).fill("");
  await heights(row).press("Tab");
  await expect.poll(async () => (await phone(request, "avalanche-address-edits")).length).toBe(1);
  await expect(heights(row)).toHaveValue("");

  await areas(row).fill("");
  await areas(row).press("Tab");
  await expect(page.getByText("Each avalanche bulletin needs the areas it rates, as GeoJSON.").first()).toBeVisible();
  await expect(areas(row)).toHaveValue(AREAS);
  expect(await phone(request, "avalanche-address-edits")).toHaveLength(1);
});

// 407: heights and a name may be left out; the address's host names the layer.
test("areas alone make a layer named by the host", async ({ page, request }) => {
  await readBulletins(page);
  await areas(page).fill(AREAS);
  await add(page).click();
  await expect(page.locator("#editBody input[value='bulletins.example']")).toHaveCount(1);
  expect(await phone(request, "own-avalanche-adds")).toEqual([{ address: BULLETIN, areas: AREAS }]);
});

// 407: a phone from before it sends no `ownAvalanche`, and the form is as it was.
test("an older phone offers no layer of one's own", async ({ page, request }) => {
  await phone(request, "without-own-avalanche");
  await readBulletins(page);
  await expect(areas(page)).toHaveCount(0);
  await expect(add(page)).toHaveCount(0);
  await expect(page.locator("#addAPI")).toBeVisible();
});
