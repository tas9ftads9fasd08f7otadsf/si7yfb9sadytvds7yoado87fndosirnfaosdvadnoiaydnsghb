import { beforeEach, describe, expect, it, vi } from "vitest";
import { type MapControl, setMapControl } from "@/map/control";
import { allowEditing, applySession, editing, resetViewer } from "./viewer";

const map = { draw: vi.fn(), drawSplit: vi.fn(), stopLive: vi.fn() };

beforeEach(() => {
  resetViewer();
  sessionStorage.clear();
  setMapControl(map as unknown as MapControl);
  vi.clearAllMocks();
});

describe("the map and the key", () => {
  // 416 unlocking brings the layers only an editor is handed
  it("is drawn again once unlocked, and not for the same key twice", () => {
    allowEditing("one");
    allowEditing("one");
    expect(map.draw).toHaveBeenCalledTimes(1);
    expect(map.drawSplit).toHaveBeenCalledTimes(1);
    allowEditing("two");
    expect(map.draw).toHaveBeenCalledTimes(2);
  });

  // 416 they leave the map with the key
  it("is drawn again once the phone refuses the key", async () => {
    allowEditing("one");
    await editing(async () => ({ ok: false, status: 401, said: "" }));
    expect(map.draw).toHaveBeenCalledTimes(2);
  });

  // 416 the session may end the editing too
  it("is drawn again once the session says there is no editing", () => {
    allowEditing("one");
    applySession({ standing: "waiting", edits: false });
    expect(map.draw).toHaveBeenCalledTimes(2);
  });
});
