import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChangesHistory } from "@/lib/types";
import { loadHistory, resetHistory, restoreChange, useHistory } from "./history";
import { resetViewer, useViewer } from "./viewer";

const fake = vi.hoisted(() => ({ history: vi.fn(), restore: vi.fn(), offers: true }));
vi.mock("@backend", async (original) => {
  const phone = await original<typeof import("@/targets/phone/backend")>();
  return {
    backend: { ...phone.backend, offers: () => fake.offers, history: fake.history, restoreChange: fake.restore },
  };
});

const listing: ChangesHistory = {
  isShown: true,
  rows: [
    { id: "A", at: 2, author: "Ana", lines: ["Renamed"], canRestore: true },
    { id: "B", at: 1, author: null, lines: ["Made"], canRestore: false },
  ],
};
const ok = <T>(value: T) => ({ ok: true as const, value });
const refused = (status: number, said: string) => ({ ok: false as const, status, said });

describe("323 the Changes card's store", () => {
  beforeEach(() => {
    resetViewer();
    resetHistory();
    vi.clearAllMocks();
    fake.offers = true;
    fake.history.mockResolvedValue(ok(listing));
    useViewer.setState({ editToken: "t", mapID: "M" });
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  // 323 read for the map shown
  it("reads the history of the map", async () => {
    await loadHistory("M");
    expect(useHistory.getState().history).toEqual(listing);
  });

  // 323 no empty history is an error: the card shows nothing
  it("keeps an empty history as it is", async () => {
    fake.history.mockResolvedValue(ok({ isShown: true, rows: [] }));
    await loadHistory("M");
    expect(useHistory.getState().history?.rows).toEqual([]);
  });

  // 323 without a token or on a target without it, nothing is asked
  it("asks nothing without the edit token or where the target lacks it", async () => {
    useViewer.setState({ editToken: null });
    await loadHistory("M");
    useViewer.setState({ editToken: "t" });
    fake.offers = false;
    await loadHistory("M");
    expect(fake.history).not.toHaveBeenCalled();
  });

  // 323 an answer for a map no longer shown is dropped
  it("drops an answer for another map", async () => {
    let answer: (value: unknown) => void = () => {};
    fake.history.mockReturnValue(
      new Promise((done) => {
        answer = done;
      }),
    );
    const first = loadHistory("M");
    fake.history.mockResolvedValue(ok({ isShown: false, rows: [] }));
    await loadHistory("N");
    answer(ok(listing));
    await first;
    expect(useHistory.getState().mapID).toBe("N");
    expect(useHistory.getState().history?.isShown).toBe(false);
  });

  // 323 the person confirms the page's question, the phone's person the rest
  it("puts a change back and shows the history the phone answers with", async () => {
    await loadHistory("M");
    fake.restore.mockResolvedValue(ok({ isShown: true, rows: [{ ...listing.rows[0], id: "C" }, ...listing.rows] }));
    expect(await restoreChange("A")).toBe(true);
    expect(fake.restore).toHaveBeenCalledWith("M", "A");
    expect(useHistory.getState().history?.rows).toHaveLength(3);
    expect(useHistory.getState().restoring).toBeNull();
  });

  // 323 declined in the page: the phone is not asked
  it("asks the phone nothing when the question is declined", async () => {
    await loadHistory("M");
    vi.stubGlobal(
      "confirm",
      vi.fn(() => false),
    );
    expect(await restoreChange("A")).toBe(false);
    expect(fake.restore).not.toHaveBeenCalled();
  });

  // 323 nobody confirmed on the phone: 403 and the list stays
  it("keeps the history when the phone's person does not confirm", async () => {
    await loadHistory("M");
    fake.restore.mockResolvedValue(refused(403, "Not confirmed on the phone"));
    expect(await restoreChange("A")).toBe(false);
    expect(useHistory.getState().history).toEqual(listing);
    expect(useHistory.getState().restoring).toBeNull();
  });

  // 323 one undo at a time while the phone waits
  it("takes no second undo while the first waits", async () => {
    await loadHistory("M");
    let done: (value: unknown) => void = () => {};
    fake.restore.mockReturnValue(
      new Promise((resolve) => {
        done = resolve;
      }),
    );
    const first = restoreChange("A");
    expect(useHistory.getState().restoring).toBe("A");
    expect(await restoreChange("B")).toBe(false);
    done(ok(listing));
    expect(await first).toBe(true);
  });
});
