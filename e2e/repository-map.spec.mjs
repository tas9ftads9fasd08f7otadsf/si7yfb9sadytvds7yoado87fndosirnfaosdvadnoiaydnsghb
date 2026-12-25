import { test, expect } from "@playwright/test";
import { editTab, openViewer, phone, reset, showAllMaps } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
  await phone(request, "repository-maps");
});

const tile = (page, name) =>
  page.locator("#mapsCards .map-tile").filter({ has: page.locator(".tile-name", { hasText: name }) });

async function openMaps(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#railMaps").click();
  await page.locator("#mapsCards").waitFor();
}

// 332: a map taken from a repository says where from; changed here only once it was edited on the phone.
test("the Maps screen names each repository map's origin and marks the one changed here", async ({ page }) => {
  await openMaps(page);
  const github = tile(page, "Tatras from GitHub");
  await expect(github.locator("[data-repository=github]")).toHaveText("From GitHub · hikers/tatras");
  await expect(github.locator("[data-changed-here]")).toHaveCount(0);
  const gitlab = tile(page, "Rail from GitLab");
  await expect(gitlab.locator("[data-repository=gitlab]")).toHaveText("From GitLab · transit/rail");
  await expect(gitlab.locator("[data-changed-here]")).toHaveText("Changed here");
  // Bratislava, a map of the stand-in phone, is the third
  await expect(page.locator("#mapsCards [data-repository]")).toHaveCount(3);
});

// 332: Edit map's General tab lists the origin, links to the file on its host and says changes go back from the app.
test("Edit map lists the origin with a link to the file", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await showAllMaps(page);
  await page.locator("#others .row", { hasText: "Rail from GitLab" }).click();
  await expect(page.locator("#current .hero b")).toHaveText("Rail from GitLab");
  await page.locator("#editButton").click();
  await editTab(page, "General");
  const card = page.locator("#repositoryOrigin");
  await expect(card.locator("[data-repository-host]")).toHaveText("GitLab");
  await expect(card.locator("[data-repository-name]")).toHaveText("transit/rail");
  await expect(card.locator("[data-repository-branch]")).toHaveText("release 2");
  await expect(card.locator("[data-repository-path]")).toHaveText("maps/rail.mapson");
  const link = card.getByRole("link", { name: "Open on GitLab" });
  await expect(link).toHaveAttribute(
    "href",
    "https://git.example.org/transit/rail/-/blob/release%202/maps/rail.mapson",
  );
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.locator("#editBody")).toContainText("from the app");
});

// 371: a phone that tells the repository in its listing alone; the card follows an edit there too.
test("a map known only by the listing is marked changed here by an edit", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await showAllMaps(page);
  await page.locator("#others .row", { hasText: "Tatras from GitHub" }).click();
  await expect(page.locator("#current .hero b")).toHaveText("Tatras from GitHub");
  await page.locator("#editButton").click();
  await editTab(page, "General");
  const card = page.locator("#repositoryOrigin");
  await expect(card).toContainText("Same as in the repository");
  const note = page.getByLabel("Note", { exact: true });
  await note.fill("Ridge walks");
  await note.blur();
  await expect(card).toContainText("Changed here");
});

// 332: a map from no repository has no such card.
test("a map from no repository has no origin card", async ({ page }) => {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await editTab(page, "General");
  await page.locator("#category").waitFor();
  await expect(page.locator("#repositoryOrigin")).toHaveCount(0);
});
