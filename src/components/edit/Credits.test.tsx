import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MapCredits } from "@/lib/types";
import { loadCredits, resetCredits, useCredits } from "@/store/credits";
import { resetViewer, useViewer } from "@/store/viewer";
import { Credits, creditsSummary } from "./Credits";

const osm = {
  heading: "© OpenStreetMap contributors",
  work: "OpenStreetMap",
  license: "ODbL 1.0",
  licenseURL: "https://opendatacommons.org/licenses/odbl/1-0/",
  sourceURL: "https://www.openstreetmap.org",
  changes: "Trails drawn from the extract",
};
const listing: MapCredits = {
  contributors: [osm, { heading: "ÚGKK SR" }],
  layers: [
    { layer: "L1", name: "Trails", credits: [osm] },
    { layer: "L2", name: "Huts", credits: [{ heading: "ÚGKK SR" }] },
  ],
};

const answers = (said: MapCredits | number) => {
  const fetcher = vi.fn(async () =>
    typeof said === "number" ? new Response("no", { status: said }) : new Response(JSON.stringify(said)),
  );
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
};

describe("Credits", () => {
  beforeEach(() => {
    resetViewer();
    resetCredits();
    useViewer.setState({ mapID: "M", editToken: "t" });
  });
  afterEach(() => vi.unstubAllGlobals());

  // 325 the row names the holders once; opening it shows each one's work, licence link and change
  it("summarises the holders and opens to each one's licence and changes", async () => {
    const fetcher = answers(listing);
    render(<Credits />);
    const row = await screen.findByRole("button", { name: /Credits & copyrights/ });
    expect(String((fetcher.mock.calls[0] as unknown as [string])[0])).toBe("/riki/v1/maps/M/credits");
    expect(row.textContent).toContain("OpenStreetMap contributors, ÚGKK SR");
    expect(screen.queryByText("Trails drawn from the extract")).toBeNull();
    fireEvent.click(row);
    expect(row.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByText("Trails drawn from the extract").length).toBeGreaterThan(0);
    const licence = screen.getAllByRole("link", { name: "ODbL 1.0" })[0] as HTMLAnchorElement;
    expect(licence.href).toBe("https://opendatacommons.org/licenses/odbl/1-0/");
    expect(licence.rel).toContain("noopener");
    expect(screen.getAllByRole("link", { name: "www.openstreetmap.org" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Trails")).toBeTruthy();
  });

  // 325 a licence without an address is text, not a dead link
  it("shows a licence without an address as plain text", async () => {
    answers({ contributors: [{ heading: "© A", license: "Own terms" }], layers: [] });
    render(<Credits />);
    fireEvent.click(await screen.findByRole("button", { name: /Credits & copyrights/ }));
    expect(screen.getByText("Own terms")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  // 325 nothing to credit says so, as the phone's empty sheet does
  it("says nothing is to be credited for a map with no credits", async () => {
    answers({ contributors: [], layers: [] });
    render(<Credits />);
    const row = await screen.findByRole("button", { name: /Credits & copyrights/ });
    expect(row.textContent).toContain("Nothing to credit");
    fireEvent.click(row);
    expect(screen.getByText("What this draws was made on this device or names no source.")).toBeTruthy();
  });

  // 325 a phone that refuses (locked, an older one) leaves no card
  it("draws nothing while the phone does not answer", async () => {
    const fetcher = answers(404);
    const { container } = render(<Credits />);
    await waitFor(() => expect(fetcher).toHaveBeenCalled());
    expect(container.textContent).toBe("");
    expect(useCredits.getState().credits).toBeNull();
  });

  // 325 the answer of a map no longer shown is dropped
  it("drops an answer for a map that is no longer shown", async () => {
    let release: (answer: Response) => void = () => undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (release = resolve))),
    );
    const loading = loadCredits("M");
    await waitFor(() => expect(useCredits.getState().mapID).toBe("M"));
    useCredits.setState({ mapID: "N", credits: null });
    release(new Response(JSON.stringify(listing)));
    await loading;
    expect(useCredits.getState().credits).toBeNull();
  });

  // 325 the editing browser only: without the password nothing is asked
  it("asks nothing without the edit password", async () => {
    useViewer.setState({ editToken: null });
    const fetcher = answers(listing);
    await loadCredits("M");
    expect(fetcher).not.toHaveBeenCalled();
  });

  // 325 the summary lists each holder once and strips the sign
  it("lists each holder once", () => {
    expect(creditsSummary([osm, { ...osm, work: "other" }, { heading: "ÚGKK SR" }], "None")).toBe(
      "OpenStreetMap contributors, ÚGKK SR",
    );
    expect(creditsSummary([], "None")).toBe("None");
  });
});
