import { test, expect } from "@playwright/test";
import { openViewer, reset } from "./phone.mjs";

const OSM = "0D5E1F00-0000-4000-8000-000000000001";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function openPart(page, part) {
  await openViewer(page, `/e/7q4-k29`);
  await page.locator("#railServers").click();
  await page.locator(`#viewServer_${OSM}`).click();
  await page.locator("#serverParts").getByRole("tab", { name: part }).click();
}

// 406: as the phone's Credits: the server's own line first, each field saved as it is typed
test("a server's credits are included, changed and taken away", async ({ page }) => {
  await openPart(page, "General");
  const credits = page.locator("#serverCredits");
  await expect(credits.locator("#serverCredit_holder")).toHaveCount(0);
  await credits.getByRole("switch", { name: "Include credits" }).click({ force: true });
  await expect(credits.locator("#serverCredit_holder")).toHaveValue("OpenTopoMap");
  const saved = page.waitForRequest((one) => one.url().includes("credit=") && one.url().includes("CC"));
  await credits.locator("#serverCredit_license").fill("CC BY-SA 3.0");
  await credits.locator("#serverCredit_license").press("Enter");
  expect(JSON.parse(new URL((await saved).url()).searchParams.get("credit"))).toEqual({
    holder: "OpenTopoMap",
    source_url: "https://tile.opentopomap.org",
    license: "CC BY-SA 3.0",
  });
  await credits.getByRole("switch", { name: "Written with ©" }).click({ force: true });
  await expect(credits.getByText("© OpenTopoMap")).toHaveCount(0);
  await credits.screenshot({ path: "test-results/server-credits.png" });
  await credits.getByRole("switch", { name: "Include credits" }).click({ force: true });
  await expect(credits.locator("#serverCredit_holder")).toHaveCount(0);
});

// 406: the choice is the phone's, so the page shows what it answered
test("a server is kept off iCloud from its Sharing", async ({ page }) => {
  await openPart(page, "Sharing");
  const box = page.getByRole("switch", { name: "Carry it in iCloud" });
  await expect(box).toBeChecked();
  await box.click({ force: true });
  await expect(box).not.toBeChecked();
  await page.locator("#serverSharing").screenshot({ path: "test-results/server-sharing.png" });
  await page.locator("#serverParts").getByRole("tab", { name: "Layers" }).click();
  await page.locator("#serverParts").getByRole("tab", { name: "Sharing" }).click();
  await expect(box).not.toBeChecked();
});

// 406: a new map of the server's own, then the same again onto a map that is there
test("every layer goes to a new map and to one of the maps", async ({ page }) => {
  await openPart(page, "Layers");
  const every = page.locator("#serverAddEvery");
  await every.locator("[data-every-map=new]").click();
  await expect(page.locator("#serverEverySaid")).toHaveText("Layers added to “OpenTopoMap”: 1.");
  await expect(page.locator("#serverTitle")).toHaveText("OpenTopoMap");
  await every.locator("[data-every-map]", { hasText: "OpenTopoMap" }).click();
  await expect(page.locator("#serverEverySaid")).toHaveText("Layers added to “OpenTopoMap”: 1.");
  await every.screenshot({ path: "test-results/server-every.png" });
});
