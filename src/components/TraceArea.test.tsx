import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import type { OfflineAsk } from "@/lib/types";
import { type MapControl, setMapControl } from "@/map/control";
import { startTrace, useTrace } from "@/store/trace";
import { resetViewer, useViewer } from "@/store/viewer";
import { TraceArea } from "./TraceArea";

const draw = (surface: HTMLElement, spots: [number, number][], pointerId = 1) => {
  const at = ([clientX, clientY]: [number, number]) => ({ clientX, clientY, pointerId, button: 0 });
  fireEvent.pointerDown(surface, at(spots[0]!));
  for (const spot of spots.slice(1)) fireEvent.pointerMove(surface, at(spot));
};
const lift = (surface: HTMLElement, [clientX, clientY]: [number, number], pointerId = 1) =>
  fireEvent.pointerUp(surface, { clientX, clientY, pointerId, button: 0 });

describe("drawing the area to download", () => {
  const plan = vi.fn(async (_map: string, _ask: OfflineAsk) => ({ ok: false as const, status: 409, said: "" }));

  beforeEach(() => {
    resetViewer();
    plan.mockClear();
    vi.spyOn(backend, "offlinePlan").mockImplementation(plan);
    setMapControl({ placeAt: (x: number, y: number) => [17 + x / 1000, 48 - y / 1000] } as unknown as MapControl);
    useViewer.setState({
      mapID: "a",
      editToken: "t",
      editing: true,
      offlineAsk: { box: [1, 2, 3, 4], chosen: false, zoom: 12 },
    });
  });
  afterEach(() => {
    setMapControl(null);
    vi.restoreAllMocks();
  });

  const surface = () => {
    const { container } = render(<TraceArea />);
    act(startTrace);
    return container.querySelector<HTMLElement>("#traceArea")!;
  };

  // 374 the path drawn is asked for as places, in its own box, the zoom chosen kept
  it("asks the phone for the area drawn", async () => {
    const over = surface();
    draw(over, [
      [0, 0],
      [100, 0],
      [100, 100],
    ]);
    expect(over.querySelector("polygon")?.getAttribute("points")).toBe("0,0 100,0 100,100");
    lift(over, [0, 100]);
    await waitFor(() => expect(plan).toHaveBeenCalled());
    const ask = plan.mock.calls[0]![1];
    expect(ask).toMatchObject({
      chosen: true,
      zoom: 12,
      outline: [
        [17, 48],
        [17.1, 48],
        [17.1, 47.9],
        [17, 47.9],
      ],
    });
    expect(ask.box).toEqual([17, 47.9, 17.1, 48]);
    expect(useTrace.getState().isOn).toBe(false);
  });

  // 374 a tap or a slip asks nothing, says why and lets the next try begin
  it("says that a shape was too small", () => {
    const over = surface();
    draw(over, [
      [0, 0],
      [20, 0],
      [20, 20],
    ]);
    lift(over, [0, 20]);
    expect(plan).not.toHaveBeenCalled();
    expect(screen.getByText("That shape is too small. Draw a larger one.")).toBeTruthy();
    draw(over, [
      [0, 0],
      [20, 0],
    ]);
    expect(screen.getByText(/Draw round the ground/)).toBeTruthy();
  });

  // 374 a second finger is not part of the shape, and a cancelled touch is none
  it("follows one finger, and forgets a cancelled one", () => {
    const over = surface();
    draw(over, [
      [0, 0],
      [100, 0],
    ]);
    draw(
      over,
      [
        [500, 500],
        [600, 600],
      ],
      2,
    );
    lift(over, [600, 600], 2);
    expect(over.querySelector("polygon")?.getAttribute("points")).toBe("0,0 100,0");
    fireEvent.pointerCancel(over, { pointerId: 1 });
    expect(over.querySelector("polygon")?.getAttribute("points")).toBe("");
    expect(plan).not.toHaveBeenCalled();
  });

  // 374 Escape, Cancel and another map each end the drawing
  it("ends on Escape, Cancel and another map", () => {
    const over = surface();
    expect(fireEvent.keyDown(document.body, { key: "Escape" })).toBe(false);
    expect(useTrace.getState().isOn).toBe(false);
    act(startTrace);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(useTrace.getState().isOn).toBe(false);
    act(startTrace);
    act(() => useViewer.setState({ mapID: "b" }));
    expect(useTrace.getState().isOn).toBe(false);
    expect(over.isConnected).toBe(false);
  });
});
