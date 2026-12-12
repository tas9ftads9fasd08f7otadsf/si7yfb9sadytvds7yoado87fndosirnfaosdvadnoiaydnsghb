import { test, expect } from "@playwright/test";
import { addFrom, openViewer, phone, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

async function readBuses(page) {
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, "api");
  await page.locator("#apiAddress").fill("https://buses.example/now");
  await page.locator("#readAPI").click();
  await expect(page.locator("#apiItemsPath")).toHaveValue("vehicles");
}

const used = (page) => page.locator("#apiDetailsLayout small");

// 296: the form's Details part says how a tapped point is laid out and opens the layout editor.
test("A tapped point is laid out before the layer is added, and the steps reach the phone", async ({
  page,
  request,
}) => {
  await readBuses(page);
  await expect(page.getByRole("heading", { name: "A tapped point" })).toBeVisible();
  await expect(used(page)).toHaveText("1 of 10 content blocks used");
  await page.locator("#apiDetailsLayout").click();
  await expect(page.locator("#apiLayout .details-layout")).toBeVisible();
  // a layout with no layer yet has no tapped point to preview
  await expect(page.locator("#apiLayout .preview-pane")).toHaveCount(0);

  await page.locator("#apiLayout .add-content-toggle").click();
  await page.getByLabel("Add content").selectOption("text");
  await page.getByLabel("Value").fill("Hello {line}");
  await page.locator("#apiLayout .add-content").getByRole("button", { name: "Add content" }).click();
  await expect(page.locator("#apiLayout .layout-item[data-block='text']")).toHaveCount(1);
  await expect(page.locator("#apiLayout .used")).toHaveText("2 of 10 content blocks used");

  await page.locator("#apiLayoutDone").click();
  await expect(used(page)).toHaveText("2 of 10 content blocks used");
  const added = page.waitForRequest((one) => one.url().includes("/add-api?"));
  await page.locator("#addAPI").click();
  const query = new URL((await added).url()).searchParams;
  const steps = JSON.parse(query.get("ops"));
  expect(steps).toHaveLength(1);
  expect(steps[0]).toMatchObject({ details: "add", section: "0", place: "1", kind: "text", value: "Hello {line}" });
  expect(steps[0].id).toMatch(/^[0-9A-F-]{36}$/);
  const [sent] = await phone(request, "api-adds");
  expect(sent.ops).toEqual(steps);
  expect(sent.layout[0].blocks.map((block) => block.kind)).toEqual(["rows", "text"]);
});

// 296: a block taken out and a section added are steps too, replayed over the layer's own layout.
test("a block is taken out again and a section added", async ({ page, request }) => {
  await readBuses(page);
  await page.locator("#apiDetailsLayout").click();
  await page.locator("#apiLayout .layout-item .remove").first().click();
  await expect(page.locator("#apiLayout .layout-item")).toHaveCount(0);
  await page.getByRole("button", { name: "Add section" }).click();
  await expect(page.locator("#apiLayout .layout-section, #apiLayout [data-section]").first()).toBeVisible();
  await page.locator("#apiLayoutDone").click();
  await expect(used(page)).toHaveText("0 of 10 content blocks used");
  await page.locator("#addAPI").click();
  await expect.poll(async () => (await phone(request, "api-adds")).length).toBe(1);
  const [sent] = await phone(request, "api-adds");
  expect(sent.ops.map((step) => step.details)).toEqual(["remove", "addSection"]);
  expect(sent.layout).toHaveLength(2);
});

// 296: a layout the phone refuses is said, and the page keeps the layout it had.
test("a step the phone refuses leaves the layout as it was", async ({ page }) => {
  await readBuses(page);
  await page.locator("#apiDetailsLayout").click();
  await page.route("**/read-api?*", (route) => route.fulfill({ status: 409, body: "The layout changed on the phone" }));
  await page.getByRole("button", { name: "Add section" }).click();
  await expect(page.getByText("The layout changed on the phone")).toBeVisible();
  await page.unroute("**/read-api?*");
  await page.locator("#apiLayoutDone").click();
  await expect(used(page)).toHaveText("1 of 10 content blocks used");
});

// 296: an address added with no steps keeps the layer's own layout.
test("a layer added without laying anything out sends no steps", async ({ page, request }) => {
  await readBuses(page);
  const added = page.waitForRequest((one) => one.url().includes("/add-api?"));
  await page.locator("#addAPI").click();
  expect(JSON.parse(new URL((await added).url()).searchParams.get("ops"))).toEqual([]);
  const [sent] = await phone(request, "api-adds");
  expect(sent.ops).toEqual([]);
});
