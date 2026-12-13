import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MapControl } from "@/map/control";
import { setMapControl } from "@/map/control";
import type { SavedChanged, SavedListing, SavedRow, SavedShape } from "@/lib/types";
import {
  addSavedFolder,
  changeSaved,
  deleteSaved,
  deleteSavedFolder,
  loadSaved,
  loadSavedMarks,
  moveSaved,
  openSaved,
  readAddress,
  renameSavedFolder,
  resetViewer,
  setSavedFilter,
  showPlace,
  useViewer,
} from "./viewer";

const fake = vi.hoisted(() => ({
  saved: vi.fn(),
  savedFeature: vi.fn(),
  savedEdit: vi.fn(),
  savedMove: vi.fn(),
  savedDelete: vi.fn(),
  savedNewFolder: vi.fn(),
  savedRenameFolder: vi.fn(),
  savedDeleteFolder: vi.fn(),
  savedMarks: vi.fn(),
}));
vi.mock("@backend", async (original) => {
  const phone = await original<typeof import("@/targets/phone/backend")>();
  return { backend: { ...phone.backend, offers: () => true, ...fake } };
});

const get = useViewer.getState;

const row = (id: string, more: Partial<SavedRow> = {}): SavedRow => ({
  id,
  name: id,
  kind: "point",
  latitude: 48.1,
  longitude: 17.1,
  savedAt: "2026-01-01T10:00:00Z",
  isComplete: true,
  ...more,
});
const ridge = row("Ridge", {
  kind: "line",
  latitude: 49,
  longitude: 20,
  bounds: { south: 48, west: 19, north: 50, east: 21 },
});
const listing: SavedListing = {
  folders: [],
  total: 3,
  features: [row("Hut", { ink: "#336699" }), ridge, row("Spring")],
};
const shape: SavedShape = {
  type: "Feature",
  id: "Ridge",
  properties: ridge,
  geometry: {
    type: "LineString",
    coordinates: [
      [19, 48],
      [21, 50],
    ],
  },
};

const control = () =>
  ({ showSaved: vi.fn(), flyTo: vi.fn() }) as unknown as MapControl & {
    showSaved: ReturnType<typeof vi.fn>;
    flyTo: ReturnType<typeof vi.fn>;
  };

