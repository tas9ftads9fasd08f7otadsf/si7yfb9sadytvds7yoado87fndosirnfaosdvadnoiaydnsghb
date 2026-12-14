import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SavedFolder, SavedListing, SavedRow } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { PlacePanel } from "./PlacePanel";
import { exportScope } from "./SavedFiles";
import { SavedPage } from "./SavedPage";

const fake = vi.hoisted(() => ({
  savedExport: vi.fn(),
  savedImportPreview: vi.fn(),
  savedImport: vi.fn(),
  savedCopy: vi.fn(),
}));
vi.mock("@backend", async (original) => {
  const phone = await original<typeof import("@/targets/phone/backend")>();
  return { backend: { ...phone.backend, offers: () => true, ...fake } };
});

const row = (id: string, more: Partial<SavedRow> = {}): SavedRow => ({
  id,
  name: id,
  kind: "point",
  latitude: 48.1,
  longitude: 17.1,
  savedAt: "2026-03-01T10:00:00Z",
  isComplete: true,
  ...more,
});
const folder = (id: string, name: string, more: Partial<SavedFolder> = {}): SavedFolder => ({
  id,
  name,
  symbol: "folder",
  isShared: false,
  isSharedWithMe: false,
  canEdit: true,
  canRename: true,
  canDelete: true,
  ...more,
});
const listing: SavedListing = {
  canEdit: true,
  files: true,
  total: 2,
  folders: [folder("F1", "Tatras"), folder("F2", "Rita's", { canEdit: false, canRename: false, canDelete: false })],
  features: [row("Hut", { folderID: "F1" }), row("Bench", { folderID: "F2" })],
};
const preview = {
  title: "Import “Tatry”",
  summary: "2 points · 1 lines",
  importable: 2,
  skipped: 1,
  skippedNote: "1 already saved, skipped",
  fileFolders: ["Trips"],
  keepFolders: "Keep the file’s folders (1)",
};
const nothing = { features: [], deletedFeatures: [], folders: [], deletedFolders: [], total: 2 };

const seed = (saved: SavedListing = listing, filter = "all") => {
  history.replaceState(null, "", "/saved");
  useViewer.setState({
    editToken: "t",
    route: { screen: "saved" },
    saved,
    savedFilter: { text: "", kind: "all", folder: filter },
  });
};
const pick = (file: File) =>
  fireEvent.change(document.getElementById("savedImportFile") as HTMLInputElement, { target: { files: [file] } });

