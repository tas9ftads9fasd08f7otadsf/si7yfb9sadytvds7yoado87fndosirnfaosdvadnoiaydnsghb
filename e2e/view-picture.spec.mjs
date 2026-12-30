import { test, expect } from "@playwright/test";
import { openViewer, reset, editTab } from "./phone.mjs";

// 404 VWS-008C: a view's preview picture on the phone's page
const WINTER = "6F1E2A10-0000-4000-8000-0000000000B2";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==",
  "base64",
);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function openWinter(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await editTab(page, "Styling");
  await page.locator("#styleList").getByRole("button", { name: "Winter" }).click();
  await page.getByRole("button", { name: "Options Winter" }).click();
  return page.locator(`[data-style-options="${WINTER}"]`);
}

const asked = (page) => page.waitForRequest((one) => one.url().includes("/picture?"));
const query = (request) => Object.fromEntries(new URL(request.url()).searchParams);

test("a view's preview is chosen, changed and removed, and a view without one shows its symbol", async ({
  page,
  request,
}) => {
  const options = await openWinter(page);
  const listed = page.locator(`#styleList [data-style="${WINTER}"]`);
  await expect(listed.locator(".mark")).toHaveCount(1);
  await expect(listed.locator(".view-thumb")).toHaveCount(0);
  await expect(options.locator("[data-picture=view]")).toHaveCount(0);
  const file = options.locator(`[data-view-picture="${WINTER}"]`);

  let sent = asked(page);
  await file.setInputFiles({ name: "snow.png", mimeType: "image/png", buffer: png });
  expect(query(await sent)).toEqual({ kind: "viewPreview", style: WINTER });
  await expect(options.locator("[data-picture=view]")).toBeVisible();
  await expect(listed.locator(".view-thumb")).toHaveCount(1);
  await expect(listed.locator(".mark")).toHaveCount(0);
  const before = await options.locator("[data-picture=view]").getAttribute("style");

  sent = asked(page);
  await file.setInputFiles({ name: "snow.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await sent;
  await expect(options.locator("[data-picture=view]")).not.toHaveAttribute("style", before);

  sent = asked(page);
  await options.getByRole("button", { name: "Remove · Preview picture · Winter" }).click();
  expect((await sent).postDataBuffer()?.length ?? 0).toBe(0);
  await expect(options.locator("[data-picture=view]")).toHaveCount(0);
  await expect(listed.locator(".mark")).toHaveCount(1);
  expect(await (await request.get("/__test/pictures")).json()).toEqual([
    `viewPreview:${png.length}`,
    `viewPreview:${jpeg.length}`,
    "viewPreview:0",
  ]);
});

test("the map on screen becomes the view's preview", async ({ page }) => {
  const options = await openWinter(page);
  const sent = asked(page);
  await options.getByRole("button", { name: "Take · Winter" }).click();
  const request = await sent;
  expect(query(request)).toEqual({ kind: "viewPreview", style: WINTER });
  expect(request.postDataBuffer()[0]).toBe(0xff);
  await expect(options.locator("[data-picture=view]")).toBeVisible();
});

test("a picture the phone refuses says so and leaves the view as it was", async ({ page }) => {
  const options = await openWinter(page);
  await options
    .locator(`[data-view-picture="${WINTER}"]`)
    .setInputFiles({ name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("not a picture") });
  await expect(page.getByText("That picture could not be read")).toBeVisible();
  await expect(options.locator("[data-picture=view]")).toHaveCount(0);
});
