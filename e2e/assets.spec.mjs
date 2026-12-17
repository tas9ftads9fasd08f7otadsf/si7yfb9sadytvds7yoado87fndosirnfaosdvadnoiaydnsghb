import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const layer = "6F1E2A10-0000-4000-8000-0000000000A6";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "picture-layer");
});

async function openAssets(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator("input[value='Stops']") });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Details");
  // 260 the Data row says how many pictures and how many are not used
  const open = page.locator(`[data-options='${layer}'] [data-layer-assets]`);
  await expect(open).toContainText("4 pictures · 2 not used");
  await open.click();
  await page.locator("#assets .asset-grid").waitFor();
  return page.locator("#assets");
}

const card = (panel, name) => panel.locator(`.asset-card[data-asset='${name}']`);
// the list is read on opening, so only the changes are counted
const calls = async (request) =>
  (await (await request.get("/__test/asset-calls")).json()).filter((call) => call.method !== "GET");

// 260 A2: the grid names each picture and how often it is used; the filters cut it down.
test("the assets grid shows each picture with its uses, and filters", async ({ page }) => {
  const panel = await openAssets(page);
  await expect(panel.locator(".asset-card")).toHaveCount(4);
  await expect(card(panel, "tram")).toContainText("Used 2×");
  await expect(card(panel, "bus")).toContainText("Used 1×");
  await expect(card(panel, "spare")).toContainText("Not used");
  await expect(card(panel, "tram").locator("[data-src]")).toHaveAttribute("data-src", /\/assets\/tram\/file\?layer=/);
  await expect(card(panel, "logo-arriva").locator("[data-src]")).toHaveAttribute(
    "data-src",
    "https://example.org/img/arriva.png",
  );
  await expect(panel.locator("[data-totals]")).toHaveText("4 pictures · 2 not used");

  const shown = () => panel.locator(".asset-card").evaluateAll((cards) => cards.map((one) => one.dataset.asset));
  await panel.getByRole("button", { name: "Files", exact: true }).click();
  expect(await shown()).toEqual(["tram", "bus", "spare"]);
  await panel.getByRole("button", { name: "Links", exact: true }).click();
  expect(await shown()).toEqual(["logo-arriva"]);
  await panel.getByRole("button", { name: "Not used", exact: true }).click();
  expect(await shown()).toEqual(["logo-arriva", "spare"]);
  await panel.getByRole("button", { name: "All", exact: true }).click();
  expect(await shown()).toHaveLength(4);
});

// 260 add pictures from a file, with the size and type the phone takes
test("a picture is added from a file, and a wrong one is refused", async ({ page, request }) => {
  const panel = await openAssets(page);
  await panel
    .locator("[data-add-picture-file]")
    .setInputFiles({ name: "Tram Stop.PNG", mimeType: "image/png", buffer: PNG });
  await expect(card(panel, "tram-stop")).toBeVisible();
  await expect(panel.locator("[data-totals]")).toHaveText("5 pictures · 3 not used");
  await expect(panel.locator(".one-asset")).toHaveAttribute("data-asset", "tram-stop");
  expect(await calls(request)).toMatchObject([
    { method: "POST", query: { layer, name: "tram-stop" }, type: "image/png", bytes: PNG.length },
  ]);

  await panel.locator("[data-add-picture-file]").setInputFiles({ name: "a.gif", mimeType: "image/gif", buffer: PNG });
  await expect(page.locator("#notice")).toContainText("Only PNG, SVG or JPG pictures");
  await panel.locator("[data-add-picture-file]").setInputFiles({
    name: "big.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(2 * 1024 * 1024 + 1),
  });
  await expect(page.locator("#notice")).toContainText("up to 2 MB");
  expect(await calls(request)).toHaveLength(1);
});

