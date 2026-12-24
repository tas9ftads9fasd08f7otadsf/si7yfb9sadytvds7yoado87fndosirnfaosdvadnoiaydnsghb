import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailsLayout, LayoutBlock } from "@/lib/types";
import { resetViewer } from "@/store/viewer";
import { DetailsLayoutPanel } from "./DetailsLayoutPanel";

const block = (handle: string): LayoutBlock => ({ handle, kind: "text", name: handle, value: handle, counts: true });
const layout = (...sections: string[][]): DetailsLayout => ({
  sections: sections.map((handles, index) => ({ name: `Section ${index + 1}`, blocks: handles.map(block) })),
  used: 3,
  limit: 10,
  parts: [],
  keys: [],
  offers: [],
  words: { sectionTitle: "Title", addContent: "Add content" },
});

const transfer = () => {
  const data = new Map<string, string>();
  return {
    setData: (kind: string, value: string) => data.set(kind, value),
    getData: (kind: string) => data.get(kind) ?? "",
    get types() {
      return [...data.keys()];
    },
    effectAllowed: "",
  };
};
type Transfer = ReturnType<typeof transfer>;

const handle = (id: string) => document.querySelector(`[data-handle="${id}"] .handle`)!;
const section = (index: number) => document.querySelector(`.layout-section[data-section="${index}"]`)!;
const row = (id: string) => document.querySelector(`.layout-item[data-handle="${id}"]`)!;

const at = (kind: "dragOver" | "drop", index: number, clientY: number, dataTransfer: Transfer) => {
  const event = createEvent[kind](section(index), { dataTransfer });
  Object.defineProperty(event, "clientY", { value: clientY });
  fireEvent(section(index), event);
  return event;
};

describe("a Details block dragged by its handle", () => {
  beforeEach(() => {
    resetViewer();
    // each row is 40 high, 50 from the next, counted within its own section
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const rows = Array.from(this.parentElement?.querySelectorAll(".layout-item") ?? []);
      return { top: rows.indexOf(this) * 50, height: 40 } as DOMRect;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  const show = (shown: DetailsLayout) => {
    const send = vi.fn();
    const panel = (now: DetailsLayout) => <DetailsLayoutPanel layout={now} scoped={(query) => query} onSend={send} />;
    const { rerender } = render(panel(shown));
    return { send, reread: (now: DetailsLayout) => act(() => rerender(panel(now))) };
  };

  // 341: down its own section the phone counts the place without the block.
  it("moves down its own section to the line shown", () => {
    const { send } = show(layout(["a", "b", "c"]));
    const data = transfer();
    fireEvent.dragStart(handle("a"), { dataTransfer: data });
    expect(row("a").hasAttribute("data-dragged")).toBe(true);
    expect(at("dragOver", 0, 60, data).defaultPrevented).toBe(true);
    expect(row("b").getAttribute("data-drop")).toBeNull();
    at("dragOver", 0, 80, data);
    expect(row("c").getAttribute("data-drop")).toBe("before");
    at("drop", 0, 80, data);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      details: "move",
      section: "0",
      block: "0",
      was: "a",
      toSection: "0",
      toPlace: "1",
    });
    expect(document.querySelector("[data-drop], [data-dragged]")).toBeNull();
  });

  // 341
  it("moves to the foot of its section, up it, and into another", () => {
    const { send } = show(layout(["a", "b", "c"], ["d"]));
    const drag = (id: string, to: number, y: number) => {
      const data = transfer();
      fireEvent.dragStart(handle(id), { dataTransfer: data });
      at("dragOver", to, y, data);
      const line = document.querySelector("[data-drop]");
      const shown = [line?.getAttribute("data-handle"), line?.getAttribute("data-drop")];
      at("drop", to, y, data);
      const { toSection, toPlace } = send.mock.lastCall![0];
      return [...shown, toSection, toPlace];
    };
    expect(drag("a", 0, 400)).toEqual(["c", "after", "0", "2"]);
    expect(drag("c", 0, 0)).toEqual(["a", "before", "0", "0"]);
    expect(drag("b", 1, 0)).toEqual(["d", "before", "1", "0"]);
    expect(drag("b", 1, 400)).toEqual(["d", "after", "1", "1"]);
    expect(drag("d", 0, 60)).toEqual(["b", "before", "0", "1"]);
  });

  // 341: an empty section has no row to put a line at.
  it("lands in an empty section", () => {
    const { send } = show(layout(["a"], []));
    const data = transfer();
    fireEvent.dragStart(handle("a"), { dataTransfer: data });
    at("dragOver", 1, 5, data);
    expect(section(1).getAttribute("data-drop")).toBe("into");
    at("drop", 1, 5, data);
    expect(send.mock.lastCall![0]).toMatchObject({ was: "a", toSection: "1", toPlace: "0" });
  });

  // 341
  it("asks nothing where it was, once let go elsewhere, or for another drag", () => {
    const { send } = show(layout(["a", "b"], ["c"]));
    const data = transfer();
    fireEvent.dragStart(handle("b"), { dataTransfer: data });
    for (const y of [30, 400]) {
      at("dragOver", 0, y, data);
      expect(document.querySelector("[data-drop]")).toBeNull();
    }
    at("drop", 0, 400, data);
    fireEvent.dragStart(handle("b"), { dataTransfer: data });
    at("dragOver", 1, 0, data);
    fireEvent.dragLeave(section(1), { relatedTarget: document.body });
    expect(document.querySelector("[data-drop]")).toBeNull();
    fireEvent.dragEnd(handle("b"), { dataTransfer: data });
    at("drop", 1, 0, data);

    const layer = transfer();
    layer.setData("text/x-riki-layer", "H");
    expect(at("dragOver", 1, 0, layer).defaultPrevented).toBe(false);
    at("drop", 1, 0, layer);
    expect(send).not.toHaveBeenCalled();
  });

  // 341: another page may change the layout while a block is held.
  it("sends the block's place in a layout read again, and nothing once it is gone", () => {
    const { send, reread } = show(layout(["a", "b"], ["c"]));
    const data = transfer();
    fireEvent.dragStart(handle("b"), { dataTransfer: data });
    reread(layout(["b", "a"], ["c"]));
    at("drop", 1, 0, data);
    expect(send.mock.lastCall![0]).toMatchObject({ section: "0", block: "0", was: "b", toSection: "1" });
    send.mockClear();
    fireEvent.dragStart(handle("b"), { dataTransfer: data });
    reread(layout(["a"], ["c"]));
    at("drop", 1, 0, data);
    expect(send).not.toHaveBeenCalled();
  });

  // 341
  it("offers no drag to the only block of the only section", () => {
    show(layout(["a"]));
    expect(handle("a").getAttribute("draggable")).toBe("false");
  });

  // 341: a second Move down used to move the block that had taken its place.
  it("keeps the moved block's settings open", () => {
    const { send, reread } = show(layout(["a", "b", "c"], ["d"]));
    fireEvent.click(handle("a"));
    fireEvent.click(screen.getByRole("button", { name: "Move down a" }));
    reread(layout(["b", "a", "c"], ["d"]));
    expect(row("a").querySelector(".part-card")!.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Move down a" }));
    expect(send.mock.lastCall![0]).toMatchObject({ block: "1", was: "a", toPlace: "2" });
    reread(layout(["b", "c"], ["d", "a"]));
    expect(screen.getByRole("button", { name: "Move up a" })).toBeTruthy();
    // an edited block of the default layout has another handle at the same place
    reread(layout(["b", "c"], ["d", "e"]));
    expect(screen.getByRole("button", { name: "Move up e" })).toBeTruthy();
  });
});
