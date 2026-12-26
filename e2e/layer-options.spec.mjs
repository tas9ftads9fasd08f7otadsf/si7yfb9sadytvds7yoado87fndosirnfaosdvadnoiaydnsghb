import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "ski-and-rail");
});

async function openOptions(page, layerName, part = "Styling") {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator(`input[value='${layerName}']`) });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, part);
  return row;
}

const sent = (page) =>
  page
    .waitForRequest((request) => request.url().includes("/edit?"))
    .then((request) => Object.fromEntries(new URL(request.url()).searchParams));

// 2960: only a layer with Edit layer panels shows them; 94 every row opens its own settings.
test("only the layers with panels offer Options", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await expect(page.locator("#editBody .layer-item")).toHaveCount(4);
  await expect(page.locator("#editBody .layer-item .settings")).toHaveCount(4);
  const trails = page.locator("#editBody .layer-item", { has: page.locator("input[value='Trails']") });
  await trails.getByRole("button", { name: "Options Trails" }).click();
  await expect(trails.getByRole("button", { name: "Delete layer" })).toBeVisible();
  // 301 General holds the icon and its colours, so it has a panel, but none of Styling's cards
  await expect(trails.getByRole("group", { name: "Icon", exact: true })).toBeVisible();
  await expect(trails.getByRole("slider", { name: "Opacity" })).toHaveCount(0);
  const rail = page.locator("#editBody .layer-item", { has: page.locator("input[value='Railways']") });
  await rail.getByRole("button", { name: "Options Railways" }).click();
  // 289 the options stand on Styling, the moves and Delete on General
  await expect(rail.getByRole("switch", { name: "Marks on the track" })).toHaveCount(0);
  await layerPart(rail, "Styling");
  await expect(rail.getByRole("switch", { name: "Marks on the track" })).toBeVisible();
});

// 2960: a ski kind switched off is written into every style, and the switch reads it back.
test("a ski kind is switched off in every style", async ({ page }) => {
  await openOptions(page, "Ski & winter");
  const panel = page.locator("[data-options='6F1E2A10-0000-4000-8000-0000000000F1']");
  await expect(panel).toContainText("Pistes, lifts and trails");
  const lifts = panel.getByRole("switch", { name: "Lifts" });
  await expect(lifts).toBeChecked();

  const asked = sent(page);
  await lifts.click();
  expect(await asked).toMatchObject({ kindFamily: "ski", kind: "lift", shown: "0" });
  await expect(panel.getByRole("switch", { name: "Lifts" })).not.toBeChecked();
});

// 2960: each style keeps its own railway look; the track marks go in every style at once.
test("the railways look is picked per style and the marks for all", async ({ page }) => {
  await openOptions(page, "Railways");
  const panel = page.locator("[data-options='6F1E2A10-0000-4000-8000-0000000000F2']");
  const winter = panel.getByRole("combobox", { name: "Winter" });
  await expect(winter).toHaveValue("standard");

  let asked = sent(page);
  await winter.selectOption("maxSpeed");
  expect(await asked).toMatchObject({ railVariant: "maxSpeed", railStyle: "6F1E2A10-0000-4000-8000-0000000000B2" });
  await expect(panel.getByRole("combobox", { name: "Winter" })).toHaveValue("maxSpeed");
  await expect(panel.getByRole("combobox", { name: "Summer" })).toHaveValue("standard");

  asked = sent(page);
  await panel.getByRole("switch", { name: "Marks on the track" }).click();
  expect((await asked).railMarks).toBe("0");
  await expect(panel.getByRole("switch", { name: "Marks on the track" })).not.toBeChecked();
});

// 2962: a layer's light or dark, colour, switches and label language, sent with the layer.
test("a layer's look is set from its Options", async ({ page }) => {
  await openOptions(page, "Ski & winter");
  const panel = page.locator("[data-options='6F1E2A10-0000-4000-8000-0000000000F1']");
  const layer = "6F1E2A10-0000-4000-8000-0000000000F1";

  // 3725 light or dark is one row, shut until asked, opening to its three cards
  const appearance = panel.getByRole("button", { name: /Appearance/ });
  await expect(appearance).toHaveAttribute("aria-expanded", "false");
  await expect(panel.locator("[data-appearance-card]")).toHaveCount(0);
  await appearance.click();
  await expect(panel.locator("[data-appearance-card]")).toHaveCount(3);
  let asked = sent(page);
  await panel.locator("[data-appearance-card=dark]").click();
  expect(await asked).toMatchObject({ layer, appearance: "dark" });
  await expect(panel.locator("[data-appearance-card=dark]")).toHaveAttribute("aria-pressed", "true");
  await expect(appearance).toContainText("Dark");

  asked = sent(page);
  await panel.locator("[data-hex='#2E9E5B']").click();
  expect(await asked).toMatchObject({ layer, tint: "#2E9E5B" });
  await expect(panel.locator("[data-hex='#2E9E5B']")).toHaveAttribute("aria-pressed", "true");

  asked = sent(page);
  await panel.getByRole("switch", { name: "Icons along its roads and paths" }).click();
  expect(await asked).toMatchObject({ layer, routeIcons: "0" });

  asked = sent(page);
  await panel.getByRole("combobox", { name: "Labels" }).selectOption("local");
  expect(await asked).toMatchObject({ layer, labelLanguage: "local" });
  await expect(panel.getByRole("combobox", { name: "Labels" })).toHaveValue("local");
});

