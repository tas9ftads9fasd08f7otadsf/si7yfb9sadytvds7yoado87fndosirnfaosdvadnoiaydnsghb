import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { APIRead, APIReading } from "@/lib/types";
import { resetViewer } from "@/store/viewer";
import { APILayer } from "./APILayer";

type Asked = { reading: APIReading; answer: (value: unknown) => void };
const fake = vi.hoisted(() => ({ asked: [] as Asked[] }));
vi.mock("@backend", async (original) => {
  const phone = await original<typeof import("@/targets/phone/backend")>();
  return {
    backend: {
      ...phone.backend,
      readAPI: (_address: string, reading: APIReading) =>
        new Promise((answer) => {
          fake.asked.push({ reading, answer });
        }),
    },
  };
});

const first: APIReading = {
  itemsPath: "buses",
  spelling: "decimal",
  latitudeKey: "lat",
  longitudeKey: "lon",
  positionKey: "",
};
const buses = [{ lat: 48.1, lon: 17.1, line: "7", colour: "red" }];

/** The phone answers with the reading it was asked with, as it does once its keys are picked. */
const answered = async (index: number, points = 1) => {
  const { reading, answer } = fake.asked[index]!;
  const value: Partial<APIRead> = {
    reading: reading ?? first,
    paths: ["buses"],
    keys: ["lat", "lon", "line", "colour"],
    points,
    name: "buses.example",
    said: `Answered · ${points} points`,
    answer: { buses },
  };
  await act(async () => answer({ ok: true, value }));
};
const select = (id: string) => document.querySelector(id) as HTMLSelectElement;
const choose = (id: string, value: string) => fireEvent.change(select(id), { target: { value } });

beforeEach(async () => {
  resetViewer();
  fake.asked.length = 0;
  render(<APILayer start="https://buses.example/api" />);
  fireEvent.click(document.querySelector("#readAPI") as HTMLElement);
  await answered(0);
});
afterEach(cleanup);

// 373 each choice was made on the phone's last answer, so a quick second one lost the first
describe("Choices made before the phone answers", () => {
  it("keeps the first choice under the second", async () => {
    choose("#apiName", "line");
    expect(select("#apiName").value).toBe("line");
    choose("#apiColourKey", "colour");
    expect(fake.asked).toHaveLength(3);
    expect(fake.asked[2]!.reading).toMatchObject({ nameKey: "line", colourKey: "colour" });
    await answered(2);
    expect(select("#apiName").value).toBe("line");
    expect(select("#apiColourKey").value).toBe("colour");
  });

  it("drops an answer that comes after a newer choice, in either order", async () => {
    choose("#apiName", "line");
    choose("#apiName", "colour");
    await answered(2, 5);
    await answered(1, 9);
    expect(select("#apiName").value).toBe("colour");
    expect(screen.getByText("Answered · 5 points")).toBeTruthy();
  });

  it("drops the answer for an address since changed", async () => {
    choose("#apiName", "line");
    fireEvent.click(document.querySelector("[data-part='source']") as HTMLElement);
    fireEvent.change(document.querySelector("#apiAddress") as HTMLElement, { target: { value: "https://a.example" } });
    await answered(1);
    fireEvent.click(document.querySelector("[data-part='details']") as HTMLElement);
    expect(select("#apiName")).toBeNull();
  });
});
