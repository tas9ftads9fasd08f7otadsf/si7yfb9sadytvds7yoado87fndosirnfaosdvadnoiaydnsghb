import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import type { Answer } from "@/backend/types";
import type { AvalancheOffer, OptionSection, Packages } from "@/lib/types";
import { askAvalanche, resetViewer, toggleAddingPackages, useViewer } from "@/store/viewer";
import { AddLayerModal } from "./AddLayerModal";

const NAMES: Record<string, string> = { europe: "Europe", asia: "Asia" };
const OFFLINE = "The continents could not be read. Try again when online.";

const ticking = (ids: string[]): OptionSection => ({
  kind: "ticks",
  title: "Continents",
  key: "avalancheContinent",
  footnote: ids.map((id) => NAMES[id]).join(", ") + ` · ${ids.length} MB`,
  items: Object.entries(NAMES).map(([id, title]) => ({ id, title, light: "", dark: "", isOn: ids.includes(id) })),
});
const unread: OptionSection = { ...ticking([]), footnote: OFFLINE, items: [] };

const offer = (continents?: OptionSection): AvalancheOffer => ({
  name: "Avalanche bulletin",
  symbol: "snowflake",
  detail: "The day's danger",
  footnote: "Every service of the ticked continents",
  continents,
});
const listing = (avalanche?: AvalancheOffer): Packages => ({ rows: [], ticked: [], avalanche });

const ok = (value: Packages): Answer<Packages> => ({ ok: true, value });

/** A phone answering in turn, its last answer from then on. */
function phone(...answers: (Answer<Packages> | Promise<Answer<Packages>>)[]) {
  let turn = 0;
  return vi.spyOn(backend, "packages").mockImplementation(async () => answers[Math.min(turn++, answers.length - 1)]!);
}

async function open() {
  render(<AddLayerModal />);
  fireEvent.click(await screen.findByRole("button", { name: /^Avalanche bulletin/ }));
}

const add = () => screen.getByRole("button", { name: "Add" }) as HTMLButtonElement;
const tick = (name: string) => screen.getByRole("button", { name });
const pressed = (name: string) => tick(name).getAttribute("aria-pressed");

