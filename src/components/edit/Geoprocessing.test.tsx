import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import type { GPListing } from "@/lib/types";
import { ENGLISH } from "@/lib/words";
import { applySession, pickMap, resetViewer, useViewer } from "@/store/viewer";
import { mapControl } from "@/map/control";
import { AddLayer } from "./AddLayer";

vi.mock("@/map/control", () => ({ mapControl: vi.fn(() => null) }));

const portable = { id: "M", name: "Tatras" };
const address = "https://gp.test/arcgis/rest/services/T/GPServer";
const input = (name: string, more: object = {}) => ({
  name,
  title: name,
  kind: "text" as const,
  required: false,
  value: "",
  placeholder: "Optional",
  choices: [] as string[],
  ...more,
});
const reach = {
  name: "Reach",
  title: "Reach",
  line: "3 settings",
  summary: "",
  pointNote: "It works from one point.",
  inputs: [
    input("far", { required: true, placeholder: "Required" }),
    input("how", { value: "walk", choices: ["walk", "ski"] }),
    input("trim", { kind: "toggle", value: "true" }),
  ],
};
const report = { name: "Report", title: "Report", line: "no", summary: "", refusal: "Not a map.", inputs: [] };
const listing: GPListing = {
  name: "Tools",
  headline: "GPServer · 2 tasks",
  footnote: "Pick one task.",
  title: "Tasks",
  running: "Running…",
  picked: "Reach",
  tasks: [reach, report],
};

const ok = <T,>(value: T) => ({ ok: true as const, value });
const refused = (status: number, said: string) => ({ ok: false as const, status, said });
const button = () => document.getElementById("runGP") as HTMLButtonElement;
const failed = () => document.getElementById("gpFailed")?.textContent;
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const stubs = (read: GPListing = listing) => {
  vi.spyOn(backend, "readAddress").mockResolvedValue(ok({ kind: "direct" }) as never);
  vi.spyOn(backend, "maps").mockResolvedValue({ device: "", maps: [] } as never);
  return {
    read: vi.spyOn(backend, "readGP").mockResolvedValue(ok(read)),
    run: vi.spyOn(backend, "runGP").mockResolvedValue(ok({ job: "j1" })),
    job: vi.spyOn(backend, "gpJob").mockResolvedValue(ok({ state: "running" })),
    tiles: vi.spyOn(backend, "addTiles").mockResolvedValue(refused(409, "Missing {z}")),
    map: vi.spyOn(backend, "map").mockResolvedValue(portable as never),
  };
};

const type = async (value: string) => {
  fireEvent.change(document.querySelector("#tileAddress")!, { target: { value } });
  fireEvent.click(document.getElementById("addTiles")!);
  await pass(0);
};

const open = async (read?: GPListing) => {
  const spies = stubs(read);
  const view = render(<AddLayer source="tile" />);
  await type(address);
  return { ...spies, view };
};

const run = async () => {
  fireEvent.click(button());
  await pass(0);
};