describe("Saved's export, import and copy", () => {
  beforeEach(() => {
    resetViewer();
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
  });

  // 318 an older phone answers none of these, so the page offers none
  it("offers no export, import or copy to a phone that does not say it takes files", () => {
    seed({ ...listing, files: undefined });
    render(<SavedPage />);
    expect(document.getElementById("savedExport")).toBeNull();
    expect(document.getElementById("savedImport")).toBeNull();
    useViewer.setState({ place: { found: [], lng: 17.1, lat: 48.1, saved: listing.features[1] } });
    render(<PlacePanel />);
    expect(document.getElementById("savedCopy")).toBeNull();
  });

  // 318 Export takes the ticked places, else the folder shown, else everything
  it("exports what is ticked, the folder shown, or everything", () => {
    expect(exportScope({ text: "", kind: "all", folder: "all" }, [])).toEqual({});
    expect(exportScope({ text: "", kind: "all", folder: "unfiled" }, [])).toEqual({});
    expect(exportScope({ text: "", kind: "all", folder: "F1" }, [])).toEqual({ folder: "F1" });
    expect(exportScope({ text: "", kind: "all", folder: "F1" }, ["A"])).toEqual({ ids: ["A"] });
  });

  // 318 Export as: a format with what it loses, then the file downloads under the phone's name
  it("downloads the folder shown in the format picked", async () => {
    fake.savedExport.mockResolvedValue({ ok: true, value: { blob: new Blob(["x"]), name: "Tatras.gpx" } });
    seed(listing, "F1");
    render(<SavedPage />);
    fireEvent.click(document.getElementById("savedExport")!);
    const form = screen.getByRole("form", { name: "Export" });
    expect(within(form).getByRole("button", { name: "KMZ" }).getAttribute("aria-pressed")).toBe("true");
    expect(document.getElementById("savedExportNote")?.textContent).toBe("Keeps the pictures inside the file.");
    fireEvent.click(within(form).getByRole("button", { name: "GPX" }));
    expect(document.getElementById("savedExportNote")?.textContent).toBe(
      "Areas become outlines, and the look is lost.",
    );
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    fireEvent.click(document.getElementById("savedExportYes")!);
    await waitFor(() => expect(fake.savedExport).toHaveBeenCalledWith("gpx", { folder: "F1" }));
    await waitFor(() => expect(clicked).toHaveBeenCalled());
    await waitFor(() => expect(document.getElementById("savedExportForm")).toBeNull());
    clicked.mockRestore();
  });

  // 318 the import sheet's lines come from the phone; the folder shown is where it goes first
  it("previews a file into the folder shown, then imports it as asked", async () => {
    fake.savedImportPreview.mockResolvedValue({ ok: true, value: preview });
    fake.savedImport.mockResolvedValue({
      ok: true,
      value: { ...nothing, features: [row("Lake", { folderID: "F1", savedAt: "2026-06-01T10:00:00Z" })], total: 3 },
    });
    seed(listing, "F1");
    render(<SavedPage />);
    const file = new File(["<gpx/>"], "Tatry.gpx");
    pick(file);
    await screen.findByText("2 points · 1 lines");
    expect(fake.savedImportPreview).toHaveBeenCalledWith({ file, into: "F1", keepFolders: false });
    expect(screen.getByRole("form", { name: "Import “Tatry”" })).toBeTruthy();
    expect(document.getElementById("savedImportSkipped")?.textContent).toBe("1 already saved, skipped");
    const into = document.getElementById("savedImportInto") as HTMLSelectElement;
    expect([...into.options].map((each) => each.value)).toEqual(["new", "F1", "unfiled"]);
    fireEvent.click(document.getElementById("savedImportKeepFolders")!);
    await waitFor(() =>
      expect(fake.savedImportPreview).toHaveBeenLastCalledWith({ file, into: "F1", keepFolders: true }),
    );
    fireEvent.click(document.getElementById("savedImportYes")!);
    await waitFor(() =>
      expect(fake.savedImport).toHaveBeenCalledWith({ file, into: "F1", folderName: "", keepFolders: true }),
    );
    await waitFor(() => expect(document.getElementById("savedImportForm")).toBeNull());
    expect(useViewer.getState().saved?.features.map((each) => each.id)).toContain("Lake");
  });

  // 318 a new folder is named by the file unless named; a file with nothing new cannot be imported
  it("names a new folder and will not import a file with nothing new", async () => {
    fake.savedImportPreview.mockResolvedValue({ ok: true, value: { ...preview, importable: 0 } });
    seed();
    render(<SavedPage />);
    pick(new File(["<gpx/>"], "Tatry.gpx"));
    await screen.findByText("2 points · 1 lines");
    expect((document.getElementById("savedImportInto") as HTMLSelectElement).value).toBe("new");
    expect(document.getElementById("savedImportName")?.getAttribute("placeholder")).toBe("Tatry");
    expect((document.getElementById("savedImportYes") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(document.getElementById("savedImportInto")!, { target: { value: "unfiled" } });
    expect(document.getElementById("savedImportName")).toBeNull();
  });

  // 318 an unreadable file says the phone's words and offers no Import
  it("shows the phone's words for a file it cannot read", async () => {
    fake.savedImportPreview.mockResolvedValue({
      ok: false,
      status: 422,
      said: "Nothing in this file could be read as places, lines or areas.",
    });
    seed();
    render(<SavedPage />);
    pick(new File(["?"], "odd.kml"));
    await waitFor(() =>
      expect(useViewer.getState().notice).toBe("Nothing in this file could be read as places, lines or areas."),
    );
    expect((document.getElementById("savedImportYes") as HTMLButtonElement).disabled).toBe(true);
  });

  // 318 a place in a folder read only here offers Save a copy, which lands Unfiled
  it("saves a copy of a place read only here", async () => {
    fake.savedCopy.mockResolvedValue({ ok: true, value: { ...nothing, features: [row("Bench copy")], total: 3 } });
    seed();
    useViewer.setState({ place: { found: [], lng: 17.1, lat: 48.1, saved: listing.features[1] } });
    render(<PlacePanel />);
    expect(document.getElementById("savedEdit")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save a copy" }));
    await waitFor(() => expect(fake.savedCopy).toHaveBeenCalledWith("Bench", null));
    await waitFor(() => expect(useViewer.getState().saved?.total).toBe(3));
  });

  // 318 a place the person may edit is edited, not copied
  it("offers no copy of a place the person may edit", () => {
    seed();
    useViewer.setState({ place: { found: [], lng: 17.1, lat: 48.1, saved: listing.features[0] } });
    render(<PlacePanel />);
    expect(document.getElementById("savedEdit")).toBeTruthy();
    expect(document.getElementById("savedCopy")).toBeNull();
  });
});
