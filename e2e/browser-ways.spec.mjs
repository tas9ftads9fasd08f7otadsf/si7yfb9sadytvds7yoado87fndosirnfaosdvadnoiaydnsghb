import { test, expect } from "@playwright/test";
import { addFrom, openViewer, phone, reset, showAllMaps } from "./phone.mjs";

test.beforeEach(async ({ request, context }) => {
  await reset(request);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
});

const TATRAS = "6F1E2A10-0000-4000-8000-000000000001";
const EDITING = "/e/7q4-k29";
const huts = JSON.stringify({
  type: "FeatureCollection",
  features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [17.1, 48.15] } }],
});

// The camera writes the fragment as the map settles.
const placeOf = (page) => page.url().split("#")[0];

const carried = (page, name = "ridge.geojson") =>
  page.evaluateHandle(
    ([text, called]) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([text], called, { type: "application/geo+json" }));
      return transfer;
    },
    [huts, name],
  );

async function paste(page, text) {
  await page.evaluate((copied) => navigator.clipboard.writeText(copied), text);
  await page.keyboard.press("ControlOrMeta+V");
}

const layer = (page, name) =>
  page.locator("#editBody .layer-item", { has: page.locator(`input[value='${name}']`) }).locator("> .row");
const names = (page) =>
  page.locator("#editBody .layer-item > .row input[type=text]").evaluateAll((all) => all.map((each) => each.value));

// 344: with Add layer shut, a file over the map is offered and its drop is added as a picked file.
test("a file dropped on the map is added as a layer", async ({ page }) => {
  await openViewer(page, EDITING);
  const address = placeOf(page);
  const dataTransfer = await carried(page);
  await page.locator("#map").dispatchEvent("dragover", { dataTransfer });
  await expect(page.locator("#dropOverlay")).toBeVisible();
  await expect(page.locator("#dropOverlay")).toContainText("Drop the file to add it as a layer");
  await expect(page.locator("#dropOverlay")).toContainText("High Tatras");
  const added = page.waitForRequest((asked) => asked.url().includes("/add-file?"));
  await page.locator("#map").dispatchEvent("drop", { dataTransfer });
  expect(new URL((await added).url()).searchParams.get("file")).toBe("ridge.geojson");
  await expect(page.locator("#dropOverlay")).toHaveCount(0);
  await expect(page.locator("#addLayerDialog")).toHaveCount(0);
  expect(placeOf(page)).toBe(address);
  await page.locator("#editButton").click();
  await expect(page.locator("#editBody input[value='Ridge']")).toHaveCount(1);
});

// 344: over Add layer's own window the overlay still shows, whichever source is picked there.
test("a file dropped while another source is open is added too", async ({ page }) => {
  await openViewer(page, EDITING);
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, "tile");
  const dataTransfer = await carried(page);
  await page.locator("#addLayerDialog").dispatchEvent("dragover", { dataTransfer });
  await expect(page.locator("#dropOverlay")).toBeVisible();
  expect(await page.locator("#dropOverlay").evaluate((box) => box.matches(":popover-open"))).toBe(true);
  await page.locator("#addLayerDialog").dispatchEvent("drop", { dataTransfer });
  await expect(page.locator("#editBody input[value='Ridge']")).toHaveCount(1);
});

// 344: refused in words, asking the phone nothing and never opening the file in the page's place.
for (const [who, prepare, address, said] of [
  ["a guest", null, "/", "This browser may only look"],
  [
    "a map shared to look at",
    (request) => phone(request, "share-role", { map: TATRAS, role: "reader" }),
    EDITING,
    "shared to look at",
  ],
  ["a locked map", (request) => phone(request, "lock"), EDITING, "locked on the phone"],
])
  test(`a file dropped on ${who} is refused`, async ({ page, request }) => {
    await prepare?.(request);
    await openViewer(page, address);
    let asked = 0;
    page.on("request", (each) => (asked += each.url().includes("add-file") ? 1 : 0));
    // 352 the page moves to the shown map after it has loaded, so its address is read then
    await page.waitForURL(/\/maps\//);
    const at = placeOf(page);
    const dataTransfer = await carried(page);
    await page.locator("#map").dispatchEvent("dragover", { dataTransfer });
    await expect(page.locator("#dropOverlay.refused")).toContainText(said);
    const isLeft = await page.locator("#map").evaluate((map, transfer) => {
      return map.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true, cancelable: true }));
    }, dataTransfer);
    expect(isLeft).toBe(false);
    await expect(page.locator("#notice")).toContainText(said);
    await expect(page.locator("#addLayerDialog")).toHaveCount(0);
    expect(placeOf(page)).toBe(at);
    expect(asked).toBe(0);
  });

