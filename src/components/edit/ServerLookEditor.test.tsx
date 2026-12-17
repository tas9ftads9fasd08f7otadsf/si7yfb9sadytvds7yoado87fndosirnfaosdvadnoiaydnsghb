import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailsLayout, OptionSection, ServerLook } from "@/lib/types";
import { resetViewer, setDrawn, useViewer } from "@/store/viewer";
import { ServerLookEditor } from "./ServerLookEditor";

const colour: OptionSection = {
  kind: "colour",
  title: "Colour",
  footnote: "",
  key: "tint",
  layerScoped: true,
  value: null,
  automatic: "#0A84FF",
  palette: ["#E5533D"],
  part: "styling",
};
const address: OptionSection = {
  kind: "text",
  title: "Address",
  footnote: "",
  key: "address",
  layerScoped: true,
  value: "https://api.test/items",
  part: "data",
};
// 302 the layout the phone lists for the look, as it lists it for a map's layer
const layout = {
  sections: [
    { name: "Section 1", blocks: [{ handle: "t1", kind: "text", name: "Text", value: "{note}", counts: true }] },
  ],
  used: 1,
  limit: 10,
  parts: [],
  keys: ["note"],
  offers: [{ id: "text", title: "Text" }],
  words: { addContent: "Add content", addSection: "Add section", removeSection: "Remove section", used: "1 of 10" },
} as unknown as DetailsLayout;
const details = {
  kind: "details",
  title: "Details",
  footnote: "",
  layerScoped: true,
  part: "styling",
  layout,
} as OptionSection;
const test = {
  kind: "probe",
  title: "",
  footnote: "",
  key: "test",
  label: "Read",
  layerScoped: true,
  part: "data",
} as OptionSection;

const look = (more: Partial<ServerLook> = {}): ServerLook => ({
  layer: "L1",
  name: "items",
  kind: "API",
  symbol: "cup.and.saucer",
  sections: [colour, address, details, test],
  ...more,
});

