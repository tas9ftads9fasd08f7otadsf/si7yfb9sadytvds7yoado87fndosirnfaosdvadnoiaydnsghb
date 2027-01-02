import { test, expect } from "@playwright/test";
import { openViewer, reset } from "./phone.mjs";

test.beforeEach(async ({ request }) => {
  await reset(request);
});

const path = (request) => new URL(request.url()).pathname;

// 418 an unlocked browser asks for the lists with its key, which no other host gets.
test("the maps and a map are asked again with the key once unlocked", async ({ page }) => {
  const asked = [];
  page.on("request", (request) => asked.push(request));
  await openViewer(page, "/e/7q4-k29");
  await page.locator("#editButton").waitFor();
  const bears = (pattern) =>
    asked.some((each) => pattern.test(path(each)) && each.headers().authorization?.startsWith("Bearer "));
  await expect.poll(() => bears(/\/riki\/v1\/device$/)).toBe(true);
  await expect.poll(() => bears(/\/riki\/v1\/maps\/[^/]+$/)).toBe(true);

  const own = new URL(page.url()).origin;
  const astray = asked.filter((each) => each.headers().authorization && new URL(each.url()).origin !== own);
  expect(astray).toEqual([]);
});