beforeEach(() => {
  vi.useFakeTimers();
  resetViewer();
  vi.restoreAllMocks();
  vi.mocked(mapControl).mockReturnValue(null);
  useViewer.setState({ mapID: "M", editToken: "t", portable, geoprocessing: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("a GPServer's address", () => {
  // 412 an older phone says nothing, so its answer to the address stands
  it("is added as any address where the phone runs no geoprocessing", async () => {
    applySession({ standing: "waiting", geoprocessing: true });
    applySession({ standing: "waiting" });
    expect(useViewer.getState().geoprocessing).toBe(false);
    const spies = stubs();
    render(<AddLayer source="tile" />);
    await type(address);
    expect(spies.read).not.toHaveBeenCalled();
    expect(spies.tiles).toHaveBeenCalled();
    expect(document.getElementById("gpTasks")).toBeNull();
  });

  // 412 only a GPServer's address is read for tasks
  it("is the only address read for tasks", async () => {
    const spies = stubs();
    render(<AddLayer source="tile" />);
    await type("https://t.test/{z}/{x}/{y}.png?from=/GPServer");
    expect(spies.read).not.toHaveBeenCalled();
    await type(`${address}/?f=json`);
    expect(spies.read).toHaveBeenCalledWith(`${address}/?f=json`);
  });

  // 412 the one task that can run is ticked; a refused one says why and cannot be
  it("ticks the only task that can run and shows the other's refusal", async () => {
    await open();
    expect(document.querySelector("[data-gp-task=Reach]")!.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector("#gpTasks .dimmed")!.textContent).toContain("Not a map.");
    expect(document.querySelector("[data-gp-task=Report]")).toBeNull();
    expect(screen.getByText("It works from one point.")).toBeTruthy();
    expect(screen.getByText("far · Required")).toBeTruthy();
  });

  // 412
  it("offers no run where no task can be run", async () => {
    await open({ ...listing, picked: undefined, footnote: "None of these produce a map.", tasks: [report] });
    expect(button()).toBeNull();
    expect(screen.getByText("None of these produce a map.")).toBeTruthy();
  });

  // 412 choices, a toggle and a field; the centre is the one at the press
  it("sends what was typed and picked with the map's centre at the press", async () => {
    const spies = await open();
    vi.mocked(mapControl).mockReturnValue({ camera: () => ({ lng: 17.1, lat: 48.1 }) } as never);
    fireEvent.change(document.getElementById("gpInput_far")!, { target: { value: "500" } });
    fireEvent.change(document.getElementById("gpInput_how")!, { target: { value: "ski" } });
    fireEvent.click(screen.getByRole("switch", { name: "trim" }));
    await run();
    expect(spies.run).toHaveBeenCalledWith(
      "M",
      address,
      "Reach",
      { far: "500", how: "ski", trim: "false" },
      [17.1, 48.1],
    );
  });

  // 412 as on the phone, an empty required field is the service's to refuse
  it("sends a required field left empty and shows the phone's refusal", async () => {
    const spies = await open();
    spies.run.mockResolvedValue(refused(409, "far is required"));
    await run();
    expect(spies.run).toHaveBeenCalledWith("M", address, "Reach", {}, undefined);
    expect(failed()).toBe("far is required");
    expect(button().disabled).toBe(false);
  });

  // 412 two presses start one run, and the button says it runs
  it("cannot be pressed twice", async () => {
    const spies = await open();
    fireEvent.click(button());
    fireEvent.click(button());
    await pass(0);
    expect(spies.run).toHaveBeenCalledTimes(1);
    expect(button().disabled).toBe(true);
    expect(button().textContent).toContain("Running…");
  });

  // 412 asked every 2 s, and the added layer is read with the map
  it("reads the map again once the job is done", async () => {
    const spies = await open();
    await run();
    await pass(2000);
    expect(spies.job).toHaveBeenCalledWith("M", "j1");
    expect(spies.map).not.toHaveBeenCalled();
    spies.job.mockResolvedValue(ok({ state: "done", layer: "L" }));
    await pass(2000);
    expect(spies.map).toHaveBeenCalledWith("M");
    expect(useViewer.getState().gpRead).toBeNull();
  });

  // 412 a job that fails and one the phone forgot are said, and neither is asked again
  it.each([
    ["a failed job", ok({ state: "failed" as const, said: "The job did not finish." }), "The job did not finish."],
    ["a forgotten job", refused(410, "The phone forgot that run"), "The phone forgot that run"],
  ])("shows %s", async (_, answer, said) => {
    const spies = await open();
    spies.job.mockResolvedValue(answer);
    await run();
    await pass(10_000);
    expect(failed()).toBe(said);
    expect(spies.job).toHaveBeenCalledTimes(1);
    expect(button().disabled).toBe(false);
  });

  // 412 one unanswered ask is waited out, three in a row end it
  it("says the connection was lost after three unanswered asks", async () => {
    const spies = await open();
    spies.job.mockRejectedValue(new TypeError("offline"));
    await run();
    await pass(4000);
    expect(failed()).toBeUndefined();
    await pass(2000);
    expect(failed()).toBe(ENGLISH.gpLost);
    expect(spies.job).toHaveBeenCalledTimes(3);
  });

  // 412 the same where the run itself got no answer
  it("says the connection was lost when the run is not answered", async () => {
    const spies = await open();
    spies.run.mockRejectedValue(new TypeError("offline"));
    await run();
    expect(failed()).toBe(ENGLISH.gpLost);
  });

  // 412 slower after 20 s and given up after 2 min
  it("asks less often after 20 s and gives up after 2 min", async () => {
    const spies = await open();
    await run();
    await pass(20_000);
    expect(spies.job).toHaveBeenCalledTimes(10);
    await pass(10_000);
    expect(spies.job).toHaveBeenCalledTimes(12);
    await pass(90_000);
    expect(failed()).toBe(ENGLISH.gpSlow);
    const asks = spies.job.mock.calls.length;
    await pass(60_000);
    expect(spies.job).toHaveBeenCalledTimes(asks);
  });

  // 412 leaving the page ends the asking
  it("stops asking once the page is left", async () => {
    const spies = await open();
    await run();
    spies.view.unmount();
    await pass(30_000);
    expect(spies.job).not.toHaveBeenCalled();
    expect(useViewer.getState().gpRead).toBeNull();
  });

  // 412 another map's page takes nothing of this one's run
  it("stops asking once another map is opened", async () => {
    const spies = await open();
    await run();
    await act(async () => void pickMap("N", null));
    await pass(30_000);
    expect(spies.job).not.toHaveBeenCalled();
    expect(useViewer.getState().gpRead).toBeNull();
  });
});