// 344: filled in for the person to send, at the part that reads such an address.
test("an address pasted on the map opens Add layer with it filled in", async ({ page }) => {
  await openViewer(page, EDITING);
  let asked = 0;
  page.on("request", (each) => (asked += each.method() === "POST" || each.url().includes("read-") ? 1 : 0));
  await paste(page, "https://tiles.example.org/{z}/{x}/{y}.png");
  await expect(page.locator("#tileAddress")).toHaveValue("https://tiles.example.org/{z}/{x}/{y}.png");
  await expect(page.locator("#addTiles")).toBeEnabled();
  expect(asked).toBe(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("#addLayerDialog")).toHaveCount(0);
  await paste(page, "https://maps.example.org/ows?service=WMS&request=GetCapabilities");
  await expect(page.locator("#addFrom-wms")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#serviceAddress")).toHaveValue(/service=WMS/);
});

test("a paste into a field stays there", async ({ page }) => {
  await openViewer(page, EDITING);
  const search = page.locator("#search");
  await search.focus();
  await paste(page, "https://tiles.example.org/a");
  await expect(search).toHaveValue("https://tiles.example.org/a");
  await expect(page.locator("#addLayerDialog")).toHaveCount(0);
});

test("a paste away from the map opens nothing", async ({ page }) => {
  await openViewer(page, EDITING);
  await showAllMaps(page);
  await paste(page, "https://tiles.example.org/a");
  await expect(page.locator("#addLayerDialog")).toHaveCount(0);
});

// 344: the row's own actions, where the pointer is.
test("a right click on a layer row shows, moves and deletes it", async ({ page }) => {
  await openViewer(page, EDITING);
  await page.locator("#editButton").click();
  const before = await names(page);
  const [first, second] = before;
  const menu = page.getByRole("menu");
  await layer(page, first).locator(".mark").click({ button: "right" });
  await expect(menu.getByRole("menuitem")).toHaveText(["Hide", "Open", "Move up", "Move down", "Delete layer"]);
  await expect(menu.getByRole("menuitem", { name: "Move up" })).toBeDisabled();
  await menu.getByRole("menuitem", { name: "Move down" }).click();
  await expect.poll(() => names(page)).toEqual([second, first, ...before.slice(2)]);

  await layer(page, first).locator(".mark").click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Hide" }).click();
  await expect(layer(page, first).getByRole("switch")).not.toBeChecked();

  page.once("dialog", (dialog) => dialog.dismiss());
  await layer(page, first).locator("input[type=text]").click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Delete layer" }).click();
  await expect(layer(page, first)).toHaveCount(1);
  page.once("dialog", (dialog) => dialog.accept());
  await layer(page, first).locator(".mark").click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Delete layer" }).click();
  await expect(layer(page, first)).toHaveCount(0);
});

// 344: the menu by keys alone; Escape closes the menu and not Edit map under it.
test("Shift+F10 opens a row's menu, and Escape gives the focus back", async ({ page }) => {
  await openViewer(page, EDITING);
  await page.locator("#editButton").click();
  const [first] = await names(page);
  const options = layer(page, first).locator(".settings");
  await options.focus();
  await page.keyboard.press("Shift+F10");
  const menu = page.getByRole("menu", { name: first });
  await expect(menu.getByRole("menuitem", { name: "Hide" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(menu.getByRole("menuitem", { name: "Delete layer" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(options).toBeFocused();
  await expect(page.locator("#editTabs")).toBeVisible();

  await page.keyboard.press("ContextMenu");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Move down" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await names(page))[1]).toBe(first);
  await expect(options).toBeFocused();
});

// 344: opened at the window's foot, the menu stays inside it.
test("the menu stays inside the window", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await openViewer(page, EDITING);
  await page.locator("#editButton").click();
  await page.locator("#editBody .layer-item").last().locator(".mark").first().click({ button: "right" });
  const box = await page.getByRole("menu").boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(420);
});

// 352: the page scrolling itself leaves the menu; the person's wheel elsewhere closes it.
test("a scroll of the page leaves the menu open, and a wheel closes it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await openViewer(page, EDITING);
  await page.locator("#editButton").click();
  await page.locator("#editBody .layer-item").last().locator(".mark").first().click({ button: "right" });
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await page.evaluate(() => document.dispatchEvent(new Event("scroll")));
  await expect(menu).toBeVisible();
  await page.mouse.move(640, 20);
  await page.mouse.wheel(0, 50);
  await expect(menu).toHaveCount(0);
});
