import { test, expect } from "@playwright/test";
import { openViewer, phone, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

const CHARTS = "#placePanel .station-charts";

async function tapStation(page, request, state) {
  await phone(request, "live");
  await phone(request, "station", { state });
  await openViewer(page);
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            __riki.map.queryRenderedFeatures({ layers: ["riki-custom-layer-6f1e2a10-0000-4000-8000-0000000000e1"] })
              .length,
        ),
      { timeout: 20_000 },
    )
    .toBeGreaterThan(0);
  const box = await page.locator("#map").boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator("#placePanel h2")).toHaveText("Norderbergalm");
}

// 345 the charts are asked by ids once the card is shown, and each span on its own
test("a station's card draws its charts and reads them all at one instant", async ({ page, request }) => {
  await tapStation(page, request, "series");
  await expect(page.locator("#placePanel .weather-tile.lead b").first()).toHaveText("-3°");
  await expect(page.locator(`${CHARTS} .station-chart`)).toHaveCount(4);
  await expect(page.locator(`${CHARTS} [data-chart=precipitation] .bars`)).toHaveCount(1);
  expect(await page.locator(`${CHARTS} [data-chart=wind] .station-plot i`).count()).toBeGreaterThan(10);
  const [asked] = await phone(request, "station-asked");
  expect(Object.keys(asked).sort()).toEqual(["layer", "span", "station"]);

  const when = page.locator(`${CHARTS} .station-when`);
  const latest = await when.textContent();
  const plot = await page.locator(`${CHARTS} .station-plot`).first().boundingBox();
  await page.mouse.move(plot.x + plot.width / 4, plot.y + plot.height / 2);
  await expect(page.locator(`${CHARTS} .station-rule`)).toHaveCount(4);
  await expect(when).not.toHaveText(latest);

  await page.locator(`${CHARTS} .station-tables summary`).click();
  await expect(page.locator(`${CHARTS} table`)).toHaveCount(4);
  await expect(page.locator(`${CHARTS} table`).nth(1).locator("tbody tr").first()).toContainText("cm");
});

test("the season is loaded only when asked for, its size said first", async ({ page, request }) => {
  await tapStation(page, request, "series");
  await page.locator(`${CHARTS} [data-span=season]`).click();
  const load = page.locator(`${CHARTS} .station-season`);
  await expect(load).toHaveText("Load the season, 1.5 MB");
  expect((await phone(request, "station-asked")).some((ask) => ask.span === "season")).toBe(false);
  await load.click();
  await expect(page.locator(`${CHARTS} .station-chart`)).toHaveCount(4);
  await page.locator(`${CHARTS} [data-span=week]`).click();
  await expect(page.locator(`${CHARTS} [data-span=week]`)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(`${CHARTS} .station-chart`)).toHaveCount(4);
});

test("a station without series shows its service's pictures, passed on by the phone", async ({ page, request }) => {
  await tapStation(page, request, "pictures");
  const picture = page.locator(`${CHARTS} img`);
  await expect(picture).toHaveAttribute("src", /^\/riki\/v1\/maps\/[^/]+\/station-charts\?.*picture=woche/);
  await page.locator(`${CHARTS} [data-span=winter]`).click();
  await expect(picture).toHaveAttribute("src", /picture=winter/);
});

test("a silent service is said so and asked again, the card staying", async ({ page, request }) => {
  await tapStation(page, request, "failing");
  await expect(page.locator(`${CHARTS} .station-failed`)).toContainText("did not answer");
  await expect(page.locator("#placePanel .weather-card")).toHaveCount(1);
  await phone(request, "station", { state: "series" });
  await page.locator(`${CHARTS} .station-failed button`).click();
  await expect(page.locator(`${CHARTS} .station-chart`)).toHaveCount(4);
});

// 345 a phone from before the charts sends rows alone, and is asked nothing it does not know
test("an older phone's card stays rows, with no charts asked", async ({ page, request }) => {
  await tapStation(page, request, "older");
  await expect(page.locator("#placePanel .feature dd", { hasText: "3.7 % ?" })).toHaveCount(1);
  await expect(page.locator(CHARTS)).toHaveCount(0);
  await expect(page.locator("#placePanel .weather-card")).toHaveCount(0);
  expect(await phone(request, "station-asked")).toEqual([]);
});
