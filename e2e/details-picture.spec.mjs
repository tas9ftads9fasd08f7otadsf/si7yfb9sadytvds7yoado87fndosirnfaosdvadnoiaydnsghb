import { test, expect } from "@playwright/test";
import { openViewer, phone, reset, layerPart } from "./phone.mjs";

const layer = "6F1E2A10-0000-4000-8000-0000000000A6";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "picture-layer");
});

const sent = (page) =>
  page
    .waitForRequest((request) => request.url().includes("/edit?"))
    .then((request) => Object.fromEntries(new URL(request.url()).searchParams));

async function openLayout(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator("input[value='Stops']") });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Styling");
  await page.locator(`[data-options='${layer}'] [data-layer-details]`).click();
  await page.locator("#details .layout-pane").waitFor();
  return page.locator("#details");
}

const pickBlock = async (panel, handle) => {
  await panel.locator(`.layout-pane .layout-item[data-handle='${handle}'] .part-card`).click();
  await panel.locator(`.settings-pane .layout-block[data-handle='${handle}']`).waitFor();
  return panel.locator(`.settings-pane .layout-block[data-handle='${handle}']`);
};

// 260 Picture from Layer asset: one asset of the layer, picked by its tile.
test("a picture block takes one of the layer's assets, and its look", async ({ page }) => {
  const panel = await openLayout(page);
  const block = await pickBlock(panel, "p1");
  await expect(block.getByRole("combobox", { name: "Picture from" })).toHaveValue("asset");
  const tiles = block.getByRole("group", { name: "Asset" });
  await expect(tiles.getByRole("button", { name: "tram" })).toHaveAttribute("aria-pressed", "true");
  await expect(tiles.locator("[data-src]").first()).toHaveAttribute("data-src", /\/assets\/tram\/file\?layer=/);

  let asked = sent(page);
  await tiles.getByRole("button", { name: "bus" }).click();
  expect(await asked).toMatchObject({
    layer,
    details: "picture",
    section: "0",
    block: "0",
    was: "p1",
    source: "asset",
    asset: "bus",
    look: "wide",
  });
  await expect(tiles.getByRole("button", { name: "bus" })).toHaveAttribute("aria-pressed", "true");

  asked = sent(page);
  await block.getByRole("combobox", { name: "Look" }).selectOption("icon");
  expect(await asked).toMatchObject({ source: "asset", asset: "bus", look: "icon" });
  await expect(block.getByRole("combobox", { name: "Look" })).toHaveValue("icon");
  // the link is not read once a picture is chosen from an asset
  await expect(block.getByRole("textbox", { name: "Link" })).toHaveCount(0);
});

// 260 By value: a key's value picks an asset, Anything else takes the rest, each point says what it shows.
test("a picture block is picked by a key's value", async ({ page }) => {
  const panel = await openLayout(page);
  const block = await pickBlock(panel, "p2");
  await expect(block.getByRole("combobox", { name: "Picture from" })).toHaveValue("byValue");
  const picks = block.getByRole("list", { name: "Each point" });
  await expect(picks.locator("li").nth(0)).toContainText("Line 4");
  await expect(picks.locator("li").nth(0)).toContainText("tram");
  await expect(picks.locator("li").nth(1)).toContainText("bus");

  let asked = sent(page);
  await block.getByRole("textbox", { name: "Value to match" }).fill("boat");
  await block.getByRole("combobox", { name: "Asset", exact: true }).selectOption("logo-arriva");
  await block.getByRole("button", { name: "Add value" }).click();
  const added = await asked;
  expect(added).toMatchObject({
    details: "picture",
    was: "p2",
    source: "byValue",
    key: "type",
    otherwise: "bus",
    look: "icon",
  });
  expect(JSON.parse(added.map)).toEqual({ tram: "tram", bus: "bus", boat: "logo-arriva" });
  await expect(picks.locator("li").nth(1)).toContainText("logo-arriva");

  asked = sent(page);
  await block.getByRole("combobox", { name: "Anything else" }).selectOption("");
  expect((await asked).otherwise).toBe("");
  await block.getByRole("button", { name: "Remove value boat" }).click();
  await expect(picks.locator("li").nth(1)).toContainText("No picture");
});

// 260 From data keeps today's link, with an asset for when it does not load.
test("a picture from data keeps its link and an asset for when it fails", async ({ page }) => {
  const panel = await openLayout(page);
  const block = await pickBlock(panel, "p1");
  let asked = sent(page);
  await block.getByRole("combobox", { name: "Picture from" }).selectOption("fromData");
  expect(await asked).toMatchObject({ source: "fromData", otherwise: "" });
  await expect(block.getByRole("textbox", { name: "Link" })).toHaveValue("{photo_url}");

  asked = sent(page);
  await block.getByRole("combobox", { name: "When it does not load" }).selectOption("bus");
  expect(await asked).toMatchObject({ source: "fromData", otherwise: "bus" });
  await expect(block.getByRole("combobox", { name: "When it does not load" })).toHaveValue("bus");
});

// 260 a new picture is added into the layer from the chooser, and chosen at once.
test("a picture added from the chooser lands in the layer and is chosen", async ({ page, request }) => {
  const panel = await openLayout(page);
  const block = await pickBlock(panel, "p1");
  const asked = sent(page);
  await block
    .locator("[data-add-picture-file]")
    .setInputFiles({ name: "Ferry Boat.png", mimeType: "image/png", buffer: PNG });
  expect(await asked).toMatchObject({ details: "picture", source: "asset", asset: "ferry-boat" });
  await expect(block.getByRole("group", { name: "Asset" }).getByRole("button", { name: "ferry-boat" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const calls = await (await request.get("/__test/asset-calls")).json();
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({
    method: "POST",
    query: { layer, name: "ferry-boat" },
    type: "image/png",
    bytes: PNG.length,
  });
});

// 260 a file the phone would refuse is refused before it is sent
test("a picture of another type is refused with the phone's words", async ({ page, request }) => {
  const panel = await openLayout(page);
  const block = await pickBlock(panel, "p1");
  await block.locator("[data-add-picture-file]").setInputFiles({ name: "a.gif", mimeType: "image/gif", buffer: PNG });
  await expect(page.locator("#notice")).toContainText("Only PNG, SVG or JPG pictures");
  expect(await (await request.get("/__test/asset-calls")).json()).toEqual([]);
});

// 287 TestFlight AJsB: the header wears one of the layer's pictures, named by a point's key
test("the Details header takes one of the layer's pictures, named by a key", async ({ page }) => {
  const panel = await openLayout(page);
  const header = panel.locator("[data-part='header']");
  let asked = sent(page);
  await header.getByRole("combobox", { name: "Header Icon" }).selectOption("picture");
  expect(await asked).toMatchObject({ layer, details: "header", symbol: "asset:tram" });
  await expect(header.getByRole("group", { name: "Asset" }).getByRole("button", { name: "tram" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  asked = sent(page);
  await header.getByRole("textbox", { name: "Header Name" }).fill("stop-{type}");
  await header.getByRole("textbox", { name: "Header Name" }).press("Enter");
  expect(await asked).toMatchObject({ details: "header", symbol: "asset:stop-{type}" });
  asked = sent(page);
  await header.getByRole("combobox", { name: "Header Icon" }).selectOption("icon");
  expect(await asked).toMatchObject({ details: "header", symbol: "" });
  await expect(header.getByRole("group", { name: "Header Icon" })).toBeVisible();
});