describe("the saved places", () => {
  beforeEach(() => {
    resetViewer();
    vi.clearAllMocks();
    fake.saved.mockResolvedValue({ ok: true, value: listing });
    fake.savedFeature.mockResolvedValue({ ok: true, value: shape });
    history.replaceState(null, "", "/saved");
    useViewer.setState({ editToken: "t", route: { screen: "saved" } });
  });

  // 135 the screen reads the phone's list, and its points are drawn as marks of their ink
  it("reads the list and draws the points the filters leave", async () => {
    const map = control();
    setMapControl(map);
    await loadSaved();
    expect(get().saved).toEqual(listing);
    const [marks] = map.showSaved.mock.calls.at(-1)!;
    expect(marks).toEqual([
      { id: "Hut", lng: 17.1, lat: 48.1, ink: "#336699" },
      { id: "Spring", lng: 17.1, lat: 48.1, ink: undefined },
    ]);
    setSavedFilter({ text: "hut" });
    expect(map.showSaved.mock.calls.at(-1)![0]).toEqual([{ id: "Hut", lng: 17.1, lat: 48.1, ink: "#336699" }]);
    setMapControl(null);
  });

  // 135 a line is fetched whole, drawn, and the map fits its box before the panel opens on it
  it("opens a line: its shape is fetched, drawn and fitted, and the panel names it", async () => {
    const map = control();
    setMapControl(map);
    await loadSaved();
    openSaved(ridge);
    await vi.waitFor(() => expect(get().place?.saved?.id).toBe("Ridge"));
    expect(location.pathname).toBe("/saved/Ridge");
    expect(fake.savedFeature).toHaveBeenCalledWith("Ridge");
    expect(get().savedShape).toEqual(shape.geometry);
    expect(map.showSaved.mock.calls.at(-1)![1]).toEqual(shape.geometry);
    expect(map.flyTo).toHaveBeenCalledWith(20, 49, [19, 48, 21, 50]);
    setMapControl(null);
  });

  // 135 a point needs no shape: the map goes to the spot
  it("opens a point without asking for a shape", async () => {
    const map = control();
    setMapControl(map);
    await loadSaved();
    openSaved(listing.features[0]!);
    await vi.waitFor(() => expect(get().place?.saved?.id).toBe("Hut"));
    expect(fake.savedFeature).not.toHaveBeenCalled();
    expect(map.flyTo).toHaveBeenCalledWith(17.1, 48.1, undefined);
    setMapControl(null);
  });

  // 135 closing the panel takes the shape off the map and the row out of the address
  it("takes the shape and the address off when the panel closes", async () => {
    const map = control();
    setMapControl(map);
    await loadSaved();
    openSaved(ridge);
    await vi.waitFor(() => expect(get().savedShape).not.toBeNull());
    showPlace(null);
    expect(get().savedShape).toBeNull();
    expect(location.pathname).toBe("/saved");
    setMapControl(null);
  });

  // 135 an address with a row in it opens that row once the list is read
  it("opens the row an address names after the list is read", async () => {
    history.replaceState(null, "", "/saved/Spring");
    readAddress();
    await vi.waitFor(() => expect(get().place?.saved?.id).toBe("Spring"));
    expect(fake.saved).toHaveBeenCalledTimes(1);
  });

  // 135 an older phone answers 404: the rail leaves Saved out
  it("marks Saved unreadable when the phone answers 404", async () => {
    fake.saved.mockResolvedValue({ ok: false, status: 404, said: "" });
    await loadSaved();
    expect(get().savedReadable).toBe(false);
    expect(get().saved).toBeNull();
  });

  // 135 leaving the screen takes the marks and the open place off the map
  it("clears the marks and the place when the screen is left", async () => {
    const map = control();
    setMapControl(map);
    await loadSaved();
    openSaved(listing.features[0]!);
    await vi.waitFor(() => expect(get().place?.saved).toBeDefined());
    history.replaceState(null, "", "/maps");
    readAddress();
    expect(get().place).toBeNull();
    expect(map.showSaved.mock.calls.at(-1)).toEqual([null, null]);
    setMapControl(null);
  });

  // 135 no edit password, nothing is asked
  it("asks nothing of a browser that may not edit", async () => {
    useViewer.setState({ editToken: null });
    await loadSaved();
    expect(fake.saved).not.toHaveBeenCalled();
  });
});

const folder = (id: string, name: string) => ({
  id,
  name,
  symbol: "folder",
  isShared: false,
  isSharedWithMe: false,
  canEdit: true,
  canRename: true,
  canDelete: true,
});
const editable: SavedListing = {
  canEdit: true,
  total: 3,
  folders: [folder("F1", "Tatras")],
  features: [row("Hut", { folderID: "F1" }), ridge, row("Spring")],
};
const changed = (more: Partial<SavedChanged>): { ok: true; value: SavedChanged } => ({
  ok: true,
  value: { features: [], deletedFeatures: [], folders: [], deletedFolders: [], total: 3, ...more },
});

