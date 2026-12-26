import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OptionSection } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { OptionsPanel } from "./OptionsPanel";

const item = (id: string, title: string, isOn: boolean) => ({ id, title, light: "", dark: "", isOn });

const folders: OptionSection = {
  kind: "ticks",
  title: "Folders",
  footnote: "Each place, line and area keeps the look it was saved with.",
  key: "savedFolder",
  layerScoped: true,
  part: "data",
  items: [item("everything", "Everything", false), item("F1", "Huts", true), item("F2", "Lakes", false)],
};

// 387: the phone lists the folders and says which are drawn; the page sends one tick for the layer.
describe("A Saved layer's folders", () => {
  beforeEach(() => {
    resetViewer();
    useViewer.setState({ mapID: "a", editToken: "t" });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["Everything", "everything", "1"],
    ["Huts", "F1", "0"],
    ["Lakes", "F2", "1"],
  ])("sends %s as it becomes", (name, id, ticked) => {
    const ask = vi.fn((input: RequestInfo | URL) => (void input, new Promise<Response>(() => {})));
    vi.stubGlobal("fetch", ask);
    render(<OptionsPanel id="L" sections={[folders]} part="data" />);
    fireEvent.click(screen.getByRole("button", { name }));
    const sent = Object.fromEntries(new URLSearchParams(String(ask.mock.calls[0]?.[0]).split("?")[1]));
    expect(sent).toMatchObject({ layer: "L", savedFolder: id, ticked });
  });

  it("stands on the Data tab alone, with the app's line beneath", () => {
    const { container, unmount } = render(<OptionsPanel id="L" sections={[folders]} part="data" />);
    expect(screen.getByText(folders.footnote ?? "")).toBeTruthy();
    expect(container.querySelectorAll("[data-tick]")).toHaveLength(3);
    unmount();
    render(<OptionsPanel id="L" sections={[folders]} part="styling" />);
    expect(screen.queryByRole("group", { name: "Folders" })).toBeNull();
  });
});
