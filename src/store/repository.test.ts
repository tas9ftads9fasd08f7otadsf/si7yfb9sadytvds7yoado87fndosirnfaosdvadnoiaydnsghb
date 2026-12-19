import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Device, Portable, RepositoryOrigin, SharedMap } from "@/lib/types";
import { change, resetViewer, useViewer } from "./viewer";

const fake = vi.hoisted(() => ({ change: vi.fn(), maps: vi.fn() }));
vi.mock("@backend", async (original) => {
  const phone = await original<typeof import("@/targets/phone/backend")>();
  return { backend: { ...phone.backend, change: fake.change, maps: fake.maps, switches: vi.fn() } };
});

const origin = (changedHere: boolean): RepositoryOrigin => ({
  host: "github",
  name: "acme/maps",
  branch: "main",
  path: "trip.json",
  changedHere,
});
const map = (id: string, repository?: RepositoryOrigin) =>
  ({ id, name: id, ...(repository && { repository }) }) as SharedMap;
const device = (...maps: SharedMap[]) => ({ name: "Phone", maps }) as Device;
const edit = { kind: "rename", name: "X" } as never;
const find = (id: string) => useViewer.getState().device?.maps.find((each) => each.id === id);

describe("332 a map from a repository is marked edited here", () => {
  beforeEach(() => {
    resetViewer();
    vi.clearAllMocks();
    fake.change.mockResolvedValue({ ok: true, value: { styles: [] } as unknown as Portable });
  });

  const start = (shown: Device, listing: Device = shown) => {
    useViewer.setState({ editToken: "t", mapID: "R", device: shown });
    fake.maps.mockImplementation(async () => useViewer.getState().device ?? listing);
  };

  it("332 sets the flag at once on an edit", async () => {
    start(device(map("R", origin(false))));
    let seen: boolean | undefined;
    fake.maps.mockImplementation(async () => {
      seen = find("R")?.repository?.changedHere;
      return useViewer.getState().device;
    });
    await change(edit);
    expect(seen).toBe(true);
    expect(find("R")?.repository).toEqual(origin(true));
  });

  it("332 keeps it after a second edit", async () => {
    start(device(map("R", origin(false))));
    await change(edit);
    await change(edit);
    expect(find("R")?.repository?.changedHere).toBe(true);
  });

  it("332 gives a map without a repository none", async () => {
    start(device(map("R")));
    await change(edit);
    expect(find("R")).not.toHaveProperty("repository");
  });

  it("332 leaves another map alone", async () => {
    start(device(map("R", origin(false)), map("O", origin(false))));
    await change(edit);
    expect(find("O")?.repository?.changedHere).toBe(false);
  });

  it("332 lets the phone's later listing override", async () => {
    start(device(map("R", origin(false))));
    fake.maps.mockResolvedValue(device(map("R", origin(false))));
    await change(edit);
    expect(find("R")?.repository?.changedHere).toBe(false);
  });
});
