import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import type { Answer } from "@/backend/types";
import type { Packages, Portable, SavedLayerOffer } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { addSources } from "./AddLayer";
import { AddLayerModal } from "./AddLayerModal";

const offer: SavedLayerOffer = {
  name: "Saved",
  detail: "Everything you saved",
  symbol: "star",
  foldersTitle: "Folders",
  footnote: "Each keeps its look.",
  folders: [
    { id: "everything", title: "Everything", symbol: "star" },
    { id: "H", title: "Huts", symbol: "house" },
    { id: "U", title: "Unfiled", symbol: "tray" },
  ],
};
const listing = (savedLayer?: SavedLayerOffer): Packages => ({ rows: [], ticked: [], savedLayer });
const made: Answer<Portable> = { ok: true, value: { id: "M", name: "Tatras" } };

const phone = (savedLayer?: SavedLayerOffer) =>
  vi.spyOn(backend, "packages").mockResolvedValue({ ok: true, value: listing(savedLayer) });
const asks = (answer: Answer<Portable> = made) => vi.spyOn(backend, "addSavedLayer").mockResolvedValue(answer);

const add = () => screen.getByRole("button", { name: "Add" }) as HTMLButtonElement;
const row = (name: string) => screen.getByRole("button", { name });
const ticks = () => ["Everything", "Huts", "Unfiled"].map((name) => row(name).getAttribute("aria-pressed") === "true");

async function open() {
  render(<AddLayerModal />);
  fireEvent.click(await screen.findByRole("button", { name: /^Saved/ }));
}

// 415 saved places could be put on a map on the phone alone
describe("Add layer's saved places", () => {
  beforeEach(() => {
    resetViewer();
    useViewer.setState({ mapID: "M", editToken: "t", portable: { id: "M", name: "Tatras" }, addingPackages: true });
    vi.spyOn(backend, "maps").mockRejectedValue(new Error("not asked here"));
  });
  afterEach(() => vi.restoreAllMocks());

  // 415 an older phone, the site and a map drawing them list none
  it("is not offered where the listing says nothing of it", async () => {
    phone();
    render(<AddLayerModal />);
    await waitFor(() => expect(useViewer.getState().packages).not.toBeNull());
    expect(document.querySelector("#addFrom-saved")).toBeNull();
    expect(addSources()).not.toContain("saved");
  });

  // 415 Everything is ticked at first, as on the phone
  it("adds every folder unless one is unticked", async () => {
    phone(offer);
    const asked = asks();
    await open();
    expect(ticks()).toEqual([true, true, true]);
    await act(async () => fireEvent.click(add()));
    expect(asked.mock.calls).toEqual([["M", "everything"]]);
    await waitFor(() => expect(useViewer.getState().addingPackages).toBe(false));
  });

  // 415
  it("asks for the ticked folders alone", async () => {
    phone(offer);
    const asked = asks();
    await open();
    fireEvent.click(row("Huts"));
    expect(ticks()).toEqual([false, false, true]);
    await act(async () => fireEvent.click(add()));
    expect(asked.mock.calls).toEqual([["M", "U"]]);
  });

  // 415 the phone adds no layer drawing nothing
  it("keeps Add off with nothing ticked", async () => {
    phone(offer);
    await open();
    fireEvent.click(row("Everything"));
    expect(ticks()).toEqual([false, false, false]);
    expect(add().disabled).toBe(true);
    fireEvent.click(row("Everything"));
    expect(add().disabled).toBe(false);
  });

  // 415 a folder deleted on the phone meanwhile is no longer listed
  it("asks the offer again after a refusal and stays open", async () => {
    const listed = phone(offer);
    asks({ ok: false, status: 409, said: "The phone keeps no such folder" });
    await open();
    await act(async () => fireEvent.click(add()));
    await waitFor(() => expect(listed).toHaveBeenCalledTimes(2));
    expect(useViewer.getState().addingPackages).toBe(true);
  });
});
