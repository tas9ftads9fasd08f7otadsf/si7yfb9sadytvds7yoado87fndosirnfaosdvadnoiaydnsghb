import { test, expect } from "@playwright/test";
import { faults } from "./accessibility.mjs";
import { screensOf } from "./console.mjs";
import { openViewer, phone, pickPart, reset } from "./phone.mjs";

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

const BRATISLAVA = "6F1E2A10-0000-4000-8000-000000000002";
const SKI = "6F1E2A10-0000-4000-8000-0000000000F1";
const LAID_OUT = "6F1E2A10-0000-4000-8000-0000000000A5";
const PICTURED = "6F1E2A10-0000-4000-8000-0000000000A6";
const BULLETIN = "6F1E2A10-0000-4000-8000-0000000000AC";
const BUSES = "6F1E2A10-0000-4000-8000-0000000000B7";
const SERVER = "0D5E1F00-0000-4000-8000-000000000002";

const openLayer = async (page, layer) => {
  await page.goto(`/maps/${TATRAS}/edit/layers`);
  await page.locator(`#editBody [data-layer='${layer}'] .icon-button.settings`).click();
};

/** What no address opens: windows, panels and an opened layer's parts. */
const OPENED = {
  // 371 the card of a map taken from a repository
  "a repository map's General tab": async (page) => {
    await page.goto(`/maps/${BRATISLAVA}/edit/general`);
    await page.locator("#repositoryOrigin").waitFor();
  },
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
  "a layer's menu": async (page) => {
    await page.goto(`/maps/${TATRAS}/edit/layers`);
    await page.locator("#editBody .layer-item .icon-button.settings").first().focus();
    await page.keyboard.press("Shift+F10");
    await page.getByRole("menu").waitFor();
  },
  "a request button's settings": async (page, request) => {
    await phone(request, "request-button");
    await phone(request, "layer-samples");
    await page.goto(`/maps/${TATRAS}/layers/${LAID_OUT}/details`);
    await pickPart(page, "Action buttons");
  },
  "a file held over the page": async (page) => {
    await page.goto(`/maps/${TATRAS}/edit/layers`);
    await page.locator("#addLayer").waitFor();
    // a drag that stops asking is taken for one that left
    await page.evaluate(() => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(["{}"], "ridge.geojson", { type: "application/geo+json" }));
      const hold = () =>
        document
          .getElementById("map")
          .dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer }));
      hold();
      setInterval(hold, 50);
    });
    await page.locator("#dropOverlay").waitFor();
  },
  "a saved place": async (page) => {
    await page.goto("/saved");
    await page.locator("#savedPage .group button").first().click();
  },
};

// 340 the parts opened from a screen have no address, so the walk of screens never meets them
test("every window and opened part is fit for a screen reader", async ({ page, request }) => {
  test.setTimeout(240_000);
  for (const action of ["laid-out-layer", "picture-layer"]) await phone(request, action);
  await openViewer(page, "/e/7q4-k29");
  const found = [];
  const read = async (where) => found.push(...(await faultsInEveryLook(page, where)));
  for (const [where, open] of Object.entries(OPENED)) {
    await open(page, request);
    await page.waitForLoadState("networkidle");
    await read(where);
  }

  for (const [layer, answer] of [
    [SKI, "ski-and-rail"],
    [BUSES, "api-points"],
    [BULLETIN, "avalanche-layer"],
  ]) {
    await phone(request, answer);
    await openLayer(page, layer);
    const parts = page.locator(`#editBody [data-layer='${layer}'] [role=tab]`);
    await parts.first().waitFor();
    for (const part of await parts.all()) {
      await part.click();
      await read(`${answer}'s ${await part.innerText()}`);
    }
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

/** Opens the card of the weather station at the map's centre. */
async function openStation(page, request) {
  await phone(request, "live");
  await phone(request, "station", { state: "series" });
  await openViewer(page);
  const drawn = () =>
    page.evaluate(
      () =>
        __riki.map.queryRenderedFeatures({ layers: ["riki-custom-layer-6f1e2a10-0000-4000-8000-0000000000e1"] }).length,
    );
  await expect.poll(drawn, { timeout: 20_000 }).toBeGreaterThan(0);
  const box = await page.locator("#map").boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.locator("#placePanel .station-chart").first().waitFor();
}

// 340
test("a station's charts and their tables are fit for a screen reader", async ({ page, request }) => {
  await openStation(page, request);
  const found = await faultsInEveryLook(page, "a station's charts");
  await page.locator("#placePanel .station-tables summary").click();
  found.push(...(await faultsInEveryLook(page, "a station's tables")));
  expect(found).toEqual([]);
});
