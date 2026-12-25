import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, pickPart, reset } from "./phone.mjs";

const TATRAS = "6F1E2A10-0000-4000-8000-000000000001";
const SKI = "6F1E2A10-0000-4000-8000-0000000000F1";
const LAID_OUT = "6F1E2A10-0000-4000-8000-0000000000A5";
const BULLETIN = "6F1E2A10-0000-4000-8000-0000000000AC";
const MOST_STOPS = 250;

test.beforeEach(async ({ page, request }) => {
  await reset(request);
  await page.emulateMedia({ reducedMotion: "reduce" });
});

const focused = (page, selector) => expect(page.locator(selector)).toBeFocused();

/** Tabs once through the page, or the window open over it: the controls on screen no Tab reached, and those that show no focus. */
async function tabThrough(page) {
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.__reached = new Set();
  });
  const unseen = new Set();
  let ends = 0;
  for (let step = 0; step < MOST_STOPS; step += 1) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const at = document.activeElement;
      if (at === document.body) return "end";
      if (window.__reached.has(at)) return null;
      window.__reached.add(at);
      const looks = () =>
        [at, at.parentElement, at.previousElementSibling, at.nextElementSibling]
          .flatMap((one) => (one ? [getComputedStyle(one), getComputedStyle(one, "::after")] : []))
          .map((css) =>
            [css.outlineStyle, css.outlineWidth, css.boxShadow, css.borderColor, css.backgroundColor].join(),
          )
          .join("|");
      const focusedLook = looks();
      at.blur();
      const isSeen = looks() !== focusedLook;
      at.focus({ focusVisible: true });
      return { name: at.id || at.getAttribute("aria-label") || at.textContent.trim(), isSeen };
    });
    if (!stop) break;
    // Tab starts from the last click, so the page's end is passed once before every control is met
    if (stop === "end") {
      ends += 1;
      if (ends > 1) break;
      continue;
    }
    if (!stop.isSeen) unseen.add(stop.name);
  }
  // a label on screen stands for its field, which a hidden one leaves to the mouse
  const missed = await page.evaluate(() =>
    [
      ...(document.querySelector("dialog[open]") ?? document).querySelectorAll(
        "a[href], button, input, select, textarea, summary, label, [tabindex='0']",
      ),
    ]
      .filter((one) => one.checkVisibility({ visibilityProperty: true }))
      .map((one) => (one.matches("label") ? one.control : one))
      .filter((one) => one && !one.disabled && !window.__reached.has(one))
      .map((one) => one.id || one.getAttribute("aria-label") || one.textContent.trim()),
  );
  return { missed, unseen: [...unseen] };
}

const EVERY_ONE = { missed: [], unseen: [] };

// 340 a control Tab skips, or one that shows no focus, is lost to whoever has no mouse
for (const address of [
  `/maps/${TATRAS}`,
  "/maps",
  `/maps/${TATRAS}/edit/layers`,
  `/maps/${TATRAS}/edit/general`,
  `/maps/${TATRAS}/edit/styling`,
  "/saved",
  "/data/layers",
  "/servers",
  "/settings",
]) {
  test(`Tab reaches every control of ${address}, each showing its focus`, async ({ page }) => {
    await openViewer(page, "/e/7q4-k29");
    await page.goto(address);
    await page.waitForLoadState("networkidle");
    expect(await tabThrough(page)).toEqual(EVERY_ONE);
  });
}

// 340
test("the rail and the map picker open their screens by Enter", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  for (const [item, screen] of [
    ["#railData", "#data"],
    ["#railSettings", "#settings"],
    ["#railMaps", "#maps"],
    ["#mapPicker", "#maps"],
  ]) {
    await page.locator(item).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(screen)).toBeVisible();
    await focused(page, item);
  }
  await page.locator("#railSearch").focus();
  await page.keyboard.press("Enter");
  await focused(page, "#search");
});

