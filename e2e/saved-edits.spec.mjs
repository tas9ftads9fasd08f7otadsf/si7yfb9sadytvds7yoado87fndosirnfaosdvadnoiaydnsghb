import { test, expect } from "@playwright/test";
import { openViewer, phone, reset } from "./phone.mjs";

const HUT = "5A1E1000-0000-4000-8000-000000000001";
const TRAIL = "5A1E1000-0000-4000-8000-000000000002";
const LAKE = "5A1E1000-0000-4000-8000-000000000003";
const SPRING = "5A1E1000-0000-4000-8000-000000000004";

const row = (page, id) => page.locator(`[data-saved="${id}"]`);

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
const held = (request) => phone(request, "saved-rows");

// 308 a phone that takes edits shows the tools; one that does not (the older app) shows none
test("the tools are there for a phone that takes edits, and not for an older one", async ({ page, request }) => {
  await openSaved(page);
  await expect(page.locator("#savedTools").getByRole("button", { name: "New folder" })).toBeVisible();
  await expect(page.locator("#savedTools").getByRole("button", { name: "Select" })).toBeVisible();
  await phone(request, "saved", { editable: "0" });
  await page.reload();
  await page.locator("#savedPage .group").waitFor();
  await expect(page.locator("#savedTools")).toHaveCount(0);
});

// 308 a place is edited in the panel: name, category, note, icon and its folder, sent as the phone reads them
test("a place's name, category, note, icon and folder are changed in the panel", async ({ page, request }) => {
  await openSaved(page);
  await row(page, HUT).click();
  await page.locator("#savedEdit").click();
  await expect(page.locator("#savedName")).toHaveValue("Chata pri Zelenom plese");
  await page.locator("#savedName").fill("Zelene pleso hut");
  await page.locator("#savedCategory").fill("Cabin");
  await page.locator("#savedNote").fill("Water at the back door\nOpen all year");
  await page.locator("#savedEditor").getByRole("button", { name: "drop.fill" }).first().click();
  await page.locator("#savedFolderOf").selectOption({ label: "Unfiled" });
  await page.locator("#savedEditSave").click();
  await expect(page.locator("#savedEditor")).toHaveCount(0);
  await expect(page.locator("#placePanel").getByRole("heading", { name: "Zelene pleso hut" })).toBeVisible();
  await expect(page.locator("#placePanel")).toContainText("Open all year");
  await expect(row(page, HUT)).toContainText("Zelene pleso hut");
  await expect(row(page, HUT)).toContainText("Cabin");
  const [edit, move] = await asked(request);
  expect(edit.body).toEqual({
    name: "Zelene pleso hut",
    category: "Cabin",
    note: "Water at the back door\nOpen all year",
    symbol: "drop.fill",
  });
  expect(move.path).toBe("move");
  expect(move.body).toEqual({ ids: [HUT], folder: null });
  const { rows } = await held(request);
  expect(rows.find((one) => one.id === HUT)).toMatchObject({ name: "Zelene pleso hut", symbol: "drop.fill" });
  expect(rows.find((one) => one.id === HUT).folderID).toBeUndefined();
});

// 308 emptying the note and the category clears them on the phone
test("an emptied note and category are cleared", async ({ page, request }) => {
  await openSaved(page);
  await row(page, LAKE).click();
  await page.locator("#savedEdit").click();
  await page.locator("#savedNote").fill("");
  await page.locator("#savedEditSave").click();
  await expect(page.locator("#savedEditor")).toHaveCount(0);
  await expect(page.locator("#placePanel .feature-note")).toHaveCount(0);
  const [edit] = await asked(request);
  expect(edit.body).toEqual({ note: "" });
});

// 308 Delete asks first, as the app does, and the place leaves the list and the panel closes
test("a place is deleted after the question", async ({ page, request }) => {
  await openSaved(page);
  await row(page, SPRING).click();
  await page.locator("#savedEdit").click();
  await page.locator("#savedDelete").click();
  await expect(page.locator("#savedDeleteAsk")).toContainText("Delete 1 saved?");
  await page.locator("#savedDeleteAsk").getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("#savedDelete")).toBeVisible();
  expect(await asked(request)).toEqual([]);
  await page.locator("#savedDelete").click();
  await page.locator("#savedDeleteYes").click();
  await expect(row(page, SPRING)).toHaveCount(0);
  await expect(page.locator("#placePanel")).toHaveCount(0);
  await expect(page.locator("#savedCount")).toHaveText("3 saved");
  expect(new URL(page.url()).pathname).toBe("/saved");
});

// 308 a place of a folder someone shared is read only: no Edit, no tick
test("a place in a folder that is read only offers no edit", async ({ page }) => {
  await openSaved(page);
  await row(page, TRAIL).click();
  await expect(page.locator("#placePanel").getByRole("heading", { name: "Tatranska magistrala" })).toBeVisible();
  await expect(page.locator("#savedEdit")).toHaveCount(0);
  await page.locator("#savedSelect").click();
  await expect(row(page, TRAIL).locator(".saved-pick")).toHaveCount(0);
  await expect(row(page, HUT).locator(".saved-pick")).toHaveCount(1);
});

