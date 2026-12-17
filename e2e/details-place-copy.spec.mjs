import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const layer = "6F1E2A10-0000-4000-8000-0000000000A5";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "laid-out-layer");
  await phone(request, "details-place-copy");
});

const sent = (page) =>
  page
    .waitForRequest((request) => request.url().includes("/edit?"))
    .then((request) => Object.fromEntries(new URL(request.url()).searchParams));

async function openLayout(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator("input[value='Trams']") });
  await row.getByRole("button", { name: "Options" }).click();
  // 304 the Details row stands on Styling
  await layerPart(row, "Details");
  await page.locator(`[data-options='${layer}'] [data-layer-details]`).click();
  await page.locator("#details .layout-pane").waitFor();
  return page.locator("#details");
}

// 288 the page adds a place card as the app's Add content does, then sets its keys and Closes soon
test("a place card is added and its keys and Closes soon are set", async ({ page }) => {
  const panel = await openLayout(page);
  await panel.locator("[data-section='0'] .add-content-toggle").click();
  await panel.getByRole("combobox", { name: "Add content" }).selectOption("placeCard");
  let asked = sent(page);
  await panel.locator(".add-content").getByRole("button", { name: "Add content" }).click();
  expect(await asked).toMatchObject({ layer, details: "add", kind: "placeCard", section: "0", place: "2" });
  await expect(panel.locator("[data-block='placeCard']")).toHaveCount(1);

  await panel.locator("[data-block='placeCard'] .part-card").click();
  const fields = panel.locator(".settings-pane .place-fields");
  await expect(fields.locator("[data-part]")).toHaveCount(9);
  await expect(fields.getByRole("combobox", { name: "Kind" })).toHaveValue("{amenity}");

  // 306 the phone's answer to the first send is held, so the page has not re-read when the second goes
  let release = () => {};
  const held = new Promise((resolve) => (release = resolve));
  await page.route("**/edit?*", async (route) => {
    await held;
    await route.continue();
  });
  const asks = [];
  page.on("request", (request) => {
    if (request.url().includes("/edit?")) asks.push(Object.fromEntries(new URL(request.url()).searchParams));
  });
  await fields.getByRole("combobox", { name: "Rating" }).fill("{stars}");
  await fields.getByRole("combobox", { name: "Rating" }).press("Enter");
  await expect.poll(() => asks.length).toBe(1);
  expect(asks[0]).toMatchObject({ details: "placeCard", section: "0", block: "2" });
  expect(JSON.parse(asks[0].card)).toMatchObject({ kindKey: "amenity", ratingKey: "stars" });
  await expect(fields.getByRole("combobox", { name: "Rating" })).toHaveValue("{stars}");

  await fields.getByRole("spinbutton", { name: "Closes soon" }).fill("45");
  await fields.getByRole("spinbutton", { name: "Closes soon" }).press("Enter");
  await expect.poll(() => asks.length).toBe(2);
  expect(JSON.parse(asks[1].card)).toMatchObject({ kindKey: "amenity", ratingKey: "stars", closesSoonMinutes: 45 });
  release();
});

// 288 3478 the layout goes to the map's other layers from the same source after a second tap
test("Copy lays the other layers out after a second tap and says so", async ({ page, request }) => {
  const panel = await openLayout(page);
  const copy = panel.locator("[data-part='copy']");
  await copy.getByRole("button", { name: "Copy Details to 2 other layers" }).click();
  expect(await phone(request, "details-copied")).toBe(0);
  const asked = sent(page);
  await copy.getByRole("button", { name: "Tap again to lay out 2 layers like this" }).click();
  expect(await asked).toMatchObject({ layer, details: "copy" });
  await expect(copy).toContainText("The map's 2 other layers from the same source show this now.");
  expect(await phone(request, "details-copied")).toBe(1);
});
