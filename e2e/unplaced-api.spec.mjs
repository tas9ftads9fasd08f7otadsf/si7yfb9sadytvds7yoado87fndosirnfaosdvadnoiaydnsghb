import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const cafes = "6F1E2A10-0000-4000-8000-0000000000C7";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "unplaced-api");
});

async function openStyling(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator(`#editBody [data-layer='${cafes}']`);
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Styling");
  return row;
}

const type = async (row, name, key) => {
  await row.getByLabel(name, { exact: true }).fill(key);
  await row.getByLabel(name, { exact: true }).press("Enter");
};

// 347 (3712): no look for points nothing places; the keys to pick stand in its stead.
test("an unplaced API layer asks for its keys, and its look follows them", async ({ page }) => {
  const row = await openStyling(page);
  await expect(row).toContainText("Its look follows.");
  await expect(row.getByRole("slider", { name: "Opacity" })).toHaveCount(0);
  await expect(row.locator("[data-map-markers]")).toHaveCount(0);
  await expect(row.getByRole("button", { name: /^Appearance/ })).toHaveCount(0);

  await type(row, "Latitude", "{lat}");
  await expect(row.locator("[data-map-markers]")).toHaveCount(0);
  await type(row, "Longitude", "lon");
  await expect(row.locator("[data-map-markers]")).toBeVisible();
  await expect(row.getByRole("slider", { name: "Opacity" })).toBeVisible();
  await expect(row.getByLabel("Latitude", { exact: true })).toHaveCount(0);

  await layerPart(row, "Data");
  await expect(row.getByLabel("Latitude", { exact: true })).toHaveValue("lat");
  await expect(row.getByLabel("Longitude", { exact: true })).toHaveValue("lon");
});

// 347: one key holding both numbers, its order as its name says and then as picked.
test("an API layer is placed by one key and its order", async ({ page }) => {
  const row = await openStyling(page);
  await row.getByLabel("Coordinates").selectOption("position");
  await type(row, "One key, both numbers", "latLng");
  await expect(row.locator("[data-map-markers]")).toBeVisible();
  await layerPart(row, "Data");
  await expect(row.getByLabel("Order")).toHaveValue("latitudeFirst");
  const asked = page.waitForRequest((request) => request.url().includes("positionOrder="));
  await row.getByLabel("Order").selectOption("longitudeFirst");
  expect(new URL((await asked).url()).searchParams.get("layer")).toBe(cafes);
  await expect(row.getByLabel("Order")).toHaveValue("longitudeFirst");
});

// 347: a phone that lists no keys to pick has Styling say where they are picked.
test("a phone that alone places the points is named on Styling", async ({ page, request }) => {
  await phone(request, "place-on-phone");
  const row = await openStyling(page);
  await expect(row).toContainText("Nothing places its points yet.");
  await expect(row.getByRole("slider", { name: "Opacity" })).toHaveCount(0);
  await expect(row.getByLabel("Latitude", { exact: true })).toHaveCount(0);
});
