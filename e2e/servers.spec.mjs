import { test, expect } from "@playwright/test";
import { addFrom, openViewer, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function openServers(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, "server");
  await expect(page.locator("[data-server]")).toHaveCount(2);
}

// 2966: the phone's servers as its list walks them: folders and services named, unread ones said.
test("the phone's saved servers are listed with what they publish", async ({ page }) => {
  await openServers(page);
  const zbgis = page.locator("[data-server='0D5E1F00-0000-4000-8000-000000000002']");
  await expect(zbgis).toContainText("Esri / ArcGIS · 3 services");
  await expect(zbgis.locator("button[data-layer]")).toHaveCount(3);
  await expect(zbgis).toContainText("Not read yet — open it under Servers.");
  await expect(page.locator("#addServerLayers")).toBeDisabled();
});

// 2966: ticked layers go in the order they were ticked, named as the server names them.
test("ticked server layers are added in the order they were ticked", async ({ page }) => {
  await openServers(page);
  const zbgis = page.locator("[data-server='0D5E1F00-0000-4000-8000-000000000002']");
  await zbgis.getByRole("button", { name: /Orthophoto/ }).click();
  await zbgis.getByRole("button", { name: /Parcels E/ }).click();
  await expect(zbgis.getByRole("button", { name: /Orthophoto/ })).toHaveAttribute("aria-pressed", "true");
  const asked = page.waitForRequest((request) => request.url().includes("/add-server-layers?"));
  await page.locator("#addServerLayers").click();
  const picks = JSON.parse(new URL((await asked).url()).searchParams.get("picks"));
  expect(picks.map((pick) => pick.service)).toEqual([
    "https://zbgis.test/Ortho/ImageServer",
    "https://zbgis.test/Base/Parcels/MapServer",
  ]);
  await expect(page.locator("#editBody input[value='Orthophoto']")).toHaveCount(1);
  await expect(page.locator("#editBody input[value='Parcels E']")).toHaveCount(1);
});

// 180: as the app's Servers page: a card per server folding its rows, ticks counted at the foot.
test("a server's card folds, and a tick is counted beside Add", async ({ page }) => {
  await openServers(page);
  const zbgis = page.locator("[data-server='0D5E1F00-0000-4000-8000-000000000002']");
  const head = zbgis.locator(".server-head");
  await expect(head).toHaveAttribute("aria-expanded", "true");
  await zbgis.getByRole("button", { name: /Orthophoto/ }).click();
  await expect(page.locator("#serverTicked")).not.toHaveText("Nothing selected");
  await expect(page.locator("#addServerLayers")).toBeEnabled();
  await page.locator("#addLayerDialog").screenshot({ path: "test-results/servers-part.png" });
  await head.click();
  await expect(zbgis.locator("button[data-layer]")).toHaveCount(0);
  await page.locator("#serverSearch").fill("Orthophoto");
  await expect(zbgis.locator("button[data-layer]")).toHaveCount(1);
});

// 182: a ticked layer's sliders open its own page, as the app's; Add sends that layer alone, tuned.
test("a ticked layer is tuned on its own page and added as tuned", async ({ page }) => {
  await openServers(page);
  const zbgis = page.locator("[data-server='0D5E1F00-0000-4000-8000-000000000002']");
  await zbgis.getByRole("button", { name: /Parcels C/ }).click();
  await zbgis.getByRole("button", { name: "Adjust before adding" }).click();
  const layerPage = page.locator(".server-layer-page");
  await expect(layerPage).toContainText("ZBGIS › Parcels C");
  await expect(page.locator("#serverTicked")).toHaveCount(0);
  await page.locator("#serverLayerName").fill("Parcels, current");
  await layerPage.getByRole("radio", { name: "Features" }).click();
  await expect(layerPage).toContainText("Downloaded in full");
  await page.locator("#addLayerDialog").screenshot({ path: "test-results/server-layer-page.png" });
  const asked = page.waitForRequest((request) => request.url().includes("/add-server-layers?"));
  await page.locator("#addTunedServerLayer").click();
  const picks = JSON.parse(new URL((await asked).url()).searchParams.get("picks"));
  expect(picks).toEqual([
    {
      server: "0D5E1F00-0000-4000-8000-000000000002",
      service: "https://zbgis.test/Base/Parcels/MapServer",
      layer: "0",
      name: "Parcels, current",
      take: "features",
    },
  ]);
  await expect(page.locator("#editBody input[value='Parcels, current']")).toHaveCount(1);
});

// 182: Change goes back to the servers with the tick kept.
test("Change on a layer's page goes back to the servers, the tick kept", async ({ page }) => {
  await openServers(page);
  const zbgis = page.locator("[data-server='0D5E1F00-0000-4000-8000-000000000002']");
  await zbgis.getByRole("button", { name: /Orthophoto/ }).click();
  await zbgis.getByRole("button", { name: "Adjust before adding" }).click();
  await expect(page.locator(".server-layer-page")).toBeVisible();
  await expect(page.locator("#serverLayerTake")).toHaveCount(0);
  await page.locator("#serverLayerChange").click();
  await expect(page.locator("#addServerLayers")).toBeEnabled();
  await expect(zbgis.getByRole("button", { name: /Orthophoto/ })).toHaveAttribute("aria-pressed", "true");
});

