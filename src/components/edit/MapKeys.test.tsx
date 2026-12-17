import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MapKeys as Listing } from "@/lib/types";
import { enterMapKeys, loadMapKeys, resetMapKeys, useMapKeys } from "@/store/mapKeys";
import { resetViewer, useViewer } from "@/store/viewer";
import { MapKeys } from "./MapKeys";

const header = {
  id: "header tiles.example X-Api-Key",
  host: "tiles.example",
  name: "X-Api-Key",
  place: "header" as const,
  label: "Header X-Api-Key for tiles.example",
};
const query = {
  id: "query maps.example key",
  host: "maps.example",
  name: "key",
  place: "query" as const,
  label: "Address key key for maps.example",
};
const listing: Listing = { keys: [header, query], note: "Ask the author", manual: "https://manual.example/a" };

/** The phone: a GET lists, a POST answers with what is still missing. */
function phoneAnswering(after: Listing = { keys: [query] }) {
  const fetcher = vi.fn(
    async (_input: RequestInfo | URL, init?: RequestInit) =>
      new Response(JSON.stringify(init?.method === "POST" ? after : listing)),
  );
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

describe("MapKeys", () => {
  beforeEach(() => {
    resetViewer();
    resetMapKeys();
    useViewer.setState({ mapID: "M", editToken: "t" });
  });
  afterEach(() => vi.unstubAllGlobals());

  // 326 each missing key is a blank field named as the app's sheet names it, with the author's note and manual
  it("lists the missing keys blank, with the author's note and manual", async () => {
    phoneAnswering();
    render(<MapKeys />);
    const field = (await screen.findByLabelText(header.label)) as HTMLInputElement;
    expect(field.value).toBe("");
    expect(field.type).toBe("password");
    expect(screen.getByLabelText(query.label)).toBeTruthy();
    expect(screen.getByText("Ask the author")).toBeTruthy();
    expect((screen.getByRole("link", { name: "Open the map's manual" }) as HTMLAnchorElement).href).toBe(
      "https://manual.example/a",
    );
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
  });

  // 326 Save sends only the keys typed, as one JSON body and not in the address, and the field goes once taken
  it("sends the typed keys in the body and drops the one the phone took", async () => {
    const fetcher = phoneAnswering();
    render(<MapKeys />);
    fireEvent.change(await screen.findByLabelText(header.label), { target: { value: "s3cret" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByLabelText(header.label)).toBeNull());
    const post = fetcher.mock.calls.find((call) => (call[1] as RequestInit | undefined)?.method === "POST")!;
    expect(String(post[0])).toBe("/riki/v1/maps/M/keys");
    expect(String(post[0])).not.toContain("s3cret");
    expect(JSON.parse(String((post[1] as RequestInit).body))).toEqual({ keys: { [header.id]: "s3cret" } });
    expect(screen.getByLabelText(query.label)).toBeTruthy();
  });

  // 326 nothing typed sends nothing, and a blank is no entry
  it("sends nothing for blank fields", async () => {
    const fetcher = phoneAnswering();
    await loadMapKeys("M");
    expect(await enterMapKeys({ [header.id]: "   " })).toBe(false);
    expect(await enterMapKeys({})).toBe(false);
    expect(fetcher.mock.calls.every((call) => (call[1] as RequestInit | undefined)?.method !== "POST")).toBe(true);
  });

  // 326 a map missing nothing and with no note shows no card; one with only a manual shows the author's card
  it("draws no card for a map that misses nothing, and only the author's card for a manual alone", async () => {
    const empty = vi.fn(async () => new Response(JSON.stringify({ keys: [] })));
    vi.stubGlobal("fetch", empty);
    const { container } = render(<MapKeys />);
    await waitFor(() => expect(empty).toHaveBeenCalled());
    await Promise.resolve();
    expect(container.textContent).toBe("");
    useMapKeys.setState({ mapID: "M", keys: { keys: [], manual: "https://manual.example/a" } });
    expect(await screen.findByRole("link", { name: "Open the map's manual" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  // 326 a refused entry keeps what was typed and the card, with the phone's words in the notice
  it("keeps the typed key when the phone refuses it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) =>
        init?.method === "POST"
          ? new Response("A key is one line", { status: 409 })
          : new Response(JSON.stringify(listing)),
      ),
    );
    render(<MapKeys />);
    const field = (await screen.findByLabelText(header.label)) as HTMLInputElement;
    fireEvent.change(field, { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(useViewer.getState().notice).toBe("A key is one line"));
    expect((screen.getByLabelText(header.label) as HTMLInputElement).value).toBe("x");
  });

  // 326 the editing browser only
  it("asks nothing without the edit password", async () => {
    useViewer.setState({ editToken: null });
    const fetcher = phoneAnswering();
    await loadMapKeys("M");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