// 340 bug: Escape shut the list only from its button, and a picked style left focus nowhere
test("the style switcher is opened, picked from and shut by keyboard", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#switcherButton").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#switcherPanel")).toBeVisible();
  await page.keyboard.press("Tab");
  await focused(page, "#switcherStyle");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await focused(page, "#switcherPanel [role=option]:first-child");
  await page.keyboard.press("Escape");
  await expect(page.locator("#switcherPanel [role=listbox]")).toHaveCount(0);
  await focused(page, "#switcherStyle");

  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator("#switcherStyle")).toHaveText("Winter");
  await focused(page, "#switcherStyle");

  await page.keyboard.press("Tab");
  const layer = page.locator("#switcherPanel [role=switch]").first();
  await expect(layer).toBeFocused();
  const wasOn = await layer.isChecked();
  await page.keyboard.press("Space");
  await expect(layer).toBeChecked({ checked: !wasOn });
  await page.keyboard.press("Escape");
  await expect(page.locator("#switcherPanel")).toHaveCount(0);
  await focused(page, "#switcherButton");
});

// 340
test("Edit map's tabs and a layer in it open and shut by keyboard", async ({ page, request }) => {
  await phone(request, "ski-and-rail");
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").focus();
  await page.keyboard.press("Enter");
  for (const tab of ["general", "styling", "sharing", "offline", "layers"]) {
    await page.locator(`#editTab-${tab}`).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(`#editTab-${tab}`)).toHaveAttribute("aria-selected", "true");
    await focused(page, `#editTab-${tab}`);
  }
  const row = page.locator(`#editBody [data-layer='${SKI}']`);
  const opener = row.locator(".icon-button.settings");
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(opener).toHaveAttribute("aria-expanded", "true");
  await expect(opener).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(row.getByRole("tab", { name: "General" })).toBeFocused();
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(opener).toHaveAttribute("aria-expanded", "false");
  await expect(opener).toBeFocused();
});

// 340 bug: Escape in Add layer's window also shut the Edit map it was opened from
test("Add layer's window takes focus, keeps it, and gives it back to Edit map", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.goto(`/maps/${TATRAS}/edit/layers`);
  await page.locator("#addLayer").focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Add layer" });
  await expect(dialog).toBeVisible();
  const controls = await dialog.locator("button, input, select, textarea").count();
  for (let step = 0; step < controls + 3; step += 1) {
    // past its last control focus leaves the page for the browser, never the page behind the window
    expect(
      await dialog.evaluate((box) => box.contains(document.activeElement) || document.activeElement === document.body),
    ).toBe(true);
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#editBody")).toBeVisible();
  await focused(page, "#addLayer");
});

// 340
test("Tab reaches every part and setting of a layer's Details", async ({ page, request }) => {
  await phone(request, "laid-out-layer");
  await phone(request, "request-button");
  await openViewer(page, "/e/7q4-k29");
  await page.goto(`/maps/${TATRAS}/layers/${LAID_OUT}/details`);
  await pickPart(page, "Action buttons");
  expect(await tabThrough(page)).toEqual(EVERY_ONE);
});

// 340
test("Tab reaches every tick and field of an avalanche layer's Data", async ({ page, request }) => {
  await phone(request, "avalanche-layer");
  await openViewer(page, "/e/7q4-k29");
  await page.goto(`/maps/${TATRAS}/edit/layers`);
  const row = page.locator(`#editBody [data-layer='${BULLETIN}']`);
  await row.locator(".icon-button.settings").click();
  await layerPart(row, "Data");
  await row.getByRole("group", { name: "Continents" }).waitFor();
  expect(await tabThrough(page)).toEqual(EVERY_ONE);
});

// 340 bug: the file and picture pickers were labels of hidden fields, which only a mouse opened
test("Add layer's file is chosen by keyboard", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.goto(`/maps/${TATRAS}/edit/layers`);
  await page.locator("#addLayer").click();
  await page.locator("#addFrom-file").click();
  expect(await tabThrough(page)).toEqual(EVERY_ONE);
  await page.locator("#layerFile").focus();
  const asked = page.waitForEvent("filechooser");
  await page.keyboard.press("Space");
  await asked;
});

// 340 bug: Tab walked from the gate into the page dimmed behind it, until the phone lets the browser in
test("the gate keeps Tab off the page behind it until it opens", async ({ page, request }) => {
  await phone(request, "asks-first", { on: "1" });
  await page.goto("/");
  await expect(page.locator("#gate")).toBeVisible();
  for (let step = 0; step < 5; step += 1) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  }
  const [guest] = (await phone(request, "guests")).guests;
  await phone(request, "admit", { id: guest.id });
  await expect(page.locator("#gate")).toBeHidden({ timeout: 8000 });
  await page.locator("#railMaps").focus();
  await focused(page, "#railMaps");
});
