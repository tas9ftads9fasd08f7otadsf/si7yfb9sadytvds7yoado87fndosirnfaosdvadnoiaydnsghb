import { test, expect } from "@playwright/test";
import { openViewer, phone, reset, layerPart } from "./phone.mjs";

const layer = "6F1E2A10-0000-4000-8000-0000000000B7";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "api-points");
});

async function openPanel(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator("#editBody .layer-item", { has: page.locator("input[value='Buses']") });
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Styling");
  return page.locator(`[data-options='${layer}']`);
}

const sent = (page) =>
  page
    .waitForRequest((request) => request.url().includes("/edit?"))
    .then((request) => Object.fromEntries(new URL(request.url()).searchParams));

// 293: a mark's arrow turns by a key, set and taken off from the Mark tab as the app's Direction arrow row does.
test("an API layer's direction arrow is read off a key and taken off again", async ({ page }) => {
  const panel = await openPanel(page);
  await panel.getByRole("tab", { name: "Mark" }).click();
  const field = panel.getByRole("combobox", { name: "Direction arrow" });
  await expect(field).toHaveValue("");

  let asked = sent(page);
  await field.fill("{line}");
  await field.press("Enter");
  expect(await asked).toMatchObject({ layer, pointHeading: "{line}" });
  await expect(panel.getByRole("combobox", { name: "Direction arrow" })).toHaveValue("{line}");

  asked = sent(page);
  await field.fill("");
  await field.press("Enter");
  expect(await asked).toMatchObject({ layer, pointHeading: "" });
  await expect(panel.getByRole("combobox", { name: "Direction arrow" })).toHaveValue("");
});

// 293: By value lists each value the answer carried; one is coloured, then given back.
test("an API layer colours each value its answer carried", async ({ page }) => {
  const panel = await openPanel(page);
  await panel.getByRole("combobox", { name: "Dot colour", exact: true }).selectOption("byValue");
  await expect(panel.getByRole("combobox", { name: "Value key" })).toHaveValue("{line}");
  await expect(panel.locator("[data-value]")).toHaveCount(3);

  let asked = sent(page);
  await panel.getByRole("combobox", { name: "Value key" }).fill("{status}");
  await panel.getByRole("combobox", { name: "Value key" }).press("Enter");
  expect(await asked).toMatchObject({ layer, colourKey: "{status}" });
  await expect(panel.locator("[data-value]")).toHaveCount(4);
  for (const value of ["late", "on time", "early"]) {
    await expect(panel.locator(`[data-value='${value}']`)).toBeVisible();
  }

  asked = sent(page);
  await panel.getByLabel("late", { exact: true }).fill("#e5533d");
  expect(await asked).toMatchObject({ layer, valueTint: "late", ink: "#E5533D" });
  const late = panel.locator("[data-value='late']");
  await expect(late.getByRole("button", { name: "Remove late" })).toBeVisible();

  asked = sent(page);
  await late.getByRole("button", { name: "Remove late" }).click();
  expect(await asked).toMatchObject({ layer, valueTint: "late", ink: "" });
  await expect(late.getByRole("button", { name: "Remove late" })).toHaveCount(0);
});
