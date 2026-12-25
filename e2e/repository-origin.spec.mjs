import { test, expect } from "@playwright/test";
import { editTab, openViewer, reset, showAllMaps } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function openGeneral(page, other) {
  await openViewer(page, "/e/7q4-k29");
  if (other) {
    await showAllMaps(page);
    await page.locator("#others .row", { hasText: other }).click();
    await expect(page.locator("#current .hero b")).toHaveText(other);
  }
  await page.locator("#editButton").click();
  await editTab(page, "General");
}

// 333 a map from a repository shows where it came from, and an edit there sets its changed-here flag
test("a repository map names its source and is flagged changed here by an edit", async ({ page }) => {
  await openGeneral(page, "Bratislava");
  const card = page.locator("#repositoryOrigin");
  // 371 the phone sends the repository with the map and in its listing, and one card says it
  await expect(card).toHaveCount(1);
  await expect(card.locator("[data-repository-name]")).toHaveText("nakedearth-maps/mapsons");
  await expect(card.locator("[data-repository-branch]")).toHaveText("master");
  await expect(card.locator("[data-repository-path]")).toHaveText("app-rikimaps/bratislava.mapson");
  await expect(card).toContainText("Same as in the repository");
  await expect(card.getByRole("link", { name: "Open on GitHub" })).toHaveAttribute(
    "href",
    "https://github.com/nakedearth-maps/mapsons/blob/master/app-rikimaps/bratislava.mapson",
  );
  const note = page.getByLabel("Note", { exact: true });
  await note.fill("For the Danube walks");
  await note.blur();
  await expect(card).toContainText("Changed here");
  await expect(page.locator("#editBody")).toContainText("Send them back to the repository from the app");
  await page.reload();
  await editTab(page, "General");
  await expect(page.locator("#repositoryOrigin")).toContainText("Changed here");
});

// 333 a map from no repository has no such card
test("a map from no repository shows no origin", async ({ page }) => {
  await openGeneral(page);
  await expect(page.locator("#categoryCard")).toBeVisible();
  await expect(page.locator("#repositoryOrigin")).toHaveCount(0);
});