// 308 a folder is made, renamed and deleted keeping its places unfiled
test("a folder is made, renamed and deleted with its places kept", async ({ page, request }) => {
  await openSaved(page);
  await page.locator("#savedNewFolder").click();
  await page.locator("#savedNewForm-name").fill("Ski");
  await page.locator("#savedNewForm-yes").click();
  await expect(page.locator("#savedNewForm")).toHaveCount(0);
  await expect(page.locator("#savedFolder option", { hasText: "Ski" })).toHaveCount(1);
  await page.locator("#savedFolder").selectOption({ label: "Ski" });
  await page.locator("#savedRenameFolder").click();
  await page.locator("#savedRenameForm-name").fill("Winter");
  await page.locator("#savedRenameForm-yes").click();
  await expect(page.locator("#savedFolder option", { hasText: "Winter" })).toHaveCount(1);
  await page.locator("#savedFolder").selectOption({ label: "Tatras" });
  await expect(page.locator("#savedRenameFolder")).toBeVisible();
  await page.locator("#savedDeleteFolder").click();
  await expect(page.locator("#savedDeleteFolderAsk")).toContainText("Delete Tatras?");
  await page.locator("#savedKeepFeatures").click();
  await expect(page.locator("#savedFolder option", { hasText: "Tatras" })).toHaveCount(0);
  await expect(page.locator("#savedFolder")).toHaveValue("all");
  await expect(row(page, HUT)).toBeVisible();
  await expect(row(page, HUT)).not.toContainText("Tatras");
  const sent = await asked(request);
  expect(sent.map((one) => one.path)).toEqual([
    "folders",
    expect.stringMatching(/^folders\//),
    expect.stringMatching(/\/delete$/),
  ]);
  expect(sent[2].query).toBe("?features=keep");
});

// 308 deleting a folder with its places takes them off the list
test("a folder is deleted with its places", async ({ page }) => {
  await openSaved(page);
  await page.locator("#savedFolder").selectOption({ label: "Tatras" });
  await page.locator("#savedDeleteFolder").click();
  await page.locator("#savedDeleteFeatures").click();
  await expect(row(page, HUT)).toHaveCount(0);
  await expect(page.locator("#savedCount")).toHaveText("3 saved");
});

// 308 a folder the phone's person only reads, or has shared, offers no rename or delete
test("a folder someone else shared offers neither rename nor delete", async ({ page }) => {
  await openSaved(page);
  await page.locator("#savedFolder").selectOption({ label: "Hikes of Rita" });
  await expect(page.locator("#savedNewFolder")).toBeVisible();
  await expect(page.locator("#savedRenameFolder")).toHaveCount(0);
  await expect(page.locator("#savedDeleteFolder")).toHaveCount(0);
});

// 308 Select, tick, Move to a folder: one call for the lot
test("the ticked places move to a folder in one call", async ({ page, request }) => {
  await openSaved(page);
  await page.locator("#savedSelect").click();
  await expect(page.locator("#savedMove")).toBeDisabled();
  await row(page, SPRING).click();
  await row(page, LAKE).click();
  await page.locator("#savedMoveTo").selectOption({ label: "Tatras" });
  await page.locator("#savedMove").click();
  await expect(page.locator("#savedSelection")).toHaveCount(0);
  await page.locator("#savedFolder").selectOption({ label: "Tatras" });
  await expect(page.locator("[data-saved]")).toHaveCount(3);
  const [move] = await asked(request);
  expect(move.path).toBe("move");
  expect(move.body.ids.sort()).toEqual([LAKE, SPRING].sort());
  expect(move.body.folder).toBe((await held(request)).folders[0].id);
});

// 308 Select, tick, Delete: the question counts them, and Cancel leaves them
test("the ticked places are deleted after the question", async ({ page }) => {
  await openSaved(page);
  await page.locator("#savedSelect").click();
  await row(page, SPRING).click();
  await row(page, LAKE).click();
  await page.locator("#savedDeleteSelected").click();
  await expect(page.locator("#savedDeleteSelectedAsk")).toContainText("Delete 2 saved?");
  await page.locator("#savedDeleteSelectedAsk").getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("[data-saved]")).toHaveCount(4);
  await page.locator("#savedDeleteSelected").click();
  await page.locator("#savedDeleteSelectedYes").click();
  await expect(page.locator("[data-saved]")).toHaveCount(2);
  await expect(page.locator("#savedCount")).toHaveText("2 saved");
  await expect(page.locator("#savedSelection")).toHaveCount(0);
});

// 308 a failure on the phone shows its words and changes nothing on the page
test("a failed save says so and leaves the place as it was", async ({ page, request }) => {
  await openSaved(page);
  await phone(request, "saved", { editable: "1", failing: "1" });
  await row(page, SPRING).click();
  await page.locator("#savedEdit").click();
  await page.locator("#savedName").fill("Warm spring");
  await page.locator("#savedEditSave").click();
  await expect(page.getByText("The phone could not save that")).toBeVisible();
  await expect(page.locator("#savedName")).toHaveValue("Warm spring");
  await expect(row(page, SPRING)).toContainText("Spring");
});
