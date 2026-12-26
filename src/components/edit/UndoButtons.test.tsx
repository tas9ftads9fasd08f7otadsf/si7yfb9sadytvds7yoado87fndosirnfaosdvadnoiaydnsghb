import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import type { Device, Portable } from "@/lib/types";
import { resetUndo, undoStep, useUndo } from "@/store/undo";
import { resetViewer, useViewer } from "@/store/viewer";
import { typesInto, UndoButtons, undoKey } from "./UndoButtons";

const portable: Portable = { id: "a", name: "Tatras", stack: [], styles: [] };
const device: Device = { name: "iPad", maps: [{ id: "a", name: "Tatras", layers: [] }] };

const press = (init: KeyboardEventInit, on: Element = document.body) =>
  act(() => {
    fireEvent.keyDown(on, init);
  });

describe("Edit map's Undo and Redo", () => {
  beforeEach(() => {
    resetViewer();
    resetUndo();
    vi.spyOn(backend, "maps").mockResolvedValue(device);
    useViewer.setState({ device, portable, mapID: "a", editToken: "t", editing: true });
  });
  afterEach(() => vi.restoreAllMocks());

  const holding = (undo: number, redo: number) =>
    vi.spyOn(backend, "undoState").mockResolvedValue({ ok: true, value: { undo, redo } });
  const answering = () =>
    vi.spyOn(backend, "undo").mockResolvedValue({ ok: true, value: { ...portable, name: "Before" } });

  // 377 a phone without undo answers 404: no button, no shortcut
  it("offers nothing when the phone has no undo", async () => {
    const state = vi.spyOn(backend, "undoState").mockResolvedValue({ ok: false, status: 404, said: "" });
    const undo = answering();
    const { container } = render(<UndoButtons />);
    await waitFor(() => expect(state).toHaveBeenCalled());
    await press({ key: "z", ctrlKey: true });
    expect(container.innerHTML).toBe("");
    expect(undo).not.toHaveBeenCalled();
  });

  // 377 Undo is shown disabled with nothing to take back, Redo only with something to make again
  it("disables Undo with no step and shows no Redo", async () => {
    holding(0, 0);
    render(<UndoButtons />);
    expect(((await screen.findByRole("button", { name: "Undo" })) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Redo" })).toBeNull();
  });

  // 377 the buttons and the keys ask the phone, and the map it answers is taken in
  it("undoes by button and keys, and redoes", async () => {
    holding(2, 1);
    const undo = answering();
    render(<UndoButtons />);
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(useViewer.getState().portable?.name).toBe("Before"));
    expect(undo).toHaveBeenLastCalledWith("a", false);
    for (const [init, redo] of [
      [{ key: "z", metaKey: true }, false],
      [{ key: "Z", metaKey: true, shiftKey: true }, true],
      [{ key: "y", ctrlKey: true }, true],
    ] as const) {
      undo.mockClear();
      await press(init);
      await waitFor(() => expect(undo).toHaveBeenCalledWith("a", redo));
      await act(async () => {});
    }
  });

  // 377 a text field, a held key and an open window keep the keys to themselves
  it("leaves the keys to text fields and windows", async () => {
    holding(1, 0);
    const undo = answering();
    render(
      <>
        <UndoButtons />
        <input aria-label="typed" />
        <textarea aria-label="long" />
      </>,
    );
    await screen.findByRole("button", { name: "Undo" });
    await press({ key: "z", ctrlKey: true }, screen.getByLabelText("typed"));
    await press({ key: "z", ctrlKey: true }, screen.getByLabelText("long"));
    await press({ key: "z", ctrlKey: true, repeat: true });
    const window = document.body.appendChild(document.createElement("dialog"));
    window.setAttribute("open", "");
    await press({ key: "z", ctrlKey: true });
    window.remove();
    expect(undo).not.toHaveBeenCalled();
  });

  // 377 a refusal is said in the page's words, or the phone's for any other
  it.each([
    [412, "The map has been changed since, so nothing was undone."],
    [404, "Nothing to undo"],
    [403, "This map is locked on the phone"],
  ])("says why after a %i", async (status, said) => {
    holding(1, 0);
    vi.spyOn(backend, "undo").mockResolvedValue({ ok: false, status, said: "This map is locked on the phone" });
    render(<UndoButtons />);
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(useViewer.getState().notice).toBe(said));
    expect(useViewer.getState().portable).toBe(portable);
  });

  // 377 one step at a time while the phone answers, and none without a step
  it("takes no second step while the first waits", async () => {
    holding(2, 0);
    const undo = vi.spyOn(backend, "undo").mockReturnValue(new Promise(() => {}));
    render(<UndoButtons />);
    await screen.findByRole("button", { name: "Undo" });
    await act(async () => {
      void undoStep();
      void undoStep();
      void undoStep(true);
    });
    expect(undo).toHaveBeenCalledTimes(1);
  });

  // 386 bug: a second press while the phone answered the first was dropped, not kept waiting
  it("takes the presses made while the first waits, in their order, as far as steps go", async () => {
    let steps = { undo: 2, redo: 0 };
    vi.spyOn(backend, "undoState").mockImplementation(async () => ({ ok: true, value: steps }));
    const undo = vi.spyOn(backend, "undo").mockImplementation(async (_, redo) => {
      steps = redo ? { undo: steps.undo + 1, redo: steps.redo - 1 } : { undo: steps.undo - 1, redo: steps.redo + 1 };
      return { ok: true, value: { ...portable } };
    });
    render(<UndoButtons />);
    await screen.findByRole("button", { name: "Undo" });
    await act(async () => {
      await Promise.all([undoStep(), undoStep(), undoStep(), undoStep(true)]);
    });
    expect(undo.mock.calls.map(([, redo]) => redo)).toEqual([false, false, true]);
  });

  // 386 a press waiting for one map is not spent on the map opened meanwhile
  it("drops a waiting press once another map is open, and goes on after a failure", async () => {
    holding(2, 0);
    let fail = (_: Error) => {};
    const undo = vi.spyOn(backend, "undo").mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    render(<UndoButtons />);
    await screen.findByRole("button", { name: "Undo" });
    await act(async () => {
      const first = undoStep().catch(() => {});
      const second = undoStep();
      await Promise.resolve();
      useViewer.setState({ mapID: "b" });
      fail(new Error("gone"));
      await Promise.all([first, second]);
    });
    expect(undo).toHaveBeenCalledTimes(1);
    expect(useUndo.getState().busy).toBe(false);
  });

  // 377 which presses are which
  it.each([
    [{ key: "z", ctrlKey: true }, "undo"],
    [{ key: "z", metaKey: true }, "undo"],
    [{ key: "z", metaKey: true, shiftKey: true }, "redo"],
    [{ key: "y", ctrlKey: true }, "redo"],
    [{ key: "y", metaKey: true }, null],
    [{ key: "z" }, null],
    [{ key: "z", ctrlKey: true, altKey: true }, null],
    [{ key: "a", ctrlKey: true }, null],
  ] as const)("reads %o as %s", (init, asked) => {
    expect(undoKey(new KeyboardEvent("keydown", init))).toBe(asked);
  });

  // 377 a switch or a slider holding the focus is no text field
  it("counts only what is typed into", () => {
    const input = (type: string) => Object.assign(document.createElement("input"), { type });
    for (const type of ["text", "search", "url", "number", "password"]) expect(typesInto(input(type))).toBe(true);
    for (const type of ["checkbox", "radio", "range", "button"]) expect(typesInto(input(type))).toBe(false);
    expect(typesInto(document.createElement("textarea"))).toBe(true);
    expect(typesInto(document.createElement("button"))).toBe(false);
    expect(typesInto(null)).toBe(false);
  });
});
