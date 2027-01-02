import { test, expect } from "@playwright/test";
import { addFrom, openViewer, reset } from "./phone.mjs";

const address = "https://gp.example.org/arcgis/rest/services/Tools/GPServer";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function openTasks(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, "tile");
  await page.locator("#tileAddress").fill(address);
  await page.locator("#addTiles").click();
  await expect(page.locator("#gpTasks")).toBeVisible();
}

// 412: the only task that can run is ticked; its run takes the map's centre and adds a layer.
test("a geoprocessing task runs and its result joins the map", async ({ page }) => {
  await openTasks(page);
  await expect(page.locator("[data-gp-task=Reach]")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#gpTasks .dimmed")).toContainText("not a map");
  const asked = page.waitForRequest((request) => request.method() === "POST" && request.url().includes("/run-gp?"));
  await page.locator("#runGP").click();
  await expect(page.locator("#runGP")).toBeDisabled();
  const sent = new URL((await asked).url()).searchParams;
  expect(sent.get("task")).toBe("Reach");
  expect(Number.isFinite(Number(sent.get("lon")))).toBe(true);
  await expect(page.locator("#editBody input[value='Tools']")).toHaveCount(1, { timeout: 15_000 });
  await expect(page.locator("#gpTasks")).toHaveCount(0);
});

// 412: a job that fails says the service's words and may be run again.
test("a failed run says why", async ({ page }) => {
  await openTasks(page);
  await page.locator("#gpInput_far").fill("fail");
  await page.locator("#runGP").click();
  await expect(page.locator("#gpFailed")).toContainText("did not finish", { timeout: 15_000 });
  await expect(page.locator("#runGP")).toBeEnabled();
});
