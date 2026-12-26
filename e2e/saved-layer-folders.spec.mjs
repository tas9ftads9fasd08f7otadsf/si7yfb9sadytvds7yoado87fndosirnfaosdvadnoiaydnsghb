import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const saved = "6F1E2A10-0000-4000-8000-0000000000AD";
const huts = "F0000000-0000-4000-8000-000000000001";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "saved-layer");
});

async function openFolders(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator(`#editBody [data-layer='${saved}']`);
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Data");
  return page.locator(`[data-options='${saved}']`).getByRole("group", { name: "Folders" });
}

const ticked = (folders) => folders.locator("[aria-pressed=true]");

// 387: Everything is every folder; the first untick leaves the others, as on the phone.
test("a Saved layer's folders are ticked one by one, or all at once", async ({ page, request }) => {
  const folders = await openFolders(page);
  await expect(ticked(folders)).toHaveText(["Everything", "Huts", "Lakes", "Unfiled"]);
  await folders.getByRole("button", { name: "Huts" }).click();
  await expect(ticked(folders)).toHaveText(["Lakes", "Unfiled"]);
  await folders.getByRole("button", { name: "Everything" }).click();
  await expect(ticked(folders)).toHaveCount(4);
  await folders.getByRole("button", { name: "Everything" }).click();
  await expect(ticked(folders)).toHaveCount(0);
  await folders.getByRole("button", { name: "Unfiled" }).click();
  await expect(ticked(folders)).toHaveText(["Unfiled"]);
  const sent = await phone(request, "saved-folder-edits");
  expect(sent.map((one) => [one.layer, one.savedFolder, one.ticked])).toEqual([
    [saved, huts, "0"],
    [saved, "everything", "1"],
    [saved, "everything", "0"],
    [saved, "00000000-0000-0000-0000-000000000000", "1"],
  ]);
});

// 387: a folder deleted on the phone since the page listed it is refused, and leaves the list.
test("a folder gone from the phone is said and no longer listed", async ({ page, request }) => {
  const folders = await openFolders(page);
  await phone(request, "saved-layer", { gone: "1" });
  await folders.getByRole("button", { name: "Huts" }).click();
  await expect(page.locator("#notice")).toContainText("Edit layer offers no such setting for this layer");
  await expect(ticked(folders)).toHaveText(["Everything", "Lakes", "Unfiled"]);
  await expect(folders.getByRole("button", { name: "Huts" })).toHaveCount(0);
  expect(await phone(request, "saved-folder-edits")).toEqual([]);
});
