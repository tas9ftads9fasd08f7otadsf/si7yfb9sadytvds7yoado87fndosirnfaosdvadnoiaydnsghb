import { test, expect } from "@playwright/test";
import { openViewer, phone, reset, layerPart } from "./phone.mjs";

const trails = "6F1E2A10-0000-4000-8000-0000000000D1";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "drawn-file");
});

async function openPanel(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator(`#editBody [data-layer='${trails}']`);
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Styling");
  return page.locator(`[data-options='${trails}']`);
}

const sent = (page) =>
  page
    .waitForRequest((request) => request.url().includes("/edit?"))
    .then((request) => Object.fromEntries(new URL(request.url()).searchParams));
const tabs = (panel) => panel.getByRole("tablist", { name: "Map content" }).getByRole("tab").allInnerTexts();

// 391: Show a marker on the map? leaves only the text and when it shows, as the app does.
test("no marker leaves Text, and showing it again brings the tabs back", async ({ page }) => {
  const panel = await openPanel(page);
  expect(await tabs(panel)).toEqual(["Colour", "Mark", "Text", "Lines and areas"]);
  let asked = sent(page);
  await panel.getByRole("combobox", { name: "Show a marker on the map?" }).selectOption("1");
  expect(await asked).toMatchObject({ layer: trails, hidesMarks: "1" });
  await expect(panel.getByRole("combobox", { name: "What to draw" })).toHaveCount(0);
  await expect.poll(() => tabs(panel)).toEqual(["Text"]);
  asked = sent(page);
  await panel.getByRole("combobox", { name: "Show a marker on the map?" }).selectOption("0");
  expect(await asked).toMatchObject({ layer: trails, hidesMarks: "0" });
  await expect.poll(() => tabs(panel)).toEqual(["Colour", "Mark", "Text", "Lines and areas"]);
});

// 391: the layer's own marker is the picture a key names and its size, not the dot, circle or icon.
test("the layer's own marker shows the picture key and the size", async ({ page }) => {
  const panel = await openPanel(page);
  const asked = sent(page);
  await panel.getByRole("combobox", { name: "What to draw" }).selectOption("layersOwn");
  expect(await asked).toMatchObject({ layer: trails, mapContent: "layersOwn" });
  await expect.poll(() => tabs(panel)).toEqual(["Mark", "Text"]);
  await expect(panel.getByRole("combobox", { name: "Asset name" })).toHaveValue("{icon}");
  await expect(panel.getByRole("slider", { name: "Point size" })).toBeVisible();
  await expect(panel.getByRole("combobox", { name: "Mark", exact: true })).toHaveCount(0);
});

// 391: an area's fill and border, with the dash only while there is a border.
test("fill opacity, border colour and dash are set from Lines and areas", async ({ page }) => {
  const panel = await openPanel(page);
  await panel.getByRole("tab", { name: "Lines and areas" }).click();
  await expect(panel.getByRole("slider", { name: "Fill" })).toBeVisible();
  let asked = sent(page);
  await panel.getByRole("combobox", { name: "Border line" }).selectOption("dashed");
  expect(await asked).toMatchObject({ layer: trails, borderDash: "dashed" });
  await expect(panel.getByRole("combobox", { name: "Border line" })).toHaveValue("dashed");
  asked = sent(page);
  await panel.getByRole("switch", { name: "None" }).click();
  expect(await asked).toMatchObject({ layer: trails, borderNone: "1" });
  await expect(panel.getByRole("combobox", { name: "Border line" })).toHaveCount(0);
  asked = sent(page);
  await panel.getByRole("switch", { name: "None" }).click();
  expect(await asked).toMatchObject({ layer: trails, borderNone: "0" });
  await expect(panel.getByRole("combobox", { name: "Border line" })).toBeVisible();
});
