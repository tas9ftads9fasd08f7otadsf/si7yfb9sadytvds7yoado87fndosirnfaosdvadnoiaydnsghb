import { test, expect } from "@playwright/test";
import { editTab, openViewer, phone, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

const TATRAS = "6F1E2A10-0000-4000-8000-000000000001";

async function openSharing(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await editTab(page, "Sharing");
}

// 385 Edit map's own Undo stands in the side bar now, so these are the card's alone
const undos = (page) => page.locator("#history").getByRole("button", { name: /^Undo: / });

// 323: a share one may edit lists its changes as the app does, each but the oldest with Undo.
test("the Changes card lists the history and undoes a change once the phone confirms", async ({ page, request }) => {
  await openSharing(page);
  await expect(page.locator("#historyTitle")).toHaveText("Changes");
  const rows = page.locator("#history .row");
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("Added the layer Huts");
  await expect(rows.first()).toContainText("Rita");
  await expect(rows.nth(1)).toContainText("High Tatras");
  await expect(undos(page)).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Undo: Added the layer Huts" })).toHaveCount(1);
  expect((await phone(request, "face-asks")).asks).toBe(0);

  page.once("dialog", (dialog) => dialog.accept());
  await undos(page).first().click();
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText("Undid: Added the layer Huts");
  expect((await phone(request, "face-asks")).asks).toBe(1);
});

// 323: nobody confirms on the phone: 403, the phone's words, nothing changes.
test("an undo nobody confirms on the phone changes nothing", async ({ page, request }) => {
  await phone(request, "face-id", { answer: "0" });
  await openSharing(page);
  page.once("dialog", (dialog) => dialog.accept());
  await undos(page).first().click();
  await expect(page.locator("#notice")).toContainText("Not confirmed on the phone");
  await expect(page.locator("#history .row")).toHaveCount(3);
});

// 323: the page's own question can be declined, and the phone is then not asked.
test("declining the question asks the phone nothing", async ({ page, request }) => {
  await openSharing(page);
  page.once("dialog", (dialog) => dialog.dismiss());
  await undos(page).first().click();
  await expect(page.locator("#history .row")).toHaveCount(3);
  expect((await phone(request, "face-asks")).asks).toBe(0);
});

// 323: while the phone waits for its person, the card says so and takes no second undo.
test("the card says the phone is asking while it waits", async ({ page, request }) => {
  await phone(request, "face-id", { wait: "900" });
  await openSharing(page);
  page.once("dialog", (dialog) => dialog.accept());
  await undos(page).first().click();
  await expect(page.locator("#historyWorking")).toHaveText("Confirm it is you");
  await expect(undos(page).first()).toBeDisabled();
  await expect(page.locator("#history .row")).toHaveCount(4, { timeout: 8000 });
});

// 323: a share one may only read has no card, as Edit map shows none.
test("a reader of the share sees no Changes card", async ({ page, request }) => {
  await phone(request, "share-role", { map: TATRAS, role: "reader" });
  await openSharing(page);
  await page.locator("#people").waitFor();
  await expect(page.locator("#history")).toHaveCount(0);
});
