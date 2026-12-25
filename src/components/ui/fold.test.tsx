import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { foldsOnEscape } from "./fold";
import { Modal } from "./Modal";

function Fold({ isOpen, fold }: { isOpen: boolean; fold: () => void }) {
  return (
    <div onKeyDown={foldsOnEscape(isOpen, fold)}>
      <button type="button" aria-expanded={isOpen}>
        Style
      </button>
      <input aria-label="Inside" />
    </div>
  );
}

// 340 bug: Escape shut a list only while its own button had focus
describe("foldsOnEscape", () => {
  it("shuts an open fold from inside it and gives its button focus", () => {
    const fold = vi.fn();
    render(<Fold isOpen fold={fold} />);
    screen.getByRole("textbox").focus();
    // fireEvent answers false once the key's default is prevented
    expect(fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" })).toBe(false);
    expect(fold).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole("button"));
  });

  it("leaves other keys and a shut fold alone", () => {
    const fold = vi.fn();
    const { rerender } = render(<Fold isOpen fold={fold} />);
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "a" });
    rerender(<Fold isOpen={false} fold={fold} />);
    expect(fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" })).toBe(true);
    expect(fold).not.toHaveBeenCalled();
  });

  it("shuts the inner of two folds first", () => {
    const [outer, inner] = [vi.fn(), vi.fn()];
    render(
      <div onKeyDown={foldsOnEscape(true, outer)}>
        <Fold isOpen fold={inner} />
      </div>,
    );
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
    expect(inner).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });
});

// 340 bug: Escape in a window also reached the page behind, which shut Edit map
describe("a window's Escape", () => {
  it("closes the window once, wherever focus is, and tells the page behind it is answered", () => {
    const heard = vi.fn((event: KeyboardEvent) => event.defaultPrevented);
    document.addEventListener("keydown", heard);
    const onClose = vi.fn();
    const { unmount } = render(
      <Modal labelledBy="t" onClose={onClose}>
        <h1 id="t">Add layer</h1>
      </Modal>,
    );
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(heard).toHaveReturnedWith(true);
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", heard);
  });
});
