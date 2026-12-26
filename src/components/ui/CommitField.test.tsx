import { fireEvent, render, screen } from "@testing-library/react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { CommitField } from "./CommitField";

describe("CommitField", () => {
  // 72 the phone's answer to one edit wiped the text typed for the next, so nothing was sent
  it("keeps what is typed while the value changes under it, and takes the value once left", () => {
    const send = vi.fn();
    const { rerender } = render(<CommitField value="a" aria-label="URL" onCommit={send} />);
    const field = screen.getByLabelText("URL") as HTMLInputElement;
    field.focus();
    fireEvent.change(field, { target: { value: "typed" } });
    rerender(<CommitField value="b" aria-label="URL" onCommit={send} />);
    expect(field.value).toBe("typed");
    expect(send).toHaveBeenCalledWith("typed");
    field.blur();
    rerender(<CommitField value="c" aria-label="URL" onCommit={send} />);
    expect(field.value).toBe("c");
  });

  it("takes a new value at once while it is not being typed in", () => {
    const { rerender } = render(<CommitField value="a" aria-label="URL" onCommit={() => {}} />);
    rerender(<CommitField value="b" aria-label="URL" onCommit={() => {}} />);
    expect((screen.getByLabelText("URL") as HTMLInputElement).value).toBe("b");
  });

  // 388 it listened only after the first paint, so on a busy machine an edit made at once was lost
  it("hears a change made the moment it appears", async () => {
    const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const wasActing = scope.IS_REACT_ACT_ENVIRONMENT;
    // act would run the late effects before the test could be too early for them
    scope.IS_REACT_ACT_ENVIRONMENT = false;
    const send = vi.fn();
    const box = document.createElement("div");
    const root = createRoot(box);
    try {
      const appeared = new Promise<void>((done) => {
        const watch = new MutationObserver(() => {
          watch.disconnect();
          const field = box.querySelector("input")!;
          field.value = "typed";
          field.dispatchEvent(new Event("change", { bubbles: true }));
          done();
        });
        watch.observe(box, { childList: true });
      });
      root.render(<CommitField value="a" onCommit={send} />);
      await appeared;
      expect(send).toHaveBeenCalledWith("typed");
    } finally {
      root.unmount();
      scope.IS_REACT_ACT_ENVIRONMENT = wasActing;
    }
  });
});