/** Parcels C's own page in Add layer, its picture drawn. */
async function openPreview(page) {
  await openServers(page);
  const zbgis = page.locator("[data-server='0D5E1F00-0000-4000-8000-000000000002']");
  await zbgis.getByRole("button", { name: /Parcels C/ }).click();
  await zbgis.getByRole("button", { name: "Adjust before adding" }).click();
  await expect(tileOf(page, "7/70/44")).toHaveClass(/drawn/);
  return page.getByRole("application", { name: /^Preview/ });
}
const tileOf = (page, tile) => page.locator(`#serverLayerPreview .tile[data-tile='${tile}']`);

// 367: the picture moved with a mouse alone; its focus shows on the frame.
test("a layer's picture is reached by Tab and moved by the arrow keys", async ({ page }) => {
  const picture = await openPreview(page);
  await page.locator("#serverLayerBack").focus();
  await page.keyboard.press("Tab");
  await expect(picture).toBeFocused();
  const frame = page.locator("#serverLayerPreview .preview-frame");
  await expect(frame).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await expect(tileOf(page, "7/75/45")).toHaveClass(/drawn/);
  await expect(tileOf(page, "7/70/44")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(page.locator("#serverLayerPreview").getByRole("button", { name: "Zoom in" })).toBeFocused();
  await expect(frame).toHaveCSS("outline-style", "none");
});

// 367: a finger slides the picture and leaves the window under it where it was.
test("a layer's picture is moved by a finger", async ({ page }) => {
  await openPreview(page);
  const touch = await page.context().newCDPSession(page);
  await page.locator("#serverLayerPreview .preview-frame").scrollIntoViewIfNeeded();
  const box = await page.locator("#serverLayerPreview .preview-frame").boundingBox();
  const at = (x, y) => [{ x: box.x + x, y: box.y + y }];
  const side = box.width / 5;
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(side * 3, 60) });
  await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(side * 2, 80) });
  await expect(page.locator("#serverLayerPreview .preview-tiles")).toHaveCSS("translate", /^-/);
  await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(side, 60) });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(tileOf(page, "7/74/44")).toHaveClass(/drawn/);
  await expect(page.locator("#serverLayerPreview .preview-tiles")).toHaveCSS("translate", "none");
});

// 367: Live and Features show the shapes, Image the picture; ground with none says so, as the app does.
test("a layer's picture shows what it would be taken as", async ({ page }) => {
  await openPreview(page);
  const type = (tile) =>
    page.evaluate(async (name) => {
      const css = document.querySelector(`#serverLayerPreview .tile[data-tile='${name}']`).style.backgroundImage;
      return (await (await fetch(css.slice(5, -2))).blob()).type;
    }, tile);
  expect(await type("7/70/44")).toBe("image/svg+xml");
  await page.locator("#serverLayerTake").getByRole("radio", { name: "Image" }).click();
  await expect(tileOf(page, "7/70/44")).toHaveClass(/drawn/);
  expect(await type("7/70/44")).toBe("image/png");
  await page.locator("#serverLayerTake").getByRole("radio", { name: "Features" }).click();
  await expect(tileOf(page, "7/70/44")).toHaveClass(/drawn/);
  const zoomIn = page.locator("#serverLayerPreview").getByRole("button", { name: "Zoom in" });
  await zoomIn.click();
  await zoomIn.click();
  await expect(page.locator("#serverLayerPreview").getByRole("status")).toHaveText(
    "It holds nothing here. Move or zoom out.",
  );
});

// 190: the app's preview and Read again: the phone reads the layer, then draws each tile with its keys.
test("a layer's page reads it, draws its picture, and reads it again", async ({ page }) => {
  await openServers(page);
  const zbgis = page.locator("[data-server='0D5E1F00-0000-4000-8000-000000000002']");
  await zbgis.getByRole("button", { name: /Parcels C/ }).click();
  const read = page.waitForRequest(
    (request) => request.url().includes("/server-preview?") && !request.url().includes("z="),
  );
  await zbgis.getByRole("button", { name: "Adjust before adding" }).click();
  const asked = new URL((await read).url()).searchParams;
  expect(asked.get("layer")).toBe("0");
  expect(asked.get("service")).toBe("https://zbgis.test/Base/Parcels/MapServer");
  const preview = page.locator("#serverLayerPreview");
  await expect(preview.locator("#serverLayerRead")).toHaveAttribute("data-works", "true");
  await expect(preview.locator("#serverLayerRead")).toContainText("256 px · PNG");
  await expect(preview.locator(".tile")).toHaveCount(15);
  await expect(preview.locator(".tile[data-tile='7/70/44']")).toHaveClass(/drawn/);
  await page.locator("#addLayerDialog").screenshot({ path: "test-results/server-layer-preview.png" });
  await preview.getByRole("button", { name: "Zoom in" }).click();
  await expect(preview.locator(".tile[data-tile='8/140/88']")).toHaveClass(/drawn/);
  const again = page.waitForRequest(
    (request) => request.url().includes("/server-preview?") && !request.url().includes("z="),
  );
  await preview.locator("#serverLayerReadAgain").click();
  await again;
  await expect(preview.locator(".tile[data-tile='7/70/44']")).toBeVisible();
});
