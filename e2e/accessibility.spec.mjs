import { test, expect } from "@playwright/test";
import { faults } from "./accessibility.mjs";
import { screensOf } from "./console.mjs";
import { openViewer, phone, reset } from "./phone.mjs";

const TATRAS = "6F1E2A10-0000-4000-8000-000000000001";
const TRAILS = "6F1E2A10-0000-4000-8000-0000000000A1";
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

test.beforeEach(async ({ page, request }) => {
  await reset(request);
  await page.emulateMedia({ reducedMotion: "reduce" });
});

/** Every rule at both sizes; the dark theme moves colours alone, the same at any size. */
const LOOKS = [
  { size: "desktop", viewport: DESKTOP, colorScheme: "light" },
  { size: "desktop", viewport: DESKTOP, colorScheme: "dark", rules: ["color-contrast"] },
  { size: "phone", viewport: PHONE, colorScheme: "light" },
];

async function faultsInEveryLook(page, where) {
  const found = [];
  for (const { size, viewport, colorScheme, rules } of LOOKS) {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ colorScheme });
    for (const fault of await faults(page, rules)) found.push(`${where} ${size} ${colorScheme}: ${fault}`);
  }
  await page.setViewportSize(DESKTOP);
  await page.emulateMedia({ colorScheme: "light" });
  return found;
}

for (const [who, start] of Object.entries({ looks: "/", edits: "/e/7q4-k29" })) {
  // 340 no screen had been read by axe: names, roles and contrast went unchecked
  test(`every screen is fit for a screen reader for a browser that ${who}`, async ({ page }) => {
    test.setTimeout(240_000);
    await openViewer(page, start);
    const found = [];
    for (const address of screensOf(TATRAS, TRAILS)) {
      await page.goto(address);
      await page.waitForLoadState("networkidle");
      found.push(...(await faultsInEveryLook(page, address)));
    }
    expect(found).toEqual([]);
  });
}

const SKI = "6F1E2A10-0000-4000-8000-0000000000F1";
const LAID_OUT = "6F1E2A10-0000-4000-8000-0000000000A5";
const PICTURED = "6F1E2A10-0000-4000-8000-0000000000A6";
const SERVER = "0D5E1F00-0000-4000-8000-000000000002";

const openLayer = async (page, layer) => {
  await page.goto(`/maps/${TATRAS}/edit/layers`);
  await page.locator(`#editBody [data-layer='${layer}'] .icon-button.settings`).click();
};

/** What no address opens: windows, panels and an opened layer's parts. */
const OPENED = {
  "New map's window": async (page) => {
    await page.goto("/new");
    await page.locator("#newMapDialog").waitFor();
  },
  "the layer switcher": async (page) => {
    await page.goto(`/maps/${TATRAS}`);
    await page.locator("#switcherButton").click();
  },
  "the split view's layers": async (page) => {
    await page.goto(`/maps/${TATRAS}`);
    await page.locator("#splitToggle").click();
    await page.locator("#splitLayers > button").click();
  },
  "a found place": async (page) => {
    await page.goto(`/maps/${TATRAS}/search/Chata`);
    await page.locator("#searchResults .hit").first().click();
    await page.locator("#placePanel").waitFor();
  },
  "a layer's Details": async (page) => {
    await page.goto(`/maps/${TATRAS}/layers/${LAID_OUT}/details`);
    await page.locator("#details .layout-pane .part-card").first().click();
  },
  "a layer's Assets": async (page) => {
    await page.goto(`/maps/${TATRAS}/layers/${PICTURED}/assets`);
    await page.locator("#assets .asset-card").first().waitFor();
  },
  "the maps' orders": async (page) => {
    await page.goto("/maps");
    await page.locator("#mapsSort").click();
  },
  "a server layer's page": async (page) => {
    await page.goto("/servers");
    await page.locator(`[data-server-card='${SERVER}']`).getByRole("button", { name: /^View/ }).click();
    await page.locator("#serverLayers button.open").first().click();
    await page.locator("#serverLayerPage").waitFor();
  },
  "a saved place": async (page) => {
    await page.goto("/saved");
    await page.locator("#savedPage .group button").first().click();
  },
};

// 340 the parts opened from a screen have no address, so the walk of screens never meets them
test("every window and opened part is fit for a screen reader", async ({ page, request }) => {
  test.setTimeout(240_000);
  for (const action of ["ski-and-rail", "laid-out-layer", "picture-layer"]) await phone(request, action);
  await openViewer(page, "/e/7q4-k29");
  const found = [];
  const read = async (where) => found.push(...(await faultsInEveryLook(page, where)));
  for (const [where, open] of Object.entries(OPENED)) {
    await open(page);
    await page.waitForLoadState("networkidle");
    await read(where);
  }

  await openLayer(page, SKI);
  const parts = page.locator(`#editBody [data-layer='${SKI}'] [role=tab]`);
  for (const part of await parts.all()) {
    await part.click();
    await read(`a layer's ${await part.innerText()}`);
  }

  await page.goto("/servers");
  await page.locator(`[data-server-card='${SERVER}']`).getByRole("button", { name: /^View/ }).click();
  for (const part of await page.locator("#serverParts [role=tab]").all()) {
    await part.click();
    await read(`a server's ${await part.innerText()}`);
  }

  await page.goto(`/maps/${TATRAS}/edit/layers`);
  await page.locator("#addLayer").click();
  for (const source of await page.locator("#addLayerDialog .sources button").all()) {
    await source.click();
    await read(`Add layer's ${await source.getAttribute("id")}`);
  }
  expect(found).toEqual([]);
});

// 340
test("the gate of a browser that waits is fit for a screen reader", async ({ page, request }) => {
  await phone(request, "asks-first", { on: "1" });
  await page.goto("/");
  await page.locator("#gate").waitFor();
  expect(await faultsInEveryLook(page, "the gate")).toEqual([]);
});
