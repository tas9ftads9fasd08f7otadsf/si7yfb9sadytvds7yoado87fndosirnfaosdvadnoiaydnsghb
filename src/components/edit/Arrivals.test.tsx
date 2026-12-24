import { act, createEvent, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import type { Portable } from "@/lib/types";
import { ENGLISH } from "@/lib/words";
import { resetViewer, toggleAddingPackages, useViewer } from "@/store/viewer";
import { AddLayerModal } from "./AddLayerModal";
import { Arrivals } from "./Arrivals";

const portable: Portable = { id: "a", name: "Tatras", stack: [] };
const show = (editToken: string | null = "t") =>
  useViewer.setState({
    standing: "admitted",
    route: { screen: "map", map: "a" },
    mapID: "a",
    editToken,
    portable,
    device: { name: "iPad", maps: [{ id: "a", name: "Tatras", layers: [] }] },
  });
const huts = new File(["{}"], "huts.geojson");
const carrying = (...files: File[]) => ({ dataTransfer: { types: ["Files"], files, dropEffect: "" } });
const paste = (text: string, target: Element = document.body) =>
  fireEvent.paste(target, { clipboardData: { getData: () => text } });
const page = () =>
  render(
    <>
      <input aria-label="search" />
      <input type="file" aria-label="picker" />
      <input type="checkbox" aria-label="switch" />
      <AddLayerModal />
      <Arrivals />
    </>,
  );

describe("Arrivals", () => {
  beforeEach(() => {
    resetViewer();
    history.replaceState(null, "", "/");
    // Never answered: what follows an answer is the map's redraw, not this test's.
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
  });

  // 344 a drop anywhere opens the file part, which sends the file as one picked there
  it("adds a file dropped on the page", async () => {
    const added = vi.spyOn(backend, "addFile").mockReturnValue(new Promise(() => {}));
    show();
    page();
    expect(fireEvent.dragOver(document.body, carrying(huts))).toBe(false);
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe(`${ENGLISH.dropToAdd}Tatras`);
    expect(fireEvent.drop(document.body, carrying(huts))).toBe(false);
    expect(document.querySelector("#dropOverlay")).toBeNull();
    expect(document.querySelector("#addFrom-file")!.getAttribute("aria-pressed")).toBe("true");
    await waitFor(() => expect(added).toHaveBeenCalledTimes(1));
    expect(added.mock.calls[0]?.slice(0, 2)).toEqual(["a", huts]);
    fireEvent.drop(document.body, carrying(huts));
    await waitFor(() => expect(added).toHaveBeenCalledTimes(2));
  });

  // 344 the overlay goes as the file leaves the window, not as it crosses an element
  it("draws the overlay only while a file is over the page", () => {
    show();
    page();
    fireEvent.dragOver(document.body, { dataTransfer: { types: ["text/x-riki-layer"], files: [] } });
    expect(document.querySelector("#dropOverlay")).toBeNull();
    fireEvent.dragOver(document.body, carrying());
    const crossing = createEvent.dragLeave(document.body);
    Object.defineProperty(crossing, "relatedTarget", { value: screen.getByLabelText("search") });
    fireEvent(document.body, crossing);
    expect(document.querySelector("#dropOverlay")).toBeTruthy();
    fireEvent.dragLeave(document.body);
    expect(document.querySelector("#dropOverlay")).toBeNull();
  });

  // 344 left to the browser, a file would open in place of the page
  it("keeps the page for a guest and says why nothing was added", () => {
    show(null);
    page();
    fireEvent.dragOver(document.body, carrying(huts));
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe(ENGLISH.arrivalNeedsEdit);
    expect(document.querySelector("#dropOverlay.refused")).toBeTruthy();
    expect(fireEvent.drop(document.body, carrying(huts))).toBe(false);
    expect(useViewer.getState().notice).toBe(ENGLISH.arrivalNeedsEdit);
    expect(document.querySelector("#addLayerDialog")).toBeNull();
  });

  it("keeps the page on a screen that takes no file, and leaves a picker its own", () => {
    show();
    useViewer.setState({ route: { screen: "settings" } });
    page();
    expect(fireEvent.dragOver(document.body, carrying(huts))).toBe(false);
    expect(document.querySelector("#dropOverlay")).toBeNull();
    expect(fireEvent.drop(document.body, carrying(huts))).toBe(false);
    expect(fireEvent.drop(screen.getByLabelText("picker"), carrying(huts))).toBe(true);
    expect(document.querySelector("#addLayerDialog")).toBeNull();
  });

  // 344 filled in for the person to send; the phone is asked nothing yet
  it("fills a pasted address in and sends nothing", () => {
    const read = vi.spyOn(backend, "readAddress");
    show();
    page();
    paste(" https://t.test/{z}/{x}/{y}.png ");
    const field = () => document.querySelector<HTMLInputElement>("#addLayerPart input[type=url]")!;
    expect(field().id).toBe("tileAddress");
    expect(field().value).toBe("https://t.test/{z}/{x}/{y}.png");
    paste("https://t.test/ows?service=WMS");
    expect(field().id).toBe("serviceAddress");
    expect(field().value).toBe("https://t.test/ows?service=WMS");
    paste("https://t.test/area.pmtiles");
    expect(field().id).toBe("fileAddress");
    expect(field().value).toBe("https://t.test/area.pmtiles");
    expect(read).not.toHaveBeenCalled();
  });

  it("starts empty again once Add layer was closed", () => {
    show();
    page();
    paste("https://t.test/a");
    act(toggleAddingPackages);
    act(toggleAddingPackages);
    expect(document.querySelector<HTMLInputElement>("#tileAddress")!.value).toBe("");
  });

  it("leaves a paste into a field, or of anything but an address, to the browser", () => {
    show();
    page();
    screen.getByLabelText("search").focus();
    expect(paste("https://t.test/a", screen.getByLabelText("search"))).toBe(true);
    expect(paste("https://t.test/a")).toBe(true);
    screen.getByLabelText("search").blur();
    expect(paste("Tatras")).toBe(true);
    expect(document.querySelector("#addLayerDialog")).toBeNull();
    screen.getByLabelText("switch").focus();
    expect(paste("https://t.test/a", screen.getByLabelText("switch"))).toBe(false);
    expect(document.querySelector("#addLayerDialog")).toBeTruthy();
  });
});
