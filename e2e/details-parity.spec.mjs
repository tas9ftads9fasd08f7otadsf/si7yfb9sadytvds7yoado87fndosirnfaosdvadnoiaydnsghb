import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const layer = "6F1E2A10-0000-4000-8000-0000000000A5";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "laid-out-layer");
  await phone(request, "details-parity");
});

async function openLayout(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator("input[value='Trams']") });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Details");
  await page.locator(`[data-options='${layer}'] [data-layer-details]`).click();
  await page.locator("#details .layout-pane").waitFor();
  return page.locator("#details");
}

const sent = (page) =>
  page
    .waitForRequest((request) => request.url().includes("/edit?"))
    .then((request) => Object.fromEntries(new URL(request.url()).searchParams));

// 309 the app's Reset puts the layer's own layout back, asked twice
test("Reset is asked twice and puts the layer's own layout back", async ({ page, request }) => {
  const panel = await openLayout(page);
  await expect(panel.locator("[data-block='app']")).toHaveCount(1);
  await panel.getByRole("button", { name: /^Reset Details/ }).click();
  await expect(panel.getByRole("button", { name: "Tap again to reset Details" })).toBeVisible();
  expect(await (await request.get("/__test/details-resets")).json()).toBe(0);
  const asked = sent(page);
  await panel.getByRole("button", { name: "Tap again to reset Details" }).click();
  expect(await asked).toMatchObject({ layer, details: "reset" });
  await expect(panel.locator("[data-block='app']")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: /^Reset Details/ })).toBeVisible();
  expect(await (await request.get("/__test/details-resets")).json()).toBe(1);
});

// 309 Add content offered the Connection card to the app's picker only
test("the Connection card is added from Add content", async ({ page }) => {
  const panel = await openLayout(page);
  await panel.locator("[data-section='0'] .add-content-toggle").click();
  await panel.getByRole("combobox", { name: "Add content" }).selectOption("connectionCard");
  const add = panel.locator(".add-content").getByRole("button", { name: "Add content" });
  // an empty card is not kept, so it is added with the key of its delay
  await expect(add).toBeDisabled();
  await panel.getByRole("combobox", { name: "Delay in minutes" }).fill("{delay}");
  const asked = sent(page);
  await add.click();
  expect(await asked).toMatchObject({ layer, details: "add", kind: "connectionCard", section: "0", value: "{delay}" });
  await expect(panel.locator("[data-block='connectionCard']")).toHaveCount(1);
});

// 309 Get in touch lists its keys, and Set its keys turns it into rows as the app's page does
test("Get in touch lists its keys and Set its keys turns it into rows", async ({ page }) => {
  const panel = await openLayout(page);
  await panel.locator("[data-block='app'] .part-card").click();
  const keys = panel.locator(".settings-pane .part-keys");
  await expect(keys.locator("li")).toHaveCount(2);
  await expect(keys).toContainText("{phone}");
  const asked = sent(page);
  await keys.getByRole("button", { name: "Set its keys" }).click();
  expect(await asked).toMatchObject({ layer, details: "partRows", section: "0", block: "2", was: "g1" });
  await expect(panel.locator("[data-block='app']")).toHaveCount(0);
  await expect(panel.locator(".layout-item[data-block='rows']")).toHaveCount(2);
});

// 309 the preview lists every field of its point, to pick keys from
test("the preview lists every field of the sample point", async ({ page, request }) => {
  await phone(request, "layer-samples");
  const panel = await openLayout(page);
  const preview = panel.getByRole("group", { name: "Preview" });
  await expect(preview).toContainText("Line 4 · Feature 1 of 3");
  const toggle = preview.getByRole("button", { name: /^All fields/ });
  await expect(preview.locator(".sample-fields dt")).toHaveCount(0);
  await toggle.click();
  await expect(preview.locator(".sample-fields dt").first()).toBeVisible();
  await expect(preview.locator(".sample-fields")).toContainText("Detour via Main St");
  await expect(preview.locator(".sample-fields")).toContainText("Write a key in braces");
  await panel.screenshot({ path: "test-results/details-parity.png" });
});