// 260 a link to a picture: https, named from its path, with {keys} allowed and kept offline only without them
test("a picture is added from a link", async ({ page, request }) => {
  const panel = await openAssets(page);
  const link = panel.getByRole("textbox", { name: "Link to a picture" });
  await link.fill("http://example.org/a.png");
  await panel.getByRole("button", { name: "Link to a picture" }).click();
  await expect(page.locator("#notice")).toContainText("starts with https://");
  expect(await calls(request)).toEqual([]);

  await link.fill("https://example.org/stops/{stop_id}.jpg");
  await expect(panel.getByRole("checkbox", { name: "Keep offline" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Link to a picture" }).click();
  await expect(card(panel, "stop-id")).toBeVisible();

  await link.fill("https://example.org/img/Arriva%20Bus.png");
  await panel.getByRole("checkbox", { name: "Keep offline" }).check();
  await panel.getByRole("button", { name: "Link to a picture" }).click();
  await expect(card(panel, "arriva-bus")).toBeVisible();
  const made = await calls(request);
  expect(made[0].query).toMatchObject({ name: "stop-id", url: "https://example.org/stops/{stop_id}.jpg" });
  expect(made[0].query.offline).toBeUndefined();
  expect(made[1].query).toMatchObject({ name: "arriva-bus", offline: "1" });
  await panel.getByRole("button", { name: "Links", exact: true }).click();
  await expect(panel.locator(".asset-card")).toHaveCount(3);
});

// 260 A3: one picture: its reference, where it is used, then rename, duplicate, replace and delete
test("one picture is renamed, duplicated, replaced and deleted, its uses following", async ({ page, request }) => {
  const panel = await openAssets(page);
  await card(panel, "tram").click();
  const one = panel.locator(".one-asset");
  await expect(one).toHaveAttribute("data-asset", "tram");
  await expect(one.getByText("asset:tram")).toBeVisible();
  await expect(one.locator(".used-in li")).toHaveText(["Stop · Picture", "Stop · Picture"]);
  await expect(one).toContainText("6144 bytes · 96×96");

  // a name the format does not allow never reaches the phone
  const name = one.getByRole("textbox", { name: "Name" });
  await name.fill("Tram 2");
  await name.press("Enter");
  await expect(page.locator("#notice")).toContainText("a-z, 0-9 and dashes");
  expect(await calls(request)).toEqual([]);

  await name.fill("tram-old");
  await name.press("Enter");
  await expect(panel.locator(".one-asset")).toHaveAttribute("data-asset", "tram-old");
  await expect(card(panel, "tram-old")).toContainText("Used 2×");
  await expect(card(panel, "tram")).toHaveCount(0);

  // Replace keeps the name and every use of it
  await panel
    .locator("[data-replace-file]")
    .setInputFiles({ name: "new.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
  await expect.poll(async () => (await calls(request)).map((call) => call.method)).toEqual(["POST", "PUT"]);
  expect((await calls(request))[1]).toMatchObject({ path: /assets\/tram-old$/, type: "image/svg+xml" });
  await expect(card(panel, "tram-old")).toContainText("Used 2×");

  await panel.getByRole("button", { name: "Duplicate" }).click();
  await expect(card(panel, "tram-old-copy")).toContainText("Not used");
  expect((await calls(request)).at(-1).query).toMatchObject({ name: "tram-old-copy", copyOf: "tram-old" });

  // deleting leaves the use an empty frame, not a stale name
  await card(panel, "tram-old").click();
  await panel.getByRole("button", { name: "Delete" }).click();
  await expect(card(panel, "tram-old")).toHaveCount(0);
  await expect(panel.getByText("Pick a picture")).toBeVisible();
  expect((await calls(request)).at(-1)).toMatchObject({ method: "DELETE", path: /assets\/tram-old$/ });
  await expect(card(panel, "bus")).toContainText("Used 1×");
});

// 260 a rename reaches the Picture block that reads the asset, and a delete empties it
test("the Details layout follows a rename and a delete", async ({ page }) => {
  const panel = await openAssets(page);
  await card(panel, "bus").click();
  const name = panel.getByRole("textbox", { name: "Name" });
  await name.fill("bus-new");
  await name.press("Enter");
  await expect(card(panel, "bus-new")).toContainText("Used 1×");
  await panel.getByRole("button", { name: "Delete" }).click();
  await expect(card(panel, "bus-new")).toHaveCount(0);
  await expect(page.locator("#assets .totals")).toHaveText("3 pictures · 2 not used");

  await panel.locator("#assetsDone").click();
  await layerPart(page.locator(`#editBody [data-layer='${layer}']`), "Details");
  await page.locator(`[data-options='${layer}'] [data-layer-details]`).click();
  await page.locator("#details .layout-pane").waitFor();
  await page.locator("#details .layout-pane .layout-item[data-handle='p2'] .part-card").click();
  const block = page.locator("#details .settings-pane .layout-block[data-handle='p2']");
  // the By value entry that named the asset is gone, and Anything else with it
  await expect(block.locator(".layout-row[data-value='bus']")).toHaveCount(0);
  await expect(block.locator(".layout-row[data-value='tram']")).toBeVisible();
  await expect(block.getByRole("combobox", { name: "Anything else" })).toHaveValue("");
});

// 260 the Assets screen has an address of its own
test("the assets screen opens at its address and goes back to Edit map", async ({ page }) => {
  const panel = await openAssets(page);
  await expect(page).toHaveURL(/\/layers\/[^/]+\/assets(#.*)?$/);
  await panel.locator("#assetsBack").click();
  await expect(page.locator("#editBody")).toBeVisible();
});

// 260 a layer the phone keeps no pictures for has no Assets row
test("a layer without assets offers no Assets row", async ({ page, request }) => {
  await phone(request, "laid-out-layer");
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator("input[value='Trams']") });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Details");
  await page.locator("[data-options='6F1E2A10-0000-4000-8000-0000000000A5'] [data-layer-details]").waitFor();
  await expect(page.locator("[data-layer-assets]")).toHaveCount(0);
});