describe("the saved edits", () => {
  beforeEach(() => {
    resetViewer();
    vi.clearAllMocks();
    fake.saved.mockResolvedValue({ ok: true, value: editable });
    fake.savedFeature.mockResolvedValue({ ok: true, value: shape });
    history.replaceState(null, "", "/saved");
    useViewer.setState({ editToken: "t", route: { screen: "saved" } });
  });

  // 308 an edited place takes its new row into the list and the open panel
  it("takes an edited place into the listing and the open panel", async () => {
    await loadSaved();
    openSaved(editable.features[2]!);
    await vi.waitFor(() => expect(get().place?.saved?.id).toBe("Spring"));
    fake.savedEdit.mockResolvedValue(changed({ features: [row("Spring", { name: "Warm spring", note: "Hot" })] }));
    expect(await changeSaved("Spring", { name: "Warm spring", note: "Hot" })).toBe(true);
    expect(fake.savedEdit).toHaveBeenCalledWith("Spring", { name: "Warm spring", note: "Hot" });
    expect(get().saved?.features.find((each) => each.id === "Spring")?.name).toBe("Warm spring");
    expect(get().place?.saved?.note).toBe("Hot");
  });

  // 308 a place deleted while its panel is open closes the panel and the address goes back to the list
  it("closes the panel of a place that was deleted", async () => {
    await loadSaved();
    openSaved(editable.features[2]!);
    await vi.waitFor(() => expect(get().place?.saved?.id).toBe("Spring"));
    fake.savedDelete.mockResolvedValue(changed({ deletedFeatures: ["Spring"], total: 2 }));
    expect(await deleteSaved(["Spring"])).toBe(true);
    expect(get().saved?.features.map((each) => each.id)).toEqual(["Hut", "Ridge"]);
    expect(get().saved?.total).toBe(2);
    expect(get().place).toBeNull();
    expect(location.pathname).toBe("/saved");
  });

  // 308 moving files the places into the folder the phone says
  it("moves places into a folder and out of every folder", async () => {
    await loadSaved();
    fake.savedMove.mockResolvedValue(changed({ features: [row("Spring", { folderID: "F1" })] }));
    await moveSaved(["Spring"], "F1");
    expect(fake.savedMove).toHaveBeenCalledWith(["Spring"], "F1");
    expect(get().saved?.features.find((each) => each.id === "Spring")?.folderID).toBe("F1");
    fake.savedMove.mockResolvedValue(changed({ features: [row("Spring")] }));
    await moveSaved(["Spring"], null);
    expect(get().saved?.features.find((each) => each.id === "Spring")?.folderID).toBeUndefined();
  });

  // 308 a folder made, renamed and deleted: the list follows, and a filter on a deleted folder falls back to all
  it("follows the folders the phone made, renamed and deleted", async () => {
    await loadSaved();
    fake.savedNewFolder.mockResolvedValue(changed({ folders: [folder("F2", "Ski")] }));
    await addSavedFolder("Ski");
    expect(get().saved?.folders.map((each) => each.name)).toEqual(["Tatras", "Ski"]);
    fake.savedRenameFolder.mockResolvedValue(changed({ folders: [folder("F2", "Winter")] }));
    await renameSavedFolder("F2", "Winter");
    expect(get().saved?.folders.map((each) => each.name)).toEqual(["Tatras", "Winter"]);
    setSavedFilter({ folder: "F2" });
    fake.savedDeleteFolder.mockResolvedValue(changed({ deletedFolders: ["F2"] }));
    await deleteSavedFolder("F2", true);
    expect(fake.savedDeleteFolder).toHaveBeenCalledWith("F2", true);
    expect(get().saved?.folders.map((each) => each.id)).toEqual(["F1"]);
    expect(get().savedFilter.folder).toBe("all");
    setSavedFilter({ folder: "unfiled" });
    await deleteSavedFolder("F9", false);
    expect(get().savedFilter.folder).toBe("unfiled");
  });

  // 308 a refusal shows the phone's words and leaves the listing as it was
  it("shows the phone's words for a refusal and keeps the listing", async () => {
    await loadSaved();
    const before = get().saved;
    fake.savedEdit.mockResolvedValue({ ok: false, status: 403, said: "This folder is read only on this phone" });
    expect(await changeSaved("Hut", { name: "x" })).toBe(false);
    expect(get().notice).toBe("This folder is read only on this phone");
    expect(get().saved).toBe(before);
  });

  // 308 a stale password sends the browser back to type it, and nothing is changed
  it("asks for the password again when the token went stale", async () => {
    await loadSaved();
    fake.savedDelete.mockResolvedValue({ ok: false, status: 401, said: "" });
    expect(await deleteSaved(["Hut"])).toBe(false);
    expect(get().editToken).toBeNull();
    expect(get().saved?.features).toHaveLength(3);
  });

  // 308 an answer that arrives with no listing held is taken in by nothing
  it("ignores an answer when no listing is read", async () => {
    fake.savedDelete.mockResolvedValue(changed({ deletedFeatures: ["Hut"] }));
    expect(await deleteSaved(["Hut"])).toBe(true);
    expect(get().saved).toBeNull();
  });

  // 308 the icons are asked once, however many editors ask
  it("reads the icons once", async () => {
    fake.savedMarks.mockResolvedValue({
      ok: true,
      value: { kind: "symbols", title: "Icon", key: "pointIcon", options: [] },
    });
    await loadSavedMarks();
    await loadSavedMarks();
    expect(fake.savedMarks).toHaveBeenCalledTimes(1);
    expect(get().savedMarks?.kind).toBe("symbols");
  });

  // 308 an older phone cannot answer the icons: the picker stays empty and nothing is shown
  it("keeps quiet when the icons cannot be read", async () => {
    fake.savedMarks.mockResolvedValue({ ok: false, status: 404, said: "" });
    await loadSavedMarks();
    expect(get().savedMarks).toBeNull();
    expect(get().notice).toBeNull();
  });
});
