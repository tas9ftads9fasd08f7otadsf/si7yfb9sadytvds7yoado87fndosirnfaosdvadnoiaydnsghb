import { test, expect } from "@playwright/test";
import { layerPart, openViewer, phone, reset } from "./phone.mjs";

const ski = "6F1E2A10-0000-4000-8000-0000000000F1";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "ski-and-rail");
});

async function openLayer(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  const row = page.locator(`#editBody [data-layer='${ski}']`);
  await row.getByRole("button", { name: "Options" }).click();
  return row;
}

// 301: General sets the layer's own icon, as the app's Edit layer does under its name
test("General lists the layer's icon and sets another, read back from the phone", async ({ page }) => {
  const row = await openLayer(page);
  const icons = row.getByRole("group", { name: "Icon", exact: true });
  await expect(icons.locator("[data-symbol='figure.skiing.downhill']")).toHaveAttribute("aria-pressed", "true");
  const asked = page.waitForRequest((one) => one.url().includes("/edit?") && one.url().includes("symbol="));
  await icons.locator("[data-symbol='flame']").click();
  const query = new URL((await asked).url());
  expect(Object.fromEntries(query.searchParams)).toMatchObject({ layer: ski, symbol: "flame" });
  await expect(row.getByRole("group", { name: "Icon", exact: true }).locator("[data-symbol='flame']")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // the row's tile and the card wear it too; the map's own icon is untouched
  await expect(row.locator("[data-layer-card] .mark")).toBeVisible();
  const grouped = row.getByRole("group", { name: "Icon · Transport" });
  await grouped.locator("[data-symbol='bus.fill']").click();
  await expect(
    row.getByRole("group", { name: "Icon", exact: true }).locator("[data-symbol='bus.fill']"),
  ).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await page.locator(`#editBody [data-layer='${ski}']`).getByRole("button", { name: "Options" }).click();
  await expect(
    page
      .locator(`#editBody [data-layer='${ski}']`)
      .getByRole("group", { name: "Icon", exact: true })
      .locator("[data-symbol='bus.fill']"),
  ).toHaveAttribute("aria-pressed", "true");
});

// 301: the tile's ground and the icon's colour on it, each with the app's own pick as Automatic
test("General sets the icon's background and colour, and Automatic takes them off", async ({ page }) => {
  const row = await openLayer(page);
  const background = row.getByRole("group", { name: "Icon background" });
  const colour = row.getByRole("group", { name: "Icon colour" });
  await expect(background.locator("[data-hex='']")).toHaveAttribute("aria-pressed", "true");
  await background.locator("[data-hex='#34C759']").click();
  await expect(row.getByRole("group", { name: "Icon background" }).locator("[data-hex='#34C759']")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const tile = row.locator("[data-layer-card] .mark");
  await expect(tile).toHaveCSS("background-color", /rgb/);
  await colour.locator("[data-hex='#FFCC00']").click();
  await expect(row.getByRole("group", { name: "Icon colour" }).locator("[data-hex='#FFCC00']")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(tile).toHaveCSS("color", "rgb(255, 204, 0)");
  await row.getByRole("group", { name: "Icon colour" }).locator("[data-hex='']").click();
  await expect(row.getByRole("group", { name: "Icon colour" }).locator("[data-hex='']")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await row.getByRole("group", { name: "Icon background" }).locator("[data-hex='']").click();
  await expect(row.getByRole("group", { name: "Icon background" }).locator("[data-hex='']")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

// 301: they are General's, so Styling shows none of them
test("Styling lists no icon", async ({ page }) => {
  const row = await openLayer(page);
  await layerPart(row, "Styling");
  await expect(row.getByRole("group", { name: "Icon", exact: true })).toHaveCount(0);
  await expect(row.getByRole("group", { name: "Icon background" })).toHaveCount(0);
});