// 273: a tile layer's Shown at zooms is set from its Options, both ends sent as from-to
test("a tile layer's zooms are set from its Options", async ({ page, request }) => {
  await phone(request, "tile-layer");
  await openOptions(page, "BEV");
  const layer = "6F1E2A10-0000-4000-8000-0000000000F3";
  const panel = page.locator(`[data-options='${layer}']`);
  await expect(panel).toContainText("Shown at zooms");
  await expect(panel.getByRole("combobox", { name: "Smallest zoom" })).toHaveValue("0");

  let asked = sent(page);
  await panel.getByRole("combobox", { name: "Smallest zoom" }).selectOption("12");
  expect(await asked).toMatchObject({ layer, zooms: "12-22" });
  await expect(panel.getByRole("combobox", { name: "Smallest zoom" })).toHaveValue("12");

  asked = sent(page);
  await panel.getByRole("combobox", { name: "Biggest zoom" }).selectOption("16");
  expect(await asked).toMatchObject({ layer, zooms: "12-16" });
  await expect(panel.getByRole("combobox", { name: "Biggest zoom" })).toHaveValue("16");
});

// 280 LMK-004C: a tile layer's Shown in is set from its Options, the codes sent joined, none for everywhere
test("a tile layer's countries are set from its Options", async ({ page, request }) => {
  await phone(request, "tile-layer");
  await openOptions(page, "BEV");
  const layer = "6F1E2A10-0000-4000-8000-0000000000F3";
  const panel = page.locator(`[data-options='${layer}']`);
  await expect(panel).toContainText("Shown in");
  await expect(panel.getByRole("switch")).toHaveCount(0);
  const search = panel.getByRole("searchbox", { name: "Search countries" });

  let asked = sent(page);
  await search.fill("swi");
  await panel.getByRole("switch", { name: "Switzerland" }).click();
  expect(await asked).toMatchObject({ layer, countries: "CH" });
  await search.fill("aus");
  asked = sent(page);
  await panel.getByRole("switch", { name: "Austria" }).click();
  expect(await asked).toMatchObject({ layer, countries: "AT,CH" });
  await search.fill("");
  await expect(panel.getByRole("switch", { name: "Switzerland" })).toBeChecked();
  await expect(panel.getByRole("switch", { name: "Austria" })).toBeChecked();

  asked = sent(page);
  await panel.getByRole("switch", { name: "Austria" }).click();
  expect(await asked).toMatchObject({ layer, countries: "CH" });
  asked = sent(page);
  await panel.getByRole("switch", { name: "Switzerland" }).click();
  expect(await asked).toMatchObject({ layer, countries: "" });
  await expect(panel.getByRole("switch")).toHaveCount(0);
});

// 391 bug: a second country picked while the phone was still answering brought the first back
test("two quick countries are both switched off on a slow phone", async ({ page, request }) => {
  await phone(request, "tile-layer");
  await openOptions(page, "BEV");
  const panel = page.locator("[data-options='6F1E2A10-0000-4000-8000-0000000000F3']");
  const search = panel.getByRole("searchbox", { name: "Search countries" });
  for (const name of ["Switzerland", "Austria"]) {
    await search.fill(name);
    await panel.getByRole("switch", { name }).click();
    await expect(panel.getByRole("switch", { name })).toBeChecked();
  }
  await search.fill("");
  await expect(panel.getByRole("switch")).toHaveCount(2);

  const lists = [];
  await page.route("**/edit?**", async (route) => {
    lists.push(new URL(route.request().url()).searchParams.get("countries"));
    await new Promise((done) => setTimeout(done, 500));
    await route.continue();
  });
  await panel.getByRole("switch", { name: "Austria" }).click();
  await panel.getByRole("switch", { name: "Switzerland" }).click();
  await expect.poll(() => lists).toEqual(["CH", ""]);
  await expect(panel.getByRole("switch")).toHaveCount(0);
});
