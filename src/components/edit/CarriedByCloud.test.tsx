import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryOf } from "@/lib/edit";
import type { CloudRow } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { CarriedByCloud } from "./CarriedByCloud";

const change = vi.hoisted(() => vi.fn(() => Promise.resolve(true)));
vi.mock("@/store/viewer", async (actual) => ({ ...(await actual<object>()), change }));

const carried: CloudRow = {
  title: "Carried by iCloud",
  detail: "On your other devices too. Off removes it from them",
  isOn: true,
};

describe("CarriedByCloud", () => {
  beforeEach(() => {
    resetViewer();
    useViewer.setState({ mapID: "a", editToken: "t" });
  });
  afterEach(() => change.mockClear());

  // 408 the switch is drawn as the phone said it, and asks without asking first
  it("switches the map off iCloud in the phone's words", () => {
    render(<CarriedByCloud row={carried} />);
    const toggle = screen.getByRole("switch", { name: "Carried by iCloud" }) as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    expect(screen.getByText(carried.detail)).toBeTruthy();
    fireEvent.click(toggle);
    expect(change).toHaveBeenCalledWith({ kind: "iCloud", carried: false });
  });

  // 408 a shared map is only said to be there, with nothing to move
  it("says a shared map is in iCloud with no switch", () => {
    render(<CarriedByCloud row={{ title: "iCloud", detail: "A shared map is always in iCloud", value: "On" }} />);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByText("On")).toBeTruthy();
  });

  // 408 with Maps off there is only the line saying so
  it("says a map stays on the device with no switch and no value", () => {
    render(<CarriedByCloud row={{ title: "On this device only", detail: "Switch Maps on under iCloud" }} />);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByText("On this device only")).toBeTruthy();
  });

  // 408 the query the phone reads
  it("sends iCloud as one or nought", () => {
    expect(queryOf({ kind: "iCloud", carried: true })).toEqual({ iCloud: "1" });
    expect(queryOf({ kind: "iCloud", carried: false })).toEqual({ iCloud: "0" });
  });
});
