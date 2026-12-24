import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const bulletin = "6F1E2A10-0000-4000-8000-0000000000AC";
const buses = "6F1E2A10-0000-4000-8000-0000000000B7";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function openData(page, layer) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator(`#editBody [data-layer='${layer}']`);
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Data");
  return page.locator(`[data-options='${layer}']`);
}

const ticked = (panel) =>
  panel.getByRole("group", { name: "Continents" }).locator("[aria-pressed=true]").allTextContents();

// 343: none chosen is every continent; the summary follows, and the last tick stays.
test("the avalanche layer's continents are ticked, down to the last one", async ({ page, request }) => {
  await phone(request, "avalanche-layer");
  const panel = await openData(page, bulletin);
  expect(await ticked(panel)).toEqual(["Europe", "Asia", "North America"]);
  await expect(panel.getByText("Europe, Asia, North America · 7 MB")).toBeVisible();
  await panel.getByRole("button", { name: "Asia", exact: true }).click();
  await expect(panel.getByText("Europe, North America · 6 MB")).toBeVisible();
  await panel.getByRole("button", { name: "North America" }).click();
  await expect(panel.getByText("Europe · 4 MB")).toBeVisible();
  await panel.getByRole("button", { name: "Europe" }).click();
  await expect.poll(async () => (await phone(request, "continent-edits")).length).toBe(3);
  await expect(panel.getByText("Europe · 4 MB")).toBeVisible();
  expect(await ticked(panel)).toEqual(["Europe"]);
  await panel.getByRole("button", { name: "Asia", exact: true }).click();
  await expect(panel.getByText("Europe, Asia · 5 MB")).toBeVisible();
  const sent = await phone(request, "continent-edits");
  expect(sent.map((one) => [one.layer, one.avalancheContinent, one.ticked])).toEqual([
    [bulletin, "asia", "0"],
    [bulletin, "north-america", "0"],
    [bulletin, "europe", "0"],
    [bulletin, "asia", "1"],
  ]);
});

// 343: a phone that cannot read the index says so; opened again once online, the ticks are there.
test("a phone that could not read the continents says so", async ({ page, request }) => {
  await phone(request, "avalanche-layer", { unread: "1" });
  const panel = await openData(page, bulletin);
  await expect(panel.getByText("The continents could not be read. Try again when online.")).toBeVisible();
  await expect(panel.getByRole("group", { name: "Continents" })).toHaveCount(0);
  await phone(request, "avalanche-layer");
  expect(await ticked(await openData(page, bulletin))).toHaveLength(3);
});

// 343: the index can go between the listing and a tick; the refusal is said and nothing moves.
test("a tick the phone refuses is said and changes nothing", async ({ page, request }) => {
  await phone(request, "avalanche-layer");
  const panel = await openData(page, bulletin);
  await phone(request, "avalanche-layer", { unread: "1" });
  await panel.getByRole("button", { name: "Asia", exact: true }).click();
  await expect(page.getByText("The continents could not be read. Try again when online.").first()).toBeVisible();
  expect(await phone(request, "continent-edits")).toEqual([]);
});

// 343: any other API layer, and every layer of an older phone, lists none.
test("another API layer offers no continents", async ({ page, request }) => {
  await phone(request, "api-points");
  const panel = await openData(page, buses);
  await expect(panel.getByLabel("Asks again")).toBeVisible();
  await expect(panel.getByRole("group", { name: "Continents" })).toHaveCount(0);
});
