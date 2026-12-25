import { test, expect } from "@playwright/test";
import { addFrom, openViewer, phone, reset } from "./phone.mjs";

const OFFLINE = "The continents could not be read. Try again when online.";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function openAdding(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await expect(page.locator("#packages")).toBeVisible();
}

const ticked = (page) =>
  page.getByRole("group", { name: "Continents" }).locator("[aria-pressed=true]").allTextContents();

const added = (page) =>
  page
    .waitForRequest((request) => request.url().includes("addAvalanche"))
    .then((request) => new URL(request.url()).searchParams.get("addAvalanche"));

// 368: the browser had no built-in avalanche layer to add; now it starts and ticks as the app's does.
test("the avalanche bulletin is added with the ticked continents, and only once", async ({ page, request }) => {
  await openAdding(page);
  await expect(page.locator("#addFrom-avalanche")).toContainText("The day's avalanche danger by region");
  await addFrom(page, "avalanche");
  const summary = page.locator("#avalancheSummary");
  await expect(summary).toHaveText("Europe · 4 MB");
  await expect(page.getByText("Every service of the ticked continents, gathered every evening.")).toBeVisible();
  await page.getByRole("button", { name: "Europe", exact: true }).click();
  await expect.poll(async () => (await phone(request, "avalanche-asks")).length).toBe(2);
  expect(await ticked(page)).toEqual(["Europe"]);
  await page.getByRole("button", { name: "North America" }).click();
  await expect(summary).toHaveText("Europe, North America · 6 MB");

  const asked = added(page);
  await page.locator("#addLayerPart #addAvalanche").click();
  expect(await asked).toBe("europe,north-america");
  await expect(page.locator("#addLayerDialog")).toHaveCount(0);
  await expect(page.locator("#editBody input[value='Avalanche bulletin']")).toHaveCount(1);

  await page.locator("#addLayer").click();
  await expect(page.locator("#packages")).toBeVisible();
  await expect(page.locator("#addFrom-avalanche")).toHaveCount(0);
});

// 368: a phone offline with no copy says so, and as in the app the layer can still be added.
test("continents a phone cannot read are said, and read when the page is opened again", async ({ page, request }) => {
  await phone(request, "avalanche-offer", { unread: "1" });
  await openAdding(page);
  await addFrom(page, "avalanche");
  await expect(page.getByText(OFFLINE)).toBeVisible();
  await expect(page.locator("#avalancheContinents")).toHaveCount(0);
  await expect(page.locator("#addAvalanche")).toBeEnabled();
  await phone(request, "avalanche-offer");
  await addFrom(page, "tile");
  await addFrom(page, "avalanche");
  await expect(page.locator("#avalancheSummary")).toHaveText("Europe · 4 MB");
  await phone(request, "avalanche-offer", { unread: "1" });
  await page.getByRole("button", { name: "Asia", exact: true }).click();
  await expect(page.getByText(OFFLINE)).toBeVisible();
  const asked = added(page);
  await page.locator("#addAvalanche").click();
  expect(await asked).toBe("");
  await expect(page.locator("#editBody input[value='Avalanche bulletin']")).toHaveCount(1);
});

// 368: a phone with the index kept lists the ticks with the packages; an older one sends no offer.
test("a kept index needs no second ask, and an older phone offers nothing", async ({ page, request }) => {
  await phone(request, "avalanche-offer", { held: "1" });
  await openAdding(page);
  await addFrom(page, "avalanche");
  await expect(page.locator("#avalancheSummary")).toHaveText("Europe · 4 MB");
  expect(await phone(request, "avalanche-asks")).toEqual([]);
  await phone(request, "avalanche-offer", { older: "1" });
  await openAdding(page);
  await expect(page.locator("#addFrom-tile")).toBeVisible();
  await expect(page.locator("#addFrom-avalanche")).toHaveCount(0);
});
