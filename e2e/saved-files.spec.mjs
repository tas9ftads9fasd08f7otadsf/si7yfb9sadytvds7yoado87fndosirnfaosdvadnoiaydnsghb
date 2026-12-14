import { test, expect } from "@playwright/test";
import { openViewer, phone, reset } from "./phone.mjs";

const TATRAS = "5A1E0000-0000-4000-8000-000000000001";
const TRAIL = "5A1E1000-0000-4000-8000-000000000002";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "saved", { editable: "1" });
});

async function openSaved(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#railSaved").click();
  await page.locator("#savedPage .group").waitFor();
}

const asked = (request) => phone(request, "saved-requests");

// 318 Export as: the folder shown downloads in the format picked, named as the phone names it
test("a folder is exported as GPX", async ({ page, request }) => {
  await openSaved(page);
  await page.locator("#savedFolder").selectOption(TATRAS);
  await page.locator("#savedExport").click();
  const form = page.getByRole("form", { name: "Export" });
  await form.getByRole("button", { name: "GPX" }).click();
  await expect(page.locator("#savedExportNote")).toHaveText("Areas become outlines, and the look is lost.");
  const download = page.waitForEvent("download");
  await page.locator("#savedExportYes").click();
  expect((await download).suggestedFilename()).toBe("Tatras.gpx");
  expect((await asked(request)).at(-1)).toMatchObject({ path: "export", query: `?format=gpx&folder=${TATRAS}` });
  await expect(page.locator("#savedExportForm")).toHaveCount(0);
});

// 318 Import into a folder: what the file holds first, then its places in a new folder named by the file
test("a file is previewed and imported into a new folder", async ({ page, request }) => {
  await openSaved(page);
  await page.locator("#savedImportFile").setInputFiles({
    name: "Tatry.gpx",
    mimeType: "application/gpx+xml",
    buffer: Buffer.from("<gpx/>"),
  });
  const form = page.getByRole("form", { name: "Import “Tatry”" });
  await expect(form.locator("#savedImportCounts")).toHaveText("1 points · 1 lines");
  await expect(form.locator("#savedImportSkipped")).toHaveText("1 already saved, skipped");
  await form.locator("#savedImportInto").selectOption("unfiled");
  await expect(form.locator("#savedImportSkipped")).toHaveCount(0);
  await form.locator("#savedImportInto").selectOption("new");
  await form.locator("#savedImportName").fill("Peaks");
  await form.locator("#savedImportYes").click();
  await expect(page.locator("#savedImportForm")).toHaveCount(0);
  await expect(page.locator("#savedFolder option", { hasText: "Peaks" })).toHaveCount(1);
  await expect(page.locator("[data-saved]").first()).toContainText("Ridge");
  const last = (await asked(request)).at(-1);
  expect(last).toMatchObject({ path: "import", query: "?file=Tatry.gpx&into=new&folderName=Peaks", bytes: 6 });
});

// 318 a file the phone cannot read says so and imports nothing
test("an unreadable file is refused with the phone's words", async ({ page }) => {
  await openSaved(page);
  await page
    .locator("#savedImportFile")
    .setInputFiles({ name: "odd.kml", mimeType: "text/xml", buffer: Buffer.from("?") });
  await expect(page.locator("#notice")).toContainText("Nothing in this file could be read");
  await expect(page.locator("#savedImportYes")).toBeDisabled();
});

// 318 a place in Rita's read only folder is copied into the person's own Saved
test("a place read only here is saved as a copy", async ({ page, request }) => {
  await openSaved(page);
  await page.locator(`[data-saved="${TRAIL}"]`).click();
  await expect(page.locator("#savedEdit")).toHaveCount(0);
  await page.locator("#placePanel").getByRole("button", { name: "Save a copy" }).click();
  await expect(page.locator("#savedCount")).toContainText("5");
  expect((await asked(request)).at(-1)).toMatchObject({ path: `${TRAIL}/copy`, body: { folder: null } });
});