const answering = (...answers: (ServerLook | number)[]) => {
  const queue = [...answers];
  const fetcher = vi.fn<(url: string) => Promise<Response>>(async () => {
    const next = queue.length > 1 ? queue.shift()! : queue[0]!;
    return typeof next === "number"
      ? new Response("It was refused", { status: next })
      : new Response(JSON.stringify(next));
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
};

const open = async (service?: string) => {
  useViewer.setState({ editToken: "t" });
  render(<ServerLookEditor server="s" keyed={service ? { layer: "items", service } : { layer: "items" }} />);
  await waitFor(() => expect(document.querySelector("#serverLookEditor")).toBeTruthy());
};

// 294 the app's Edit layer for an API server's layer: its card, its tabs and the options of the look
describe("an API server's layer look", () => {
  beforeEach(resetViewer);
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  // 327 the look's tabs follow the app's Edit layer: Styling, Details, Data
  it("reads the look off the phone and lists its tabs", async () => {
    const fetcher = answering(look());
    await open();
    expect(fetcher.mock.calls[0]![0]).toBe("/riki/v1/server-look?server=s&layer=items");
    expect(screen.getByText("items")).toBeTruthy();
    // a look has no General: its name, order and removal are a map's layer's
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Styling", "Details", "Data"]);
    expect(screen.getByRole("group", { name: "Colour" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    expect(screen.getByLabelText("Address")).toBeTruthy();
  });

  // 302 Details is laid out on the page, not behind a map's Details screen; 327 on its tab
  it("lays the Details layout out inline, where a map's layer opens a screen", async () => {
    answering(look());
    await open();
    expect(document.querySelector("[data-look-details]")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    expect(document.querySelector("[data-look-details='L1']")).toBeTruthy();
    expect(document.querySelector(".open-details")).toBeNull();
    expect(screen.getByRole("button", { name: "Remove Text" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    expect(document.querySelector("[data-look-details]")).toBeNull();
  });

  // 302 327 a layout change is the server's, sent with the look's layer, answered whole
  it("sends a layout change as the look's and takes the layout the phone answers", async () => {
    const changed = { ...layout, sections: [...layout.sections, { name: "Section 2", blocks: [] }] };
    const fetcher = answering(look(), look({ sections: [colour, address, { ...details, layout: changed }, test] }));
    await open();
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    fireEvent.click(screen.getByRole("button", { name: "Add section" }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    const sent = new URL(String(fetcher.mock.calls[1]![0]), "http://phone");
    expect(sent.pathname).toBe("/riki/v1/servers/s/look");
    expect(Object.fromEntries(sent.searchParams)).toEqual({ layer: "L1", details: "addSection", serverLayer: "items" });
    await waitFor(() =>
      expect(
        useViewer.getState().serverLook?.look.sections.find((one) => one.kind === "details")?.layout?.sections,
      ).toHaveLength(2),
    );
  });

  // 302 Test asks the look's own address on the phone, no map being open
  it("asks Test of the look's address and says what came back", async () => {
    const fetcher = answering(look());
    await open();
    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    fetcher.mockImplementation(async () => new Response(JSON.stringify({ reachable: true, said: "Answered" })));
    fireEvent.click(screen.getByRole("button", { name: "Read" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Answered"));
    expect(fetcher.mock.calls[1]![0]).toBe("/riki/v1/server-look-test?server=s&layer=items");
    expect(document.querySelector(".probe")?.getAttribute("data-reachable")).toBe("true");
  });

  it("says what Test could not reach, and the service of a directory's layer", async () => {
    const fetcher = answering(look());
    await open("https://x.test/MapServer");
    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    fetcher.mockImplementation(
      async () => new Response(JSON.stringify({ reachable: false, said: "Server replied 401" })),
    );
    fireEvent.click(screen.getByRole("button", { name: "Read" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Server replied 401"));
    expect(fetcher.mock.calls[1]![0]).toBe(
      "/riki/v1/server-look-test?server=s&layer=items&service=https%3A%2F%2Fx.test%2FMapServer",
    );
  });

  it("says a refused Test as the phone says it", async () => {
    const fetcher = answering(look());
    await open();
    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    fetcher.mockImplementation(async () => new Response("The server is gone", { status: 404 }));
    fireEvent.click(screen.getByRole("button", { name: "Read" }));
    await waitFor(() => expect(document.querySelector(".probe")?.getAttribute("data-reachable")).toBe("false"));
  });

  it("shows a look with options on one tab without tabs", async () => {
    answering(look({ sections: [address] }));
    await open();
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
    expect(screen.getByLabelText("Address")).toBeTruthy();
  });

  it("names the service of a directory's layer", async () => {
    const fetcher = answering(look());
    await open("https://x.test/MapServer");
    expect(fetcher.mock.calls[0]![0]).toBe(
      "/riki/v1/server-look?server=s&layer=items&service=https%3A%2F%2Fx.test%2FMapServer",
    );
  });

  // 294 each change goes to the server's look with the look's own layer id, and its answer is the look now
  it("sends a change as the server's, and takes the look the phone answers", async () => {
    const fetcher = answering(look(), look({ sections: [{ ...colour, value: "#E5533D" }, address] }));
    await open();
    const before = useViewer.getState().serverLookEpoch;
    fireEvent.click(screen.getByRole("button", { name: "#E5533D" }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    const sent = new URL(String(fetcher.mock.calls[1]![0]), "http://phone");
    expect(sent.pathname).toBe("/riki/v1/servers/s/look");
    expect(Object.fromEntries(sent.searchParams)).toEqual({ layer: "L1", tint: "#E5533D", serverLayer: "items" });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "#E5533D" }).getAttribute("aria-pressed")).toBe("true"),
    );
    expect(useViewer.getState().serverLookEpoch).toBe(before + 1);
  });

  // 294 a refusal is said, nothing is replaced, the page does not read the rows again
  it("says a refusal and keeps the look as it was", async () => {
    const fetcher = answering(look(), 409);
    await open();
    fireEvent.click(screen.getByRole("button", { name: "#E5533D" }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(useViewer.getState().notice).toBe("It was refused"));
    expect(useViewer.getState().serverLook?.look.sections[0]?.value).toBeNull();
    expect(useViewer.getState().serverLookEpoch).toBe(0);
  });

  // 294 a phone that has no look to give shows no editor
  it("shows nothing where the phone has no such look", async () => {
    answering(404);
    useViewer.setState({ editToken: "t" });
    render(<ServerLookEditor server="s" keyed={{ layer: "items" }} />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(document.querySelector("#serverLookEditor")).toBeNull();
    expect(useViewer.getState().serverLook).toBeNull();
  });

  // 294 leaving the page lets setDrawn go back to the map's layers
  it("lets go of the look when its page closes", async () => {
    answering(look());
    await open();
    expect(useViewer.getState().serverLook?.server).toBe("s");
    cleanup();
    expect(useViewer.getState().serverLook).toBeNull();
  });

  it("changes nothing while no look is open", async () => {
    const fetcher = answering(look());
    useViewer.setState({ editToken: "t" });
    await setDrawn({ tint: "#E5533D" });
    expect(fetcher).not.toHaveBeenCalledWith(expect.stringContaining("/servers/"));
  });

  // 294 a look without parts (an older phone's single column) still lists every option
  it("lists every option in one column where the phone sends no parts", async () => {
    answering(
      look({
        sections: [
          { ...colour, part: undefined },
          { ...address, part: undefined },
        ],
      }),
    );
    await open();
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
    expect(screen.getByRole("group", { name: "Colour" })).toBeTruthy();
    expect(screen.getByLabelText("Address")).toBeTruthy();
  });
});
