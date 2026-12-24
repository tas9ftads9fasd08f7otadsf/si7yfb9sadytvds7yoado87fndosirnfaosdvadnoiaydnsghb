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

const reread = (page) => page.waitForResponse((response) => response.url().includes("layer-options"));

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

// 342 a new name made the button a link and took its requests away
test("a request button is renamed, and its requests and PDF are set", async ({ page, request }) => {
  await phone(request, "request-button");
  const panel = await openLayout(page);
  await pickPart(page, "Action buttons");
  const button = panel.locator(".settings-pane .button-fields");
  const requests = button.getByRole("textbox", { name: "Requests" });
  const pdf = button.getByRole("switch", { name: "Show the answer as a PDF" });
  await expect(button.getByRole("combobox", { name: "When tapped" })).toHaveValue("request");
  await expect(requests).toHaveValue(/forms\.example\.org\/pick/);

  let asked = sent(page);
  let read = reread(page);
  await button.getByRole("textbox", { name: "Label" }).fill("Owners");
  await button.getByRole("textbox", { name: "Label" }).press("Enter");
  expect(await asked).toMatchObject({ layer, details: "button", action: "request", label: "Owners" });
  await read;
  await expect(requests).toHaveValue(/forms\.example\.org\/pick/);

  asked = sent(page);
  read = reread(page);
  await button.locator(".switch-row", { hasText: "Show the answer as a PDF" }).locator(".switch").click();
  expect(JSON.parse((await asked).recipe)).toMatchObject({ asPDF: true, lookups: [{ key: "area" }] });
  await read;
  await expect(pdf).toBeChecked();
  await expect(requests).toHaveValue(/"asPDF": true/);
  await page.screenshot({ path: "test-results/details-request-button.png" });

  await requests.fill('{"steps":[');
  await requests.blur();
  await expect(button.getByRole("alert")).toHaveText("These requests do not read yet.");
  await expect(pdf).toBeDisabled();

  asked = sent(page);
  read = reread(page);
  await requests.fill('{"steps":[{"url":"https://x.org/{line}"}]}');
  await requests.blur();
  expect(await asked).toMatchObject({ action: "request", recipe: '{"steps":[{"url":"https://x.org/{line}"}]}' });
  await read;
  await expect(button.getByRole("alert")).toHaveCount(0);
});

// 342 the browser cannot send a phone's requests, so the card says where the button works
test("the filled sheet names the button without offering it", async ({ page, request }) => {
  await phone(request, "request-button");
  await phone(request, "layer-samples");
  const panel = await openLayout(page);
  const preview = panel.getByRole("group", { name: "Preview" });
  await expect(preview).toContainText("Order a copy");
  await expect(preview).toContainText("Works in the app");
  await expect(preview.getByRole("link")).toHaveCount(0);
  await expect(preview.getByRole("button", { name: "Order a copy" })).toHaveCount(0);
});

// 342 an older phone takes the button's fields for a link's, so none is offered
test("an older phone's request button is moved, not edited", async ({ page, request }) => {
  await phone(request, "request-button", { older: "1" });
  const panel = await openLayout(page);
  await pickPart(page, "Order a copy");
  const button = panel.locator(".settings-pane .button-fields");
  await expect(button).toContainText("is changed in the app");
  await expect(button.getByRole("textbox", { name: "Label" })).toHaveCount(0);
  await expect(button.getByRole("combobox", { name: "When tapped" })).toHaveCount(0);
  const asked = sent(page);
  await button.getByRole("combobox", { name: "Place" }).selectOption("withActions");
  expect(await asked).toMatchObject({ details: "buttonPlace", was: "q2" });
});
