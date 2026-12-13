import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SavedChanged, SavedFolder, SavedListing, SavedRow } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { PlacePanel } from "./PlacePanel";
import { SavedPage } from "./SavedPage";
import { savedChangeOf } from "./SavedEditor";

const fake = vi.hoisted(() => ({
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
const changed = (more: Partial<SavedChanged>) => ({
  ok: true as const,
  value: { features: [], deletedFeatures: [], folders: [], deletedFolders: [], total: 3, ...more },
});

const listing: SavedListing = {
  canEdit: true,
  total: 3,
  folders: [
    folder("F1", "Tatras"),
    folder("F2", "Rita's", { canEdit: false, canRename: false, canDelete: false, isSharedWithMe: true }),
    folder("F3", "Ours", { isShared: true, canDelete: false }),
  ],
  features: [
    row("Hut", {
      folderID: "F1",
      category: "Shelter",
      note: "Water",
      symbol: "house.fill",
      ink: "#B5651D",
      savedAt: "2026-05-01T10:00:00Z",
    }),
    row("Trail", { kind: "line", folderID: "F2", savedAt: "2026-04-01T10:00:00Z" }),
    row("Spring", { savedAt: "2026-03-01T10:00:00Z" }),
  ],
};

const seed = (saved: SavedListing = listing, filter = "all") => {
  history.replaceState(null, "", "/saved");
  useViewer.setState({
    editToken: "t",
    route: { screen: "saved" },
    saved,
    savedFilter: { text: "", kind: "all", folder: filter },
  });
};
const rowsOf = () => [...document.querySelectorAll("[data-saved]")].map((each) => each.getAttribute("data-saved"));

describe("the Saved tab's tools", () => {
  beforeEach(() => {
    resetViewer();
    vi.clearAllMocks();
  });

  // 308 a phone that takes no edits is shown no tool at all
  it("shows no tool for a phone that does not say it takes edits", () => {
    seed({ ...listing, canEdit: undefined });
    render(<SavedPage />);
    for (const name of ["New folder", "Select"]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  // 308 New folder asks a name, trims it, and sends it; Cancel sends nothing
  it("makes a folder from the name typed", async () => {
    seed();
    fake.savedNewFolder.mockResolvedValue(changed({ folders: [folder("F4", "Ski")] }));
    render(<SavedPage />);
    fireEvent.click(screen.getByRole("button", { name: /New folder/ }));
    const add = screen.getByRole("button", { name: "Add" }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "  Ski  " } });
    fireEvent.click(add);
    await waitFor(() => expect(fake.savedNewFolder).toHaveBeenCalledWith("Ski"));
    await waitFor(() => expect(screen.queryByLabelText("Name")).toBeNull());
    expect(useViewer.getState().saved?.folders.map((each) => each.name)).toContain("Ski");
    fireEvent.click(screen.getByRole("button", { name: /New folder/ }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Name")).toBeNull();
    expect(fake.savedNewFolder).toHaveBeenCalledTimes(1);
  });

  // 308 a refused name keeps the form open with what was typed, and the phone's words are shown
  it("keeps the form open when the phone refuses the name", async () => {
    seed();
    fake.savedNewFolder.mockResolvedValue({ ok: false, status: 400, said: "A name cannot be empty" });
    render(<SavedPage />);
    fireEvent.click(screen.getByRole("button", { name: /New folder/ }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(useViewer.getState().notice).toBe("A name cannot be empty"));
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("x");
  });

  // 308 only a folder the phone lets be renamed or deleted offers it: not Rita's, not one the phone shares
  it("offers Rename and Delete folder only where the phone allows them", () => {
    seed(listing, "F1");
    const { unmount } = render(<SavedPage />);
    expect(screen.getByRole("button", { name: "Rename" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete folder" })).toBeTruthy();
    unmount();
    seed(listing, "F3");
    const shared = render(<SavedPage />);
    expect(screen.getByRole("button", { name: "Rename" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete folder" })).toBeNull();
    shared.unmount();
    for (const each of ["F2", "all", "unfiled"]) {
      seed(listing, each);
      const part = render(<SavedPage />);
      expect(screen.queryByRole("button", { name: "Rename" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Delete folder" })).toBeNull();
      part.unmount();
    }
  });

  // 308 the rename sends the new name only when it differs
  it("renames a folder, and sends nothing for the same name", async () => {
    seed(listing, "F1");
    fake.savedRenameFolder.mockResolvedValue(changed({ folders: [folder("F1", "High Tatras")] }));
    render(<SavedPage />);
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Tatras");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByLabelText("Name")).toBeNull());
    expect(fake.savedRenameFolder).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "High Tatras" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(fake.savedRenameFolder).toHaveBeenCalledWith("F1", "High Tatras"));
  });

  // 308 deleting a folder asks as the app does: keep its features unfiled, take them too, or cancel
  it("asks what to do with a folder's features before deleting it", async () => {
    seed(listing, "F1");
    fake.savedDeleteFolder.mockResolvedValue(changed({ deletedFolders: ["F1"], features: [row("Hut")] }));
    render(<SavedPage />);
    fireEvent.click(screen.getByRole("button", { name: "Delete folder" }));
    const ask = screen.getByRole("alertdialog", { name: "Delete Tatras?" });
    fireEvent.click(within(ask).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fake.savedDeleteFolder).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete folder" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep its features, unfiled" }));
    await waitFor(() => expect(fake.savedDeleteFolder).toHaveBeenCalledWith("F1", true));
    expect(useViewer.getState().saved?.folders.map((each) => each.id)).toEqual(["F2", "F3"]);
    expect(useViewer.getState().savedFilter.folder).toBe("all");
  });

  it("can take the folder's features with it", async () => {
    seed(listing, "F1");
    fake.savedDeleteFolder.mockResolvedValue(changed({ deletedFolders: ["F1"], deletedFeatures: ["Hut"], total: 2 }));
    render(<SavedPage />);
    fireEvent.click(screen.getByRole("button", { name: "Delete folder" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete its features too" }));
    await waitFor(() => expect(fake.savedDeleteFolder).toHaveBeenCalledWith("F1", false));
    await waitFor(() => expect(rowsOf()).toEqual(["Trail", "Spring"]));
  });

  // 308 Select ticks rows (not a read-only folder's), moves them in one call, and ends the selection
  it("moves the ticked places to a folder", async () => {
    seed();
    fake.savedMove.mockResolvedValue(
      changed({ features: [row("Hut", { folderID: "F3" }), row("Spring", { folderID: "F3" })] }),
    );
    render(<SavedPage />);
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    const move = screen.getByRole("button", { name: "Move" }) as HTMLButtonElement;
    expect(move.disabled).toBe(true);
    fireEvent.click(document.querySelector("[data-saved=Hut]")!);
    fireEvent.click(document.querySelector("[data-saved=Spring]")!);
    expect(document.querySelectorAll(".saved-pick")).toHaveLength(2);
    const target = screen.getByLabelText("Move to…") as HTMLSelectElement;
    expect([...target.options].map((each) => each.textContent)).toEqual(["Move to…", "Unfiled", "Tatras", "Ours"]);
    expect(move.disabled).toBe(true);
    fireEvent.change(target, { target: { value: "F3" } });
    fireEvent.click(move);
    await waitFor(() => expect(fake.savedMove).toHaveBeenCalledWith(["Hut", "Spring"], "F3"));
    await waitFor(() => expect(screen.queryByLabelText("Move to…")).toBeNull());
  });

  it("moves the ticked places out of every folder", async () => {
    seed();
    fake.savedMove.mockResolvedValue(changed({ features: [row("Hut")] }));
    render(<SavedPage />);
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    fireEvent.click(document.querySelector("[data-saved=Hut]")!);
    fireEvent.change(screen.getByLabelText("Move to…"), { target: { value: "unfiled" } });
    fireEvent.click(screen.getByRole("button", { name: "Move" }));
    await waitFor(() => expect(fake.savedMove).toHaveBeenCalledWith(["Hut"], null));
  });

  // 308 a row of a read-only folder cannot be ticked: it opens as ever
  it("does not tick a place of a folder that is read only", () => {
    seed();
    render(<SavedPage />);
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    expect(document.querySelector("[data-saved=Trail] .saved-pick")).toBeNull();
    fireEvent.click(document.querySelector("[data-saved=Trail]")!);
    expect(location.pathname).toBe("/saved/Trail");
  });

  // 308 deleting the ticked asks with their count first; only the ones still shown are deleted
  it("asks before deleting the ticked places, and counts them", async () => {
    seed();
    fake.savedDelete.mockResolvedValue(changed({ deletedFeatures: ["Hut", "Spring"], total: 1 }));
    render(<SavedPage />);
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    const remove = screen.getByRole("button", { name: "Delete" }) as HTMLButtonElement;
    expect(remove.disabled).toBe(true);
    fireEvent.click(document.querySelector("[data-saved=Hut]")!);
    fireEvent.click(document.querySelector("[data-saved=Spring]")!);
    fireEvent.change(screen.getByLabelText("Search saved"), { target: { value: "spring" } });
    fireEvent.click(remove);
    const ask = screen.getByRole("alertdialog", { name: "Delete 1 saved?" });
    fireEvent.click(within(ask).getByRole("button", { name: "Cancel" }));
    expect(fake.savedDelete).not.toHaveBeenCalled();
    fireEvent.click(remove);
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(fake.savedDelete).toHaveBeenCalledWith(["Spring"]));
  });
});

describe("the place panel's editor", () => {
  const marks = {
    kind: "symbols" as const,
    title: "Icon",
    key: "pointIcon",
    options: [
      { id: "house.fill", title: "house.fill", detail: "Places" },
      { id: "drop.fill", title: "drop.fill", detail: "Places" },
    ],
  };
  const open = (id: string) => {
    seed();
    useViewer.setState({
      savedMarks: marks,
      place: { found: [], lng: 17.1, lat: 48.1, saved: listing.features.find((each) => each.id === id) },
    });
    render(<PlacePanel />);
  };
  beforeEach(() => {
    resetViewer();
    vi.clearAllMocks();
    fake.savedMarks.mockResolvedValue({ ok: true, value: marks });
  });

  // 308 a place in a folder that is read only shows no Edit
  it("offers Edit for a place the phone lets change, not for a read-only folder's or an older phone's", () => {
    open("Trail");
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    cleanupAndSeed({ ...listing, canEdit: undefined }, "Hut");
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  function cleanupAndSeed(saved: SavedListing, id: string) {
    document.body.innerHTML = "";
    seed(saved);
    useViewer.setState({
      place: { found: [], lng: 17.1, lat: 48.1, saved: listing.features.find((each) => each.id === id) },
    });
    render(<PlacePanel />);
  }

  // 308 the form holds the place as it is; Save sends only what changed, then the folder move
  it("sends only the fields that changed, and the move after them", async () => {
    open("Hut");
    fake.savedEdit.mockResolvedValue(
      changed({ features: [row("Hut", { name: "Chata", folderID: "F1", symbol: "drop.fill" })] }),
    );
    fake.savedMove.mockResolvedValue(changed({ features: [row("Chata", { folderID: "F3" })] }));
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Hut");
    expect((screen.getByLabelText("Category") as HTMLInputElement).value).toBe("Shelter");
    expect((screen.getByLabelText("Note") as HTMLTextAreaElement).value).toBe("Water");
    expect((screen.getByLabelText("Folder") as HTMLSelectElement).value).toBe("F1");
    const save = screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Chata " } });
    fireEvent.click(screen.getByRole("button", { name: "drop.fill" }));
    fireEvent.change(screen.getByLabelText("Folder"), { target: { value: "F3" } });
    fireEvent.click(save);
    await waitFor(() => expect(fake.savedEdit).toHaveBeenCalledWith("Hut", { name: "Chata", symbol: "drop.fill" }));
    await waitFor(() => expect(fake.savedMove).toHaveBeenCalledWith(["Hut"], "F3"));
    await waitFor(() => expect(screen.queryByLabelText("Name")).toBeNull());
  });

  // 308 empty fields clear what the place held, and a colour is sent as the field holds it
  it("clears a note and a category by emptying them", async () => {
    open("Hut");
    fake.savedEdit.mockResolvedValue(
      changed({ features: [row("Hut", { folderID: "F1", symbol: "house.fill", ink: "#B5651D" })] }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fake.savedEdit).toHaveBeenCalledWith("Hut", { category: "", note: "" }));
    expect(fake.savedMove).not.toHaveBeenCalled();
  });

  // 308 a blank name cannot be saved, and a refusal keeps the form with what was typed
  it("does not save a blank name, and keeps the form on a refusal", async () => {
    open("Hut");
    fake.savedEdit.mockResolvedValue({ ok: false, status: 400, said: "A name cannot be empty" });
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "  " } });
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Cabin" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(useViewer.getState().notice).toBe("A name cannot be empty"));
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Cabin");
  });

  it("cancels without sending anything", () => {
    open("Hut");
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Name")).toBeNull();
    expect(fake.savedEdit).not.toHaveBeenCalled();
  });

  // 308 Delete asks first, as the app does; yes deletes the one place and closes the panel
  it("asks before deleting the place, then deletes it", async () => {
    open("Spring");
    fake.savedDelete.mockResolvedValue(changed({ deletedFeatures: ["Spring"], total: 2 }));
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(fake.savedDelete).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(fake.savedDelete).toHaveBeenCalledWith(["Spring"]));
    await waitFor(() => expect(useViewer.getState().place).toBeNull());
  });
});

describe("savedChangeOf", () => {
  const hut = row("Hut", { category: "Shelter", note: "Water", symbol: "house.fill", ink: "#B5651D" });
  const same = { name: "Hut", category: "Shelter", note: "Water", symbol: "house.fill", ink: "#b5651d" };

  // 308 each field alone, and a table of what counts as a change
  it.each([
    ["nothing", {}, {}],
    ["a name, trimmed", { name: "  Cabin " }, { name: "Cabin" }],
    ["a category, trimmed", { category: " Hut " }, { category: "Hut" }],
    ["a category emptied", { category: "  " }, { category: "" }],
    ["a note kept as typed", { note: "Water\nSpring " }, { note: "Water\nSpring " }],
    ["a note emptied", { note: "" }, { note: "" }],
    ["a symbol", { symbol: "star" }, { symbol: "star" }],
    ["a symbol cleared", { symbol: "" }, { symbol: "" }],
    ["a colour in another case is none", { ink: "#B5651D" }, {}],
    ["a colour", { ink: "#112233" }, { ink: "#112233" }],
    ["a colour cleared", { ink: "" }, { ink: "" }],
  ])("%s", (_, draft, expected) => {
    expect(savedChangeOf(hut, { ...same, ...draft })).toEqual(expected);
  });

  // 308 a row with none of the optional fields holds empty ones
  it("reads a bare row's missing fields as empty", () => {
    expect(savedChangeOf(row("Spring"), { name: "Spring", category: "", note: "", symbol: "", ink: "" })).toEqual({});
  });
});
