import { describe, expect, it } from "vitest";
import {
  NO_FILTER,
  UNFILED,
  canEditSaved,
  isCut,
  mergeSaved,
  savedBox,
  savedDate,
  savedLine,
  shownSaved,
  tickedSaved,
} from "./saved";
import type { SavedChanged, SavedFolder, SavedListing, SavedRow } from "./types";

const row = (id: string, more: Partial<SavedRow> = {}): SavedRow => ({
  id,
  name: id,
  kind: "point",
  latitude: 48,
  longitude: 17,
  savedAt: "2026-01-01T10:00:00Z",
  isComplete: true,
  ...more,
});

const rows = [
  row("Hut", { note: "Water nearby", category: "Shelter", folderID: "F1", savedAt: "2026-03-01T10:00:00Z" }),
  row("Ridge", { kind: "line", savedAt: "2026-05-01T10:00:00Z", bounds: { south: 1, west: 2, north: 3, east: 4 } }),
  row("Lake", { kind: "area", category: "Water", folderID: "F2", savedAt: "2026-04-01T10:00:00Z" }),
];
const folders: SavedFolder[] = [
  { id: "F1", name: "Tatras", symbol: "folder", isShared: false, isSharedWithMe: false },
  { id: "F2", name: "Shared hikes", symbol: "folder", isShared: true, isSharedWithMe: true },
];
const names = (found: SavedRow[]) => found.map((each) => each.name);

describe("shownSaved", () => {
  // 135 newest first, whatever order the phone sent
  it("lists the newest first", () => {
    expect(names(shownSaved(rows, NO_FILTER))).toEqual(["Ridge", "Lake", "Hut"]);
  });

  // 135 the field narrows by name, note and category, in any case
  it("narrows by name, note and category", () => {
    expect(names(shownSaved(rows, { ...NO_FILTER, text: "ridg" }))).toEqual(["Ridge"]);
    expect(names(shownSaved(rows, { ...NO_FILTER, text: "WATER" }))).toEqual(["Lake", "Hut"]);
    expect(names(shownSaved(rows, { ...NO_FILTER, text: "shelter" }))).toEqual(["Hut"]);
    expect(shownSaved(rows, { ...NO_FILTER, text: "volcano" })).toEqual([]);
  });

  // 135 the chips are one kind each, and All is every kind
  it("keeps one kind at a time", () => {
    expect(names(shownSaved(rows, { ...NO_FILTER, kind: "line" }))).toEqual(["Ridge"]);
    expect(names(shownSaved(rows, { ...NO_FILTER, kind: "area" }))).toEqual(["Lake"]);
    expect(names(shownSaved(rows, { ...NO_FILTER, kind: "point" }))).toEqual(["Hut"]);
  });

  // 135 the folder picker: a folder, those in none, or all
  it("keeps one folder, or the unfiled", () => {
    expect(names(shownSaved(rows, { ...NO_FILTER, folder: "F1" }))).toEqual(["Hut"]);
    expect(names(shownSaved(rows, { ...NO_FILTER, folder: UNFILED }))).toEqual(["Ridge"]);
    expect(names(shownSaved(rows, { text: "water", kind: "area", folder: "F2" }))).toEqual(["Lake"]);
  });
});

describe("the saved screen's lines", () => {
  // 135 "Showing N of M" is for a listing the phone cut at its limit
  it("says a listing is cut when the phone holds more than it sent", () => {
    expect(isCut({ folders: [], features: rows, total: 3 })).toBe(false);
    expect(isCut({ folders: [], features: rows, total: 5200 })).toBe(true);
  });

  // 135 category, then folder, and nothing for what is missing
  it("names the category and the folder under a row", () => {
    expect(savedLine(rows[0]!, folders)).toBe("Shelter, Tatras");
    expect(savedLine(rows[1]!, folders)).toBe("");
    expect(savedLine(row("X", { folderID: "gone", category: "Spring" }), folders)).toBe("Spring");
  });

  // 135 a line's or an area's box goes to the map as west, south, east, north
  it("reads a box for a shape and none for a point", () => {
    expect(savedBox(rows[1]!)).toEqual([2, 1, 4, 3]);
    expect(savedBox(rows[0]!)).toBeUndefined();
  });

  // 135 a date the browser cannot read leaves the line empty
  it("reads a date and leaves an unreadable one empty", () => {
    expect(savedDate("2026-03-01T10:00:00Z")).toMatch(/2026/);
    expect(savedDate("never")).toBe("");
  });
});

