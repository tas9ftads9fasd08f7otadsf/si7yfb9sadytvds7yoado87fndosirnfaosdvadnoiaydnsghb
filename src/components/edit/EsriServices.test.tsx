import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import type { EsriListing } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { EsriServices } from "./EsriServices";

const listing: EsriListing = {
  services: [
    {
      id: "G",
      name: "Geology",
      subtitle: "gis.example.org · 2 layers · Features",
      detail: "1 of 2 in this map · Features",
      url: "https://gis.example.org/Geology/MapServer",
      take: "Features",
      readAgain: "Read what it publishes",
      footnote: "A layer ticked here is added and its features are downloaded in the queue.",
      style: "S",
      layers: [
        { id: 0, name: "Rocks", symbol: "mappin", subtitle: "Areas · 40", layer: "L" },
        {
          id: 1,
          name: "Shading",
          symbol: "mappin",
          subtitle: "The service does not let this one be asked",
          refusal: "The service does not let this one be asked",
        },
      ],
    },
  ],
};

const sent = () => {
  const asked = vi.fn((input: RequestInfo | URL) => new Promise<Response>(() => void input));
  vi.stubGlobal("fetch", asked);
  return () => asked.mock.calls.map((call) => String(call[0]));
};

describe("EsriServices", () => {
  beforeEach(() => {
    resetViewer();
    useViewer.setState({ mapID: "a", editToken: "t", esri: listing });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // 67 each service as Edit map rows it; its page opens under it
  it("lists the services and opens one's page", () => {
    sent();
    render(<EsriServices />);
    expect(screen.getByText("1 of 2 in this map · Features")).toBeTruthy();
    expect(screen.queryByText("Taken as")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Geology/ }));
    expect(screen.getByText("https://gis.example.org/Geology/MapServer")).toBeTruthy();
    expect((screen.getByRole("switch", { name: "Draw Rocks on this map" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("switch", { name: "Draw Shading on this map" }) as HTMLInputElement).disabled).toBe(true);
  });

  // 376 the facts are asked for once, on opening, and only where the phone reads them
  it("shows what the service says about itself", async () => {
    const read = vi.spyOn(backend, "esriServiceInfo").mockResolvedValue({
      ok: true,
      value: { name: "Geology", headline: "2 layers", facts: [{ title: "Credit", text: "Geological Survey" }] },
    });
    vi.spyOn(backend, "esriServices").mockResolvedValue({ ok: true, value: { ...listing, readsInfo: true } });
    useViewer.setState({ esri: { ...listing, readsInfo: true }, esriOpen: "G" });
    render(<EsriServices />);
    expect(read).not.toHaveBeenCalled();
    const details = screen.getByRole("button", { name: /Service details/ });
    fireEvent.click(details);
    expect(await screen.findByText("Geological Survey")).toBeTruthy();
    expect(read).toHaveBeenCalledWith("a", "G");
    fireEvent.click(details);
    expect(screen.queryByText("Geological Survey")).toBeNull();
    fireEvent.click(details);
    expect(screen.getByText("Geological Survey")).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(1);
  });

  // 376 a silent service is told in the phone's words and may be asked again; an empty one says so
  it("tells a silent service and an empty one", async () => {
    const read = vi
      .spyOn(backend, "esriServiceInfo")
      .mockResolvedValueOnce({ ok: false, status: 502, said: "The service did not answer" })
      .mockResolvedValue({ ok: true, value: { name: "Geology", headline: "2 layers", facts: [] } });
    vi.spyOn(backend, "esriServices").mockResolvedValue({ ok: true, value: { ...listing, readsInfo: true } });
    useViewer.setState({ esri: { ...listing, readsInfo: true }, esriOpen: "G" });
    render(<EsriServices />);
    const details = screen.getByRole<HTMLButtonElement>("button", { name: /Service details/ });
    fireEvent.click(details);
    await waitFor(() => expect(useViewer.getState().notice).toBe("The service did not answer"));
    await waitFor(() => expect(details.disabled).toBe(false));
    expect(details.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(details);
    expect(await screen.findByText("This service says nothing about itself.")).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(2);
  });

  // 377 a second read in one minute has the same label, and the facts stayed the old ones
  it("lets the old facts go once the service is read again", async () => {
    const said = (text: string) => ({
      ok: true as const,
      value: { name: "Geology", headline: "2 layers", facts: [{ title: "Credit", text }] },
    });
    vi.spyOn(backend, "esriServiceInfo")
      .mockResolvedValueOnce(said("Old survey"))
      .mockResolvedValue(said("New survey"));
    vi.spyOn(backend, "esriServices").mockResolvedValue({ ok: true, value: { ...listing, readsInfo: true } });
    vi.spyOn(backend, "changeEsriService").mockResolvedValue({ ok: false, status: 502, said: "Not now" });
    useViewer.setState({ esri: { ...listing, readsInfo: true }, esriOpen: "G" });
    render(<EsriServices />);
    fireEvent.click(screen.getByRole("button", { name: /Service details/ }));
    expect(await screen.findByText("Old survey")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Read what it publishes" }));
    await waitFor(() => expect(screen.queryByText("Old survey")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: /Service details/ }));
    expect(await screen.findByText("New survey")).toBeTruthy();
  });

  // 376 an older phone and the iCloud site name no such reading
  it("offers no facts where none are read", () => {
    sent();
    useViewer.setState({ esriOpen: "G" });
    render(<EsriServices />);
    expect(screen.queryByRole("button", { name: /Service details/ })).toBeNull();
  });

  // 67 taking a layer off asks first in the phone's words; a no sends nothing
  it("asks before taking a layer off", () => {
    const urls = sent();
    const confirming = vi.fn(() => false);
    vi.stubGlobal("confirm", confirming);
    useViewer.setState({ esriOpen: "G" });
    render(<EsriServices />);
    fireEvent.click(screen.getByRole("switch", { name: "Draw Rocks on this map" }));
    expect(confirming).toHaveBeenCalledWith(expect.stringContaining("Take Rocks off the map?"));
    expect(urls().some((url) => url.includes("/esri-service?"))).toBe(false);
  });

  // 67 Read again and Forget each name the service
  it("reads the service again and forgets it", () => {
    const urls = sent();
    useViewer.setState({ esriOpen: "G" });
    render(<EsriServices />);
    fireEvent.click(screen.getByRole("button", { name: "Read what it publishes" }));
    fireEvent.click(screen.getByRole("button", { name: "Forget this service" }));
    const changes = urls().filter((url) => url.includes("/esri-service?"));
    expect(changes[0]).toContain("service=G&read=1");
    expect(changes[1]).toContain("service=G&forget=1");
  });

  // 67 a map with no service drawn on shows no card
  it("shows nothing without a service", () => {
    sent();
    useViewer.setState({ esri: { services: [] } });
    const { container } = render(<EsriServices />);
    expect(container.textContent).toBe("");
  });
});
