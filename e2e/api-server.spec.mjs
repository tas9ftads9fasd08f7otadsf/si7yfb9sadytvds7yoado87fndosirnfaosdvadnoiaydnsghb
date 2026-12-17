import { test, expect } from "@playwright/test";
import { addFrom, openViewer, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

// 188: an API server is added from Add layer, and its page lists its endpoints, more typed in on its host.
test("an API server is added, and its page lists and takes endpoints", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, "server");
  await page.locator("#serverKind").selectOption("api");
  await page.locator("#serverAddress").fill("https://api.caffes.test/v1/items.json");
  await page.locator("#serverName").fill("Caffès");
  const asked = page.waitForRequest((request) => request.url().includes("/add-server?"));
  await page.locator("#addServer").click();
  expect(new URL((await asked).url()).searchParams.get("kind")).toBe("api");
  await expect(page.locator("[data-server]").filter({ hasText: "Caffès" })).toBeVisible();

  await openViewer(page, "/e/7q4-k29");
  await page.locator("#railServers").click();
  await page.locator("[data-server-card]", { hasText: "Caffès" }).getByRole("button", { name: "View Caffès" }).click();
  const layers = page.locator("#serverLayers");
  await expect(layers.locator(".endpoint")).toHaveText(["https://api.caffes.test/v1/items.json"]);
  await page.locator("#serverNewLayerAddress").fill("https://elsewhere.test/shops.json");
  await page.locator("#serverNewLayerAdd").click();
  await expect(page.getByText("The address has to be on api.caffes.test, as the server's is.")).toBeVisible();
  await page.locator("#serverNewLayerAddress").fill("https://api.caffes.test/v1/shops.json");
  await page.locator("#serverNewLayerAdd").click();
  await expect(layers.locator(".endpoint")).toHaveText([
    "https://api.caffes.test/v1/items.json",
    "https://api.caffes.test/v1/shops.json",
  ]);
  await layers.screenshot({ path: "test-results/api-server-endpoints.png" });
  await layers.getByRole("button", { name: "Remove from this server shops" }).click();
  await expect(layers.locator(".endpoint")).toHaveCount(1);
});

// 186: a server's own layer page opens off its Layers, an API layer's under the scope pill and banner.
test("a server's layer opens its own page, an API layer's under the server's scope", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, "server");
  await page.locator("#serverKind").selectOption("api");
  await page.locator("#serverAddress").fill("https://api.caffes.test/v1/items.json");
  await page.locator("#serverName").fill("Caffès");
  await page.locator("#addServer").click();
  await expect(page.locator("[data-server]").filter({ hasText: "Caffès" })).toBeVisible();
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#railServers").click();
  await page.locator("[data-server-card]", { hasText: "Caffès" }).getByRole("button", { name: "View Caffès" }).click();
  await page.locator("#serverLayers").getByRole("button", { name: "items" }).click();
  await expect(page).toHaveURL(/\/layers\/%40(#|$)/);
  const layer = page.locator("#serverLayerPage");
  await expect(layer.locator("#serverScopePill")).toHaveText("Server · Caffès");
  await expect(layer.locator("#serverScopeBanner")).toContainText("No map of yours uses it yet.");
  await expect(layer.locator("#serverLayerAddress")).toHaveText("https://api.caffes.test/v1/items.json");
  await expect(layer.locator("#serverLayerLook [data-part]")).toHaveCount(3);
  await layer.screenshot({ path: "test-results/server-layer-page.png" });
  await page.reload();
  await expect(layer.locator("#serverScopePill")).toHaveText("Server · Caffès");
  await layer.locator("#serverOwnLayerBack").click();
  await expect(page.locator("#serverLayers")).toBeVisible();
});

// 186: an Esri layer's page has no scope: what it publishes, and the footnote the phone's has.
test("an Esri layer's page shows what it publishes, without a scope", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#railServers").click();
  await page
    .locator("[data-server-card='0D5E1F00-0000-4000-8000-000000000002']")
    .getByRole("button", { name: "View ZBGIS" })
    .click();
  await page.locator("#serverLayers").getByRole("button", { name: "Parcels C" }).click();
  const layer = page.locator("#serverLayerPage");
  await expect(layer.locator("#serverOwnLayerName")).toHaveText("Parcels C");
  await expect(layer.locator("#serverLayerPublished")).toContainText("Slovakia");
  await expect(layer.locator("#serverScopePill")).toHaveCount(0);
});

// 294: an API server's layer page sets its look as the app's Edit layer does, kept on the server.
test("an API layer's look is set on its server's page and read back", async ({ page, request }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, "server");
  await page.locator("#serverKind").selectOption("api");
  await page.locator("#serverAddress").fill("https://api.caffes.test/v1/items.json");
  await page.locator("#serverName").fill("Caffès");
  await page.locator("#addServer").click();
  await expect(page.locator("[data-server]").filter({ hasText: "Caffès" })).toBeVisible();
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#railServers").click();
  await page.locator("[data-server-card]", { hasText: "Caffès" }).getByRole("button", { name: "View Caffès" }).click();
  await page.locator("#serverLayers").getByRole("button", { name: "items" }).click();

  const editor = page.locator("#serverLookEditor");
  await expect(editor.locator("[data-layer-card]")).toContainText("items");
  // 302 327: Styling, Details and Data each have options, with Details and Test listed
  await expect(editor.locator(".layer-parts").getByRole("tab")).toHaveText(["Styling", "Details", "Data"]);
  await expect(page.locator("#serverLayerVersion")).toContainText("Saving makes version 1.");
  const asked = page.waitForRequest((one) => one.url().includes("/look?"));
  await editor.locator("[data-hex='#E5533D']").click();
  const query = new URL((await asked).url());
  expect(query.pathname).toMatch(/\/servers\/[^/]+\/look$/);
  expect(Object.fromEntries(query.searchParams)).toMatchObject({ tint: "#E5533D" });
  await expect(editor.locator("[data-hex='#E5533D']")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#serverLayerVersion")).toContainText("Saving makes version 2.");
  await editor.screenshot({ path: "test-results/server-look-editor.png" });

  await page.reload();
  await expect(page.locator("#serverLookEditor [data-hex='#E5533D']")).toHaveAttribute("aria-pressed", "true");
  const saves = await (await request.get("/__test/server-look-saves")).json();
  expect(saves).toHaveLength(1);
  // 302: Details is laid out on the page, not opened over a map
  await expect(page.locator("#serverLookEditor .open-details")).toHaveCount(0);
});

