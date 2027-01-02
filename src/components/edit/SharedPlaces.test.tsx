import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import type { Answer } from "@/backend/types";
import type { Packages, Portable, SharedPlacesOffer } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { addSources } from "./AddLayer";
import { AddLayerModal } from "./AddLayerModal";

const offer: SharedPlacesOffer = {
  symbol: "map",
  kinds: [
    { id: "point", title: "Points", symbol: "mappin" },
    { id: "line", title: "Lines", symbol: "scribble" },
    { id: "area", title: "Areas", symbol: "square.dashed" },
  ],
};
const listing = (sharedPlaces?: SharedPlacesOffer): Packages => ({ rows: [], ticked: [], sharedPlaces });
const made: Answer<Portable> = { ok: true, value: { id: "M", name: "Tatras" } };

const phone = (sharedPlaces?: SharedPlacesOffer) =>
  vi.spyOn(backend, "packages").mockResolvedValue({ ok: true, value: listing(sharedPlaces) });
const asks = (answer: () => Promise<Answer<Portable>>) =>
  vi.spyOn(backend, "addSharedPlaces").mockImplementation(answer);

const add = () => screen.getByRole("button", { name: "Add" }) as HTMLButtonElement;
const named = (name: string) => fireEvent.change(screen.getByLabelText("Name"), { target: { value: name } });
const kind = (name: string) => screen.getByRole("switch", { name }) as HTMLInputElement;

async function open() {
  render(<AddLayerModal />);
  fireEvent.click(await screen.findByRole("button", { name: /^Shared layer/ }));
}

// 414 a layer of shared places could be made on the phone alone
describe("Add layer's shared places", () => {
  beforeEach(() => {
    resetViewer();
    useViewer.setState({ mapID: "M", editToken: "t", portable: { id: "M", name: "Tatras" }, addingPackages: true });
    vi.spyOn(backend, "maps").mockRejectedValue(new Error("not asked here"));
  });
  afterEach(() => vi.restoreAllMocks());

  // 414 an older phone, the site and a switched-off feature list none
  it("is not offered where the listing says nothing of it", async () => {
    phone();
    render(<AddLayerModal />);
    await waitFor(() => expect(useViewer.getState().packages).not.toBeNull());
    expect(document.querySelector("#addFrom-shared")).toBeNull();
    expect(addSources()).not.toContain("shared");
  });

  // 414 points are on at first, as on the phone
  it("adds the trimmed name, the picked mark and kinds, and closes", async () => {
    phone(offer);
    const asked = asks(async () => made);
    await open();
    expect([kind("Points").checked, kind("Lines").checked, kind("Areas").checked]).toEqual([true, false, false]);
    expect(screen.getByText(/Invite people on the phone/)).toBeTruthy();
    named("  Springs ");
    fireEvent.click(kind("Areas"));
    await act(async () => fireEvent.click(add()));
    expect(asked.mock.calls).toEqual([["M", "Springs", "map", ["point", "area"]]]);
    await waitFor(() => expect(useViewer.getState().addingPackages).toBe(false));
  });

  // 414 the phone refuses both, so neither is asked
  it("keeps Add off for a blank name or no kind", async () => {
    phone(offer);
    await open();
    expect(add().disabled).toBe(true);
    named("   ");
    expect(add().disabled).toBe(true);
    named("Springs");
    expect(add().disabled).toBe(false);
    fireEvent.click(kind("Points"));
    expect(add().disabled).toBe(true);
  });

  // 414 a second press would make a second layer in iCloud
  it("asks once for a double press", async () => {
    phone(offer);
    let answer: (value: Answer<Portable>) => void = () => {};
    const asked = asks(() => new Promise((resolve) => (answer = resolve)));
    await open();
    named("Springs");
    fireEvent.click(add());
    fireEvent.click(add());
    await waitFor(() => expect(add().disabled).toBe(true));
    await act(async () => answer(made));
    expect(asked).toHaveBeenCalledTimes(1);
  });

  // 414 what was typed stays for another try
  it.each([
    ["a refusal", async (): Promise<Answer<Portable>> => ({ ok: false, status: 403, said: "Locked on the phone" })],
    ["a lost connection", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("stays open with its fields after %s", async (_what, answer) => {
    phone(offer);
    asks(answer);
    await open();
    named("Springs");
    await act(async () => fireEvent.click(add()));
    expect(useViewer.getState().addingPackages).toBe(true);
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Springs");
    expect(add().disabled).toBe(false);
  });
});
