import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import { applySession, resetViewer, useViewer } from "@/store/viewer";
import { AddLayer } from "./AddLayer";

const portable = { id: "M", name: "Tatras" };
const template = "https://t.test/{z}/{x}/{y}.png";

const typed = () =>
  fireEvent.change(document.querySelector("#tileAddress") as HTMLInputElement, { target: { value: template } });

const answering = () => {
  vi.spyOn(backend, "readAddress").mockResolvedValue({ ok: true, value: { kind: "direct" } } as never);
  return vi.spyOn(backend, "addTiles").mockResolvedValue({ ok: true, value: portable } as never);
};

const add = () => fireEvent.click(document.getElementById("addTiles")!);

beforeEach(() => {
  resetViewer();
  vi.restoreAllMocks();
  useViewer.setState({ mapID: "M", editToken: "t", portable });
});
afterEach(cleanup);

describe("a tile address's size", () => {
  // 411 the phone names its sizes in its session; As tested sends none
  it("offers As tested and the phone's sizes, and names none until one is picked", async () => {
    useViewer.setState({ tileSizes: [256, 512] });
    const added = answering();
    render(<AddLayer source="tile" />);
    expect(screen.getByRole("radio", { name: "As tested" }).getAttribute("aria-checked")).toBe("true");
    typed();
    add();
    await waitFor(() => expect(added).toHaveBeenCalledWith("M", template, undefined, undefined));
  });

  // 411
  it("sends the picked size, and none after As tested is picked again", async () => {
    useViewer.setState({ tileSizes: [256, 512] });
    const added = answering();
    render(<AddLayer source="tile" />);
    typed();
    fireEvent.click(screen.getByRole("radio", { name: "512 px" }));
    add();
    await waitFor(() => expect(added).toHaveBeenLastCalledWith("M", template, undefined, 512));
    fireEvent.click(screen.getByRole("radio", { name: "As tested" }));
    add();
    await waitFor(() => expect(added).toHaveBeenLastCalledWith("M", template, undefined, undefined));
  });

  // 411 an older phone's session names no sizes, so the page shows nothing of them
  it("shows nothing where no sizes are offered", () => {
    applySession({ standing: "waiting", tileSizes: [256, 512] });
    expect(useViewer.getState().tileSizes).toEqual([256, 512]);
    applySession({ standing: "waiting" });
    expect(useViewer.getState().tileSizes).toEqual([]);
    render(<AddLayer source="tile" />);
    expect(document.querySelector(".tile-advanced")).toBeNull();
  });
});
