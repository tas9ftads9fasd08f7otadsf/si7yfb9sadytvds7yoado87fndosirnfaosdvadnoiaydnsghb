import { test, expect } from "@playwright/test";
import { openViewer, phone, reset, layerPart } from "./phone.mjs";

const districts = "6F1E2A10-0000-4000-8000-0000000000F1";
const results = "6F1E2A10-0000-4000-8000-0000000000F2";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "linked-files");
});

async function openOptions(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator(`#editBody [data-layer='${districts}']`);
  await row.getByRole("button", { name: "Options" }).click();
  await layerPart(row, "Data");
  return page.locator(`[data-options='${districts}']`);
}

const sent = (page) =>
  page
    .waitForRequest((request) => request.url().includes("/edit?"))
    .then((request) => Object.fromEntries(new URL(request.url()).searchParams));

// 283 LK1, LK2: a link is added from the map's other layers, its fields set, then removed.
test("a layer links another, sets the link's key and removes it", async ({ page }) => {
  const panel = await openOptions(page);
  let asked = sent(page);
  await panel.getByRole("combobox", { name: "Add a linked layer" }).selectOption(results);
  expect(await asked).toMatchObject({ layer: districts, addLink: results });
  const link = panel.locator("[data-link]");
  await expect(link).toContainText("@results · code = district_code");

  const id = await link.getAttribute("data-link");
  asked = sent(page);
  const otherKey = panel.getByLabel("otherKey", { exact: true });
  await otherKey.fill("{winner}");
  await otherKey.press("Enter");
  expect(await asked).toMatchObject({ layer: districts, [`link:${id}:otherKey`]: "{winner}" });
  await expect(link).toContainText("@results · code = winner");

  asked = sent(page);
  await panel.getByRole("button", { name: "Remove Results" }).click();
  expect(await asked).toMatchObject({ layer: districts, removeLink: id });
  await expect(panel.locator("[data-link]")).toHaveCount(0);
});

// 283 LK3, LK4: the value key offers linked keys; By value colours them, (empty) too.
test("a layer is coloured by a linked key's values, a district with no row too", async ({ page }) => {
  const panel = await openOptions(page);
  let asked = sent(page);
  await panel.getByRole("combobox", { name: "Add a linked layer" }).selectOption(results);
  await asked;
  // 289 the link is Data's, the value key and its colours are Styling's
  await layerPart(page.locator(`#editBody [data-layer='${districts}']`), "Styling");
  await expect(panel.locator("datalist option[value='{@results.winner}']")).toHaveCount(1);

  asked = sent(page);
  const valueKey = panel.getByLabel("Value key", { exact: true });
  await valueKey.fill("{@results.winner}");
  await valueKey.press("Enter");
  expect(await asked).toMatchObject({ layer: districts, tintKey: "{@results.winner}" });

  asked = sent(page);
  await panel.getByRole("textbox", { name: "Add a value" }).fill("Green");
  await panel.getByRole("button", { name: "Add a value" }).click();
  expect(await asked).toMatchObject({ layer: districts, valueTint: "Green", ink: "#2E8B47" });
  await expect(panel.locator("[data-value='Green'] input[type=color]")).toHaveValue("#2e8b47");

  asked = sent(page);
  await panel.locator("[data-value=''] input[type=color]").fill("#b8b8bd");
  expect(await asked).toMatchObject({ layer: districts, valueTint: "", ink: "#B8B8BD" });
  await expect(panel.getByRole("button", { name: "Remove (empty)" })).toBeVisible();
});
