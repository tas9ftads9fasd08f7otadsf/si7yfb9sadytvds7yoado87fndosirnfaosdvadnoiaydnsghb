import { describe, expect, it } from "vitest";
import { historyByline, relativeWord } from "./history";

const NOW = 1_800_000_000;

describe("323 the Changes history's words", () => {
  // 323 the app's relative time: minutes, hours, days
  it("words a change's age as minutes, hours or days ago", () => {
    expect(relativeWord(NOW - 600, NOW, "en")).toBe("10 minutes ago");
    expect(relativeWord(NOW - 7200, NOW, "en")).toBe("2 hours ago");
    expect(relativeWord(NOW - 3 * 86_400, NOW, "en")).toBe("3 days ago");
  });

  // 323 a clock a little behind the phone's never says "in the future"
  it("says now for a change at or after this moment", () => {
    expect(relativeWord(NOW, NOW, "en")).toBe("now");
    expect(relativeWord(NOW + 50, NOW, "en")).toBe("now");
  });

  // 323 the byline names who made it, when anyone is named
  it("names the author before the time, or gives the time alone", () => {
    expect(historyByline({ at: NOW - 7200, author: "Ana" }, NOW, "en")).toBe("Ana \u00B7 2 hours ago");
    expect(historyByline({ at: NOW - 7200, author: null }, NOW, "en")).toBe("2 hours ago");
    expect(historyByline({ at: NOW - 7200 }, NOW, "en")).toBe("2 hours ago");
  });
});
