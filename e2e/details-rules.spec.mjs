import { test, expect } from "@playwright/test";
import { openViewer, phone, pickPart, reset, layerPart } from "./phone.mjs";

const layer = "6F1E2A10-0000-4000-8000-0000000000A6";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "picture-layer");
});

const sent = (page) =>
  page
    .waitForRequest((request) => request.url().includes("/edit?"))
    .then((request) => Object.fromEntries(new URL(request.url()).searchParams));

async function openLayout(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator("input[value='Stops']") });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Details");
  await page.locator(`[data-options='${layer}'] [data-layer-details]`).click();
  await page.locator("#details .layout-pane").waitFor();
  return page.locator("#details");
}

// 260 Show when: Always, Only when or Hide when, each sent whole with the block's place and handle.
test("a text block is shown only when a rule holds, and the preview follows", async ({ page }) => {
  const panel = await openLayout(page);
  await pickPart(page, "Text");
  const preview = panel.locator(".details-preview");
  await expect(preview).toContainText("Detour");
  await expect(panel.getByRole("button", { name: "Rules: Always" })).toBeVisible();
  await panel.getByRole("button", { name: "Rules: Always" }).click();

  let asked = sent(page);
  await panel.getByRole("combobox", { name: "Show when" }).selectOption("show");
  expect(await asked).toMatchObject({
    layer,
    details: "showWhen",
    section: "0",
    block: "2",
    was: "t1",
    mode: "show",
    rules: "[]",
  });
  await expect(panel.getByRole("button", { name: "Rules: Only when · 0 rules" })).toBeVisible();

  asked = sent(page);
  await panel.getByRole("button", { name: "Add a rule" }).click();
  expect(JSON.parse((await asked).rules)).toEqual([{ key: "line", op: "is", value: "" }]);

  // each pick settles on what the phone then says, so the next change starts from it
  await panel.getByRole("combobox", { name: "Key 1" }).selectOption("delay");
  await expect(panel.getByRole("combobox", { name: "Key 1" })).toHaveValue("delay");
  await panel.getByRole("combobox", { name: "Operator 1" }).selectOption("greaterThan");
  await expect(panel.getByRole("combobox", { name: "Operator 1" })).toHaveValue("greaterThan");
  asked = sent(page);
  const value = panel.getByRole("textbox", { name: "Value of rule 1" });
  await value.fill("0");
  await value.press("Enter");
  expect(JSON.parse((await asked).rules)).toEqual([{ key: "delay", op: "greaterThan", value: "0" }]);

  // the first point is 5 minutes late, so it shows the text; the second is on time
  const check = panel.getByRole("group", { name: "Check with a point" });
  await expect(check.locator("li").first()).toHaveAttribute("data-holds", "yes");
  await expect(check).toContainText("This point shows the block");
  await expect(preview).toContainText("Detour");
  await check.getByRole("button", { name: "Another" }).click();
  await expect(check.locator("li").first()).toHaveAttribute("data-holds", "no");
  await expect(check).toContainText("does not hold");
  await expect(check).toContainText("This point hides the block");
});