const none: SavedChanged = { features: [], deletedFeatures: [], folders: [], deletedFolders: [], total: 3 };

describe("mergeSaved", () => {
  const listing: SavedListing = { folders, features: rows, total: 3, canEdit: true };

  // 308 a changed row takes its place; a new folder joins the others, a renamed one stays where it was
  it("replaces a changed place and a renamed folder in place and appends a new one", () => {
    const merged = mergeSaved(listing, {
      ...none,
      features: [{ ...rows[0]!, name: "Hut 2" }, row("New")],
      total: 4,
      folders: [
        { ...folders[0]!, name: "High Tatras" },
        { id: "F3", name: "Ski", symbol: "folder", isShared: false, isSharedWithMe: false },
      ],
    });
    expect(names(merged.features)).toEqual(["Hut 2", "Ridge", "Lake", "New"]);
    expect(merged.folders.map((each) => each.name)).toEqual(["High Tatras", "Shared hikes", "Ski"]);
    expect(merged.total).toBe(4);
    expect(merged.canEdit).toBe(true);
  });

  // 308 deleted places and folders go, and the phone's own count stands where the list is cut
  it("takes out what was deleted and keeps the phone's total", () => {
    const merged = mergeSaved(
      { ...listing, total: 5200 },
      { ...none, deletedFeatures: ["Hut", "Gone"], deletedFolders: ["F2", "F9"], total: 5198 },
    );
    expect(names(merged.features)).toEqual(["Ridge", "Lake"]);
    expect(merged.folders.map((each) => each.id)).toEqual(["F1"]);
    expect(merged.total).toBe(5198);
  });

  // 308 nothing changed, the listing is the same in every part
  it("leaves a listing as it is for an answer that changed nothing", () => {
    expect(mergeSaved(listing, none)).toEqual(listing);
  });

  // 308 the input is not written to
  it("does not change the listing it was given", () => {
    const before = structuredClone(listing);
    mergeSaved(listing, { ...none, deletedFeatures: ["Hut"], deletedFolders: ["F1"], total: 2 });
    expect(listing).toEqual(before);
  });
});

describe("canEditSaved", () => {
  const folderRows: SavedFolder[] = [
    { ...folders[0]!, canEdit: true },
    { ...folders[1]!, canEdit: false },
  ];
  const listing: SavedListing = { folders: folderRows, features: rows, total: 3, canEdit: true };

  // 308 a phone that does not say it takes edits is read only, and so is a folder it holds read only
  it("allows an edit only where the phone takes them and the folder is not read only", () => {
    expect(canEditSaved(listing, rows[0]!)).toBe(true);
    expect(canEditSaved(listing, rows[1]!)).toBe(true);
    expect(canEditSaved(listing, rows[2]!)).toBe(false);
    expect(canEditSaved({ ...listing, canEdit: undefined }, rows[0]!)).toBe(false);
    expect(canEditSaved(null, rows[0]!)).toBe(false);
    expect(canEditSaved(listing, row("Lost", { folderID: "F9" }))).toBe(true);
  });
});

describe("tickedSaved", () => {
  // 308 only the ticked places the filters still show are acted on, in the order shown
  it("keeps the ticked rows that are shown, in order", () => {
    expect(tickedSaved(rows, new Set(["Lake", "Hut", "Gone"]))).toEqual(["Hut", "Lake"]);
    expect(tickedSaved(rows, new Set())).toEqual([]);
    expect(tickedSaved([], new Set(["Hut"]))).toEqual([]);
  });
});