// 368: the layer could be had from the app alone, its continents picked only once it was added.
describe("Add layer's avalanche bulletin", () => {
  beforeEach(() => {
    resetViewer();
    useViewer.setState({ mapID: "M", editToken: "t", portable: { id: "M", name: "Tatras" }, addingPackages: true });
    vi.spyOn(backend, "maps").mockRejectedValue(new Error("not asked here"));
  });
  afterEach(() => vi.restoreAllMocks());

  it("stands under Riki Maps with the phone's words, ticks and summary", async () => {
    const asked = phone(ok(listing(offer(ticking(["europe"])))));
    await open();
    expect([...document.querySelectorAll(".sources button")].slice(0, 2).map((one) => one.id)).toEqual([
      "addFrom-builtin",
      "addFrom-avalanche",
    ]);
    expect([pressed("Europe"), pressed("Asia")]).toEqual(["true", "false"]);
    expect(screen.getByRole("status").textContent).toBe("Europe · 1 MB");
    expect(screen.getByText("Every service of the ticked continents")).toBeTruthy();
    expect(asked.mock.calls).toEqual([["M"]]);
  });

  it.each([
    ["an older phone or the site", undefined],
    ["a map that draws it", null],
  ])("is not offered by %s", async (_who, avalanche) => {
    phone(ok({ ...listing(), avalanche }));
    render(<AddLayerModal />);
    await waitFor(() => expect(useViewer.getState().packages).not.toBeNull());
    expect(document.querySelector("#addFrom-avalanche")).toBeNull();
  });

  it("asks for the continents the packages came without, and waits to add", async () => {
    let answer: (value: Answer<Packages>) => void = () => {};
    const slow = new Promise<Answer<Packages>>((resolve) => (answer = resolve));
    const asked = phone(ok(listing(offer())), slow);
    await open();
    expect(add().disabled).toBe(true);
    await waitFor(() => expect(asked).toHaveBeenLastCalledWith("M", { ticked: [], toggled: undefined }));
    await act(async () => answer(ok(listing(offer(ticking(["asia"]))))));
    expect(pressed("Asia")).toBe("true");
    expect(add().disabled).toBe(false);
  });

  // 368 two quick ticks must not both start from the same answer
  it("sends each tick on what the last one left", async () => {
    const asked = phone(
      ok(listing(offer(ticking(["europe"])))),
      ok(listing(offer(ticking(["europe", "asia"])))),
      ok(listing(offer(ticking(["asia"])))),
    );
    await open();
    fireEvent.click(tick("Asia"));
    fireEvent.click(tick("Europe"));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Asia · 1 MB"));
    expect(asked.mock.calls.slice(1).map(([, ask]) => ask)).toEqual([
      { ticked: ["europe"], toggled: "asia" },
      { ticked: ["europe", "asia"], toggled: "europe" },
    ]);
  });

  it("adds the ticked continents once the last tick is answered, and closes", async () => {
    phone(ok(listing(offer(ticking(["europe"])))), ok(listing(offer(ticking(["europe", "asia"])))));
    const change = vi.spyOn(backend, "change").mockResolvedValue({ ok: true, value: { id: "M", name: "Tatras" } });
    await open();
    fireEvent.click(tick("Asia"));
    fireEvent.click(add());
    expect(add().disabled).toBe(true);
    await waitFor(() => expect(useViewer.getState().addingPackages).toBe(false));
    expect(change.mock.calls.map((call) => call[2])).toEqual([
      { kind: "addAvalanche", continents: ["europe", "asia"] },
    ]);
  });

  // 368 as the app offline: the sentence, and a layer of every continent
  it("says the phone could not read the continents, and still adds the layer", async () => {
    const asked = phone(ok(listing(offer())), ok(listing(offer(unread))));
    const change = vi.spyOn(backend, "change").mockResolvedValue({ ok: true, value: { id: "M", name: "Tatras" } });
    await open();
    expect(await screen.findByText(OFFLINE)).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Continents" })).toBeNull();
    expect(asked).toHaveBeenCalledTimes(2);
    fireEvent.click(add());
    await waitFor(() => expect(change).toHaveBeenCalled());
    expect(change.mock.calls[0]![2]).toEqual({ kind: "addAvalanche", continents: [] });
  });

  // 368 the page stayed a skeleton for ever where the phone did not answer
  it("offers to read the continents again where the phone did not answer", async () => {
    phone(
      ok(listing(offer())),
      { ok: false, status: 503, said: "Busy" },
      { ok: false, status: 503, said: "Still busy" },
      ok(listing(offer(ticking(["europe"])))),
    );
    await open();
    fireEvent.click(await screen.findByRole("button", { name: "Read again" }));
    await waitFor(() => expect(useViewer.getState().notice).toBe("Still busy"));
    expect(add().disabled).toBe(true);
    fireEvent.click(await screen.findByRole("button", { name: "Read again" }));
    await waitFor(() => expect(pressed("Europe")).toBe("true"));
    expect(screen.queryByRole("button", { name: "Read again" })).toBeNull();
    expect(add().disabled).toBe(false);
  });

  it("asks again for unread continents when its page is opened again", async () => {
    phone(ok(listing(offer())), ok(listing(offer(unread))), ok(listing(offer(ticking(["europe"])))));
    await open();
    await screen.findByText(OFFLINE);
    fireEvent.click(document.querySelector("#addFrom-tile")!);
    fireEvent.click(document.querySelector("#addFrom-avalanche")!);
    await waitFor(() => expect(pressed("Europe")).toBe("true"));
  });

  it("says a refusal, stays open and asks what is offered now", async () => {
    phone(ok(listing(offer(ticking(["europe"])))), ok(listing()));
    const said = "This map draws the avalanche bulletin already";
    vi.spyOn(backend, "change").mockResolvedValue({ ok: false, status: 409, said });
    await open();
    fireEvent.click(add());
    await waitFor(() => expect(document.querySelector("#addFrom-avalanche")).toBeNull());
    expect(useViewer.getState().addingPackages).toBe(true);
    expect(useViewer.getState().notice).toBe(said);
  });

  it("keeps the ticks when the phone refuses one", async () => {
    phone(ok(listing(offer(ticking(["europe"])))), { ok: false, status: 409, said: "No" });
    await open();
    await act(() => askAvalanche("asia"));
    expect([pressed("Europe"), pressed("Asia")]).toEqual(["true", "false"]);
    expect(useViewer.getState().notice).toBe("No");
  });

  // 368 the listing was kept from before, so a layer deleted since stayed out of it
  it("reads what is offered anew each time Add layer opens", async () => {
    const asked = phone(ok(listing()), ok(listing(offer(ticking(["europe"])))));
    render(<AddLayerModal />);
    await waitFor(() => expect(useViewer.getState().packages).not.toBeNull());
    act(toggleAddingPackages);
    act(toggleAddingPackages);
    expect(await screen.findByRole("button", { name: /^Avalanche bulletin/ })).toBeTruthy();
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it("drops a late answer for a listing read again since", async () => {
    let answer: (value: Answer<Packages>) => void = () => {};
    const slow = new Promise<Answer<Packages>>((resolve) => (answer = resolve));
    phone(slow);
    useViewer.setState({ packages: listing(offer(ticking(["europe"]))) });
    const asking = askAvalanche("asia");
    await Promise.resolve();
    const fresh = listing();
    useViewer.setState({ packages: fresh });
    answer(ok(listing(offer(ticking(["europe", "asia"])))));
    await asking;
    expect(useViewer.getState().packages).toBe(fresh);
  });

  it("asks nothing with no map open or no offer", async () => {
    const asked = phone(ok(listing()));
    useViewer.setState({ packages: listing() });
    await askAvalanche("asia");
    useViewer.setState({ mapID: null, packages: listing(offer()) });
    await askAvalanche("asia");
    expect(asked).not.toHaveBeenCalled();
  });
});
