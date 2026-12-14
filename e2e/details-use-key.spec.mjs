import { test, expect } from "@playwright/test";
import { openViewer, phone, pickPart, reset, layerPart } from "./phone.mjs";

const layer = "6F1E2A10-0000-4000-8000-0000000000A5";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "laid-out-layer");
});

const sent = (page) =>
  page
    .waitForRequest((request) => request.url().includes("/edit?"))
    .then((request) => Object.fromEntries(new URL(request.url()).searchParams));

// 313 a text block's Use chips add a key to its value, as the app's FeatureKeyField does.
test("a Use key chip adds the layer's key to a text block", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator("input[value='Trams']") });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Styling");
  await page.locator(`[data-options='${layer}'] [data-layer-details]`).click();
  const panel = page.locator("#details");
  await panel.locator(".layout-pane").waitFor();
  await pickPart(page, "Text");
  const text = panel.locator(".settings-pane .layout-block[data-handle='t1']");
  const chips = text.locator(".key-chips");

  await expect(chips.getByRole("button", { name: /^Use note/ })).toHaveAttribute("aria-pressed", "true");
  await expect(chips.getByRole("button", { name: /^Use line/ })).toHaveAttribute("aria-pressed", "false");

  const asked = sent(page);
  await chips.getByRole("button", { name: /^Use line/ }).click();
  expect(await asked).toMatchObject({ layer, details: "edit", was: "t1", value: "{note} {line}" });
  await expect(text.getByRole("textbox", { name: "Value" })).toHaveValue("{note} {line}");
  await expect(chips.getByRole("button", { name: /^Use line/ })).toHaveAttribute("aria-pressed", "true");
});
