import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function edit(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
}

async function sharing(page) {
  await edit(page);
  await page.locator("#editTab-sharing").click();
  return page.locator("#mapICloud");
}

async function layerData(page) {
  await edit(page);
  const row = page.locator("#editBody [data-layer]").first();
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Data");
  return row;
}

// 408: the map's switch says what it does and moves at once, without asking.
test("Edit map takes the map off iCloud and puts it back", async ({ page, request }) => {
  await phone(request, "icloud");
  const card = await sharing(page);
  const toggle = card.getByRole("switch", { name: "Carried by iCloud" });
  await expect(toggle).toBeChecked();
  await expect(card.getByText("On your other devices too. Off removes it from them")).toBeVisible();
  await card.locator(".switch").click();
  await expect(card.getByText("On this device only")).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await card.locator(".switch").click();
  await expect(toggle).toBeChecked();
  const sent = await phone(request, "icloud-edits");
  expect(sent.map((one) => one.iCloud)).toEqual(["0", "1"]);
});

// 408: a shared map is always carried, and Maps off leaves a line with no switch.
test("a shared map and Maps off are only said", async ({ page, request }) => {
  await phone(request, "icloud", { shared: "1" });
  let card = await sharing(page);
  await expect(card.getByText("A shared map is always in iCloud")).toBeVisible();
  await expect(card.getByRole("switch")).toHaveCount(0);
  await phone(request, "icloud", { off: "maps" });
  card = await sharing(page);
  await expect(card.getByText("Switch Maps on under iCloud to carry this one")).toBeVisible();
  await expect(card.getByRole("switch")).toHaveCount(0);
});

// 408: a phone that says nothing of iCloud shows neither switch.
test("an older phone shows nothing of iCloud", async ({ page }) => {
  await expect(await sharing(page)).toHaveCount(0);
  await page.locator("#editTab-layers").click();
  const row = page.locator("#editBody [data-layer]").first();
  await row.getByRole("button", { name: "Options" }).click();
  await expect(row.locator("[data-options]")).toBeVisible();
  const data = row.getByRole("tab", { name: "Data", exact: true });
  if (await data.count()) await data.click();
  await expect(row.getByRole("switch", { name: "Sync its data with iCloud" })).toHaveCount(0);
});

// 408: Edit layer's switch is sent with its layer and read again.
test("Edit layer switches the layer's data sync", async ({ page, request }) => {
  await phone(request, "icloud");
  const row = await layerData(page);
  await expect(row.getByText("3 MB on this device, not in iCloud yet")).toBeVisible();
  const toggle = row.getByRole("switch", { name: "Sync its data with iCloud" });
  await expect(toggle).toBeChecked();
  await row.locator(".row", { hasText: "Sync its data with iCloud" }).locator(".switch").click();
  await expect.poll(async () => (await phone(request, "icloud-edits")).length).toBe(1);
  await expect(toggle).not.toBeChecked();
  const [sent] = await phone(request, "icloud-edits");
  expect(sent.dataSync).toBe("0");
  expect(sent.layer).toBeTruthy();
});

// 408: with Map data off the switch is shown but cannot move.
test("Map data off locks the layer's switch and says why", async ({ page, request }) => {
  await phone(request, "icloud", { off: "data" });
  const row = await layerData(page);
  await expect(row.getByRole("switch", { name: "Sync its data with iCloud" })).toBeDisabled();
  await expect(row.getByText("Map data is not one of the parts iCloud carries yet.")).toBeVisible();
});
