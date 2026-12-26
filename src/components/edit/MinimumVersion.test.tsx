import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Device } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { MinimumVersion } from "./MinimumVersion";

const phone = (isDebugging?: boolean): Device => ({
  name: "iPad",
  isDebugging,
  maps: [{ id: "a", name: "Tatras", layers: [], minimumVersion: { app: "0.18.0", nakedEarth: "0.2.0" } }],
});
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const typeIn = (name: string, text: string) => {
  fireEvent.input(field(name), { target: { value: text } });
  fireEvent.change(field(name), { target: { value: text } });
  fireEvent.blur(field(name));
};

describe("Edit map's Minimum version", () => {
  beforeEach(() => {
    resetViewer();
    useViewer.setState({ mapID: "a", editToken: "t", device: phone(true) });
  });
  afterEach(() => vi.unstubAllGlobals());

  // 393 TestFlight AHJ3: older phones do not say, and count as not debugging
  it("is there only while the phone is in debug mode", () => {
    for (const said of [false, undefined]) {
      useViewer.setState({ device: phone(said) });
      const { container, unmount } = render(<MinimumVersion />);
      expect(container.innerHTML).toBe("");
      unmount();
    }
    useViewer.setState({ device: phone(true) });
    render(<MinimumVersion />);
    expect(field("Riki Maps").value).toBe("0.18.0");
    expect(field("NakedEarth Maps").value).toBe("0.2.0");
    expect(field("Browser viewer").value).toBe("");
  });

  // 393 TestFlight AKZr: all three go together, so none is lost
  it("sends the changed version with the two it leaves", async () => {
    const fetcher = vi.fn(
      async (input: RequestInfo | URL) =>
        new Response(JSON.stringify(String(input).includes("/edit?") ? { id: "a", name: "Tatras" } : phone(true))),
    );
    vi.stubGlobal("fetch", fetcher);
    render(<MinimumVersion />);
    typeIn("NakedEarth Maps", " 0.3 ");
    const edit = () => fetcher.mock.calls.map((call) => String(call[0])).find((url) => url.includes("/edit?"));
    await waitFor(() => expect(edit()).toBeTruthy());
    const query = new URL(edit() ?? "", "http://phone").searchParams;
    expect(query.get("minimumApp")).toBe("0.18.0");
    expect(query.get("minimumBrowser")).toBe("");
    expect(query.get("minimumNakedEarth")).toBe("0.3");
  });

  // 393 a typo in the new field is told, not sent
  it("refuses a version that is not numbers and dots", () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    render(<MinimumVersion />);
    typeIn("NakedEarth Maps", "0.3.x");
    expect(fetcher).not.toHaveBeenCalled();
    expect(useViewer.getState().notice).toBeTruthy();
  });
});
