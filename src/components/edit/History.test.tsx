import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import type { ChangeRow } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { History } from "./History";

const row = (id: string, line: string, canRestore = true) => ({ id, lines: [line], canRestore }) as ChangeRow;

describe("History", () => {
  beforeEach(() => {
    resetViewer();
    useViewer.setState({ mapID: "a", editToken: "t" });
  });
  afterEach(() => vi.restoreAllMocks());

  // 385 a screen reader heard the same "Undo" for each change, and Edit map's own beside them
  it("says at each Undo which change it undoes", async () => {
    const rows = [row("3", "Added the layer Huts"), row("2", "High Tatras"), row("1", "Made the map", false)];
    vi.spyOn(backend, "history").mockResolvedValue({ ok: true, value: { isShown: true, rows } });
    render(<History />);
    expect(await screen.findByRole("button", { name: "Undo: Added the layer Huts" })).toBeTruthy();
    expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual([
      "Undo: Added the layer Huts",
      "Undo: High Tatras",
    ]);
  });
});