// 302: the look's Details layout and Test, as a map's API layer has them, kept on the server too.
test("an API layer's look lays out its Details and tests its address", async ({ page, request }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, "server");
  await page.locator("#serverKind").selectOption("api");
  await page.locator("#serverAddress").fill("https://api.caffes.test/v1/items.json");
  await page.locator("#serverName").fill("Caffès");
  await page.locator("#addServer").click();
  await expect(page.locator("[data-server]").filter({ hasText: "Caffès" })).toBeVisible();
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#railServers").click();
  await page.locator("[data-server-card]", { hasText: "Caffès" }).getByRole("button", { name: "View Caffès" }).click();
  await page.locator("#serverLayers").getByRole("button", { name: "items" }).click();

  const editor = page.locator("#serverLookEditor");
  const layout = editor.locator("[data-look-details] .details-layout");
  // 327: the layout stands on the Details tab, as on the app's Edit layer
  await editor.getByRole("tab", { name: "Details" }).click();
  await expect(layout).toBeVisible();
  await expect(editor.locator(".open-details")).toHaveCount(0);
  const asked = page.waitForRequest((one) => one.url().includes("/look?") && one.url().includes("details=addSection"));
  await layout.getByRole("button", { name: "Add section" }).click();
  const query = new URL((await asked).url());
  expect(query.pathname).toMatch(/\/servers\/[^/]+\/look$/);
  expect(Object.fromEntries(query.searchParams)).toMatchObject({ details: "addSection" });
  await expect(layout.getByRole("button", { name: "Remove section" })).toHaveCount(2);
  await expect(page.locator("#serverLayerVersion")).toContainText("Saving makes version 2.");

  await editor.getByRole("tab", { name: "Data" }).click();
  await editor.getByRole("button", { name: "Read" }).click();
  await expect(editor.locator(".probe")).toHaveAttribute("data-reachable", "true");
  await expect(editor.locator(".probe [role=status]")).toHaveText("Answered");
  const tests = await (await request.get("/__test/server-look-tests")).json();
  expect(tests).toHaveLength(1);
  expect(tests[0]).toHaveProperty("server");

  await page.reload();
  await page.locator("#serverLookEditor").getByRole("tab", { name: "Details" }).click();
  await expect(
    page.locator("#serverLookEditor [data-look-details]").getByRole("button", { name: "Remove section" }),
  ).toHaveCount(2);
});

// 309: the look has sample points the phone read off its API, so the layout is previewed as a map's layer's is.
test("an API layer's look previews its Details layout from the API's points", async ({ page, request }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, "server");
  await page.locator("#serverKind").selectOption("api");
  await page.locator("#serverAddress").fill("https://api.caffes.test/v1/items.json");
  await page.locator("#serverName").fill("Caffès");
  await page.locator("#addServer").click();
  await expect(page.locator("[data-server]").filter({ hasText: "Caffès" })).toBeVisible();
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#railServers").click();
  await page.locator("[data-server-card]", { hasText: "Caffès" }).getByRole("button", { name: "View Caffès" }).click();
  await page.locator("#serverLayers").getByRole("button", { name: "items" }).click();

  // 327: the preview sits beside the layout on the Details tab
  await page.locator("#serverLookEditor").getByRole("tab", { name: "Details" }).click();
  const preview = page.locator("#serverLookEditor").getByRole("group", { name: "Preview" });
  await expect(preview).toContainText("Cafe Aroma · Feature 1 of 2");
  await expect(preview).toContainText("4.5");
  await preview.getByRole("button", { name: "Another" }).click();
  await expect(preview).toContainText("Bar Luna · Feature 2 of 2");
  const asked = await (await request.get("/__test/server-look-details")).json();
  expect(asked.at(0)).toMatchObject({ preview: "1", values: { name: "Cafe Aroma", rating: "4.5" } });
  expect(asked.at(-1).values).toMatchObject({ name: "Bar Luna" });
  // a change to the layout fills the preview again from the same point
  const refilled = asked.length;
  await page.locator("#serverLookEditor [data-look-details]").getByRole("button", { name: "Add section" }).click();
  await expect
    .poll(async () => (await (await request.get("/__test/server-look-details")).json()).length)
    .toBeGreaterThan(refilled);
  await preview.screenshot({ path: "test-results/server-look-preview.png" });
});

// 294: only an API server's layer has a look to set; an Esri layer's page has no editor.
test("a layer of any other server has no look editor", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#railServers").click();
  await page.locator("[data-server-card]", { hasText: "ZBGIS" }).getByRole("button", { name: "View ZBGIS" }).click();
  await page.locator("#serverLayers").getByRole("button", { name: "Parcels E" }).click();
  await expect(page.locator("#serverLayerPage")).toBeVisible();
  await expect(page.locator("#serverLookEditor")).toHaveCount(0);
});