// 260 Hide when turns the check round, and Any rule needs only one of the rules.
test("Hide when and Any rule are sent and checked", async ({ page }) => {
  const panel = await openLayout(page);
  await pickPart(page, "Text");
  await panel.getByRole("button", { name: "Rules: Always" }).click();
  await panel.getByRole("combobox", { name: "Show when" }).selectOption("hide");
  await panel.getByRole("button", { name: "Add a rule" }).click();
  await panel.getByRole("combobox", { name: "Key 1" }).selectOption("type");
  await expect(panel.getByRole("combobox", { name: "Key 1" })).toHaveValue("type");
  const typed = panel.getByRole("textbox", { name: "Value of rule 1" });
  await typed.fill("TRAM");
  await typed.press("Enter");
  await panel.getByRole("button", { name: "Add a rule" }).click();
  await panel.getByRole("combobox", { name: "Key 2" }).selectOption("note");
  await expect(panel.getByRole("combobox", { name: "Key 2" })).toHaveValue("note");
  await panel.getByRole("combobox", { name: "Operator 2" }).selectOption("isEmpty");
  await expect(panel.getByRole("combobox", { name: "Operator 2" })).toHaveValue("isEmpty");

  const asked = sent(page);
  await panel.getByRole("combobox", { name: "Match" }).selectOption("any");
  expect(await asked).toMatchObject({ mode: "hide", match: "any" });
  await expect(panel.getByRole("button", { name: "Rules: Hide when · 2 rules" })).toBeVisible();

  // case-insensitive text: "TRAM" is the first point's tram, so it is hidden
  const check = panel.getByRole("group", { name: "Check with a point" });
  await expect(check.locator("li").first()).toHaveAttribute("data-holds", "yes");
  await expect(check).toContainText("This point hides the block");
  await expect(panel.locator(".details-preview")).not.toContainText("Detour");

  // a rule that takes no value has no value field, and Always takes every rule away
  await expect(panel.getByRole("textbox", { name: "Value of rule 2" })).toHaveCount(0);
  const cleared = sent(page);
  await panel.getByRole("combobox", { name: "Show when" }).selectOption("always");
  expect(await cleared).toMatchObject({ details: "showWhen", mode: "" });
  await expect(panel.getByRole("button", { name: "Rules: Always" })).toBeVisible();
  await expect(panel.locator(".details-preview")).toContainText("Detour");
});

// 260 a custom button has a Rules row too, and the layout list counts blocks with rules on Edit layer.
test("a custom button takes rules, and Edit layer counts the blocks with rules", async ({ page }) => {
  const panel = await openLayout(page);
  await page.locator("#details .layout-pane .part-card[data-card='actions']").click();
  const button = panel.locator(".button-fields[data-button='b1']");
  await button.getByRole("button", { name: "Rules: Always" }).click();

  const asked = sent(page);
  await button.getByRole("combobox", { name: "Show when" }).selectOption("show");
  expect(await asked).toMatchObject({ layer, details: "showWhen", button: "b1", mode: "show" });
  await button.getByRole("button", { name: "Add a rule" }).click();

  await panel.locator("#detailsBack").click();
  await expect(page.locator(`[data-options='${layer}'] [data-layer-details]`)).toContainText("1 with rules");
});

// 260 an older phone sends no flag, so no block has a Rules row
test("a layer the phone takes no rules for has no Rules row", async ({ page, request }) => {
  await phone(request, "laid-out-layer");
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator("input[value='Trams']") });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Details");
  await page.locator("[data-options='6F1E2A10-0000-4000-8000-0000000000A5'] [data-layer-details]").click();
  await page.locator("#details .layout-pane").waitFor();
  await pickPart(page, "Text");
  await expect(page.locator("#details .rules")).toHaveCount(0);
});

// 375 the second change waits for the phone while the first is read back; the third must carry both.
test("a quick second change is kept while the phone still answers", async ({ page }) => {
  const panel = await openLayout(page);
  await pickPart(page, "Text");
  await panel.getByRole("button", { name: "Rules: Always" }).click();
  await panel.getByRole("combobox", { name: "Show when" }).selectOption("show");
  await expect(panel.getByRole("button", { name: "Rules: Only when · 0 rules" })).toBeVisible();

  let release;
  const released = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/edit?*match=any*",
    async (route) => {
      await released;
      await route.continue();
    },
    { times: 1 },
  );
  const firstRead = page.waitForResponse((response) => response.url().includes("/layer-options"));
  await panel.getByRole("button", { name: "Add a rule" }).click();
  await panel.getByRole("combobox", { name: "Match" }).selectOption("any");
  await firstRead;
  await expect(panel.getByRole("combobox", { name: "Match" })).toHaveValue("any");

  const asked = sent(page);
  await panel.getByRole("combobox", { name: "Operator 1" }).selectOption("hasValue");
  const third = await asked;
  expect(third.match).toBe("any");
  expect(JSON.parse(third.rules)).toEqual([{ key: "line", op: "hasValue", value: "" }]);
  release();
  await expect(panel.getByRole("button", { name: "Rules: Only when · 1 rules" })).toBeVisible();
});
