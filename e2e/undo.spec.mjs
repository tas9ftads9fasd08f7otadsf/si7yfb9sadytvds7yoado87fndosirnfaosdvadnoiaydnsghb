import { test, expect } from "@playwright/test";
import { editTab, openViewer, phone, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

const TATRAS = "6F1E2A10-0000-4000-8000-000000000001";

async function openGeneral(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await editTab(page, "General");
}

const nameField = (page) => page.locator("#editBody").getByRole("textbox", { name: "Name", exact: true });

async function rename(page, name) {
  await nameField(page).fill(name);
  await nameField(page).press("Enter");
  await expect(page.locator("#editSub")).toHaveText(name);
  await nameField(page).blur();
}

// 377 the browser's own edits go back by the button or the keys, and forward again
test("Undo and Redo take a rename back and make it again", async ({ page }) => {
  await openGeneral(page);
  const was = await page.locator("#editSub").textContent();
  const undo = page.getByRole("button", { name: "Undo" });
  await expect(undo).toBeDisabled();
  await rename(page, "Peaks");
  await rename(page, "Ridges");
  await undo.click();
  await expect(page.locator("#editSub")).toHaveText("Peaks");
  await expect(nameField(page)).toHaveValue("Peaks");
  await page.keyboard.press("Control+z");
  await expect(page.locator("#editSub")).toHaveText(was);
  await expect(undo).toBeDisabled();
  await page.keyboard.press("Control+y");
  await expect(page.locator("#editSub")).toHaveText("Peaks");
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(page.locator("#editSub")).toHaveText("Ridges");
  await expect(page.getByRole("button", { name: "Redo" })).toHaveCount(0);
});

// 377 a text field keeps its own undo
test("the keys leave a focused text field alone", async ({ page }) => {
  await openGeneral(page);
  await rename(page, "Peaks");
  await nameField(page).focus();
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  await expect(page.locator("#editSub")).toHaveText("Peaks");
});

// 377 a change made on the phone is never overwritten
test("an undo after the phone changed the map says so and changes nothing", async ({ page, request }) => {
  await openGeneral(page);
  await rename(page, "Peaks");
  await phone(request, "renamed-on-phone", { id: TATRAS, name: "On the phone" });
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#notice")).toContainText("changed since");
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
});

// 377 a phone without undo gets no button and no shortcut
test("an older phone offers no Undo", async ({ page, request }) => {
  await phone(request, "without-undo");
  await openGeneral(page);
  await rename(page, "Peaks");
  await page.keyboard.press("Control+z");
  await expect(page.locator("#editUndo")).toHaveCount(0);
  await expect(page.locator("#editSub")).toHaveText("Peaks");
});
