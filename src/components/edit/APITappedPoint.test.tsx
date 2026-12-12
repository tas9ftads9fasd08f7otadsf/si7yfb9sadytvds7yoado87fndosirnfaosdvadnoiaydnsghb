import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { APIAsk, APIRead, DetailsLayout, OptionSection } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { APILayer } from "./APILayer";

const fake = vi.hoisted(() => ({
  asks: [] as (APIAsk | undefined)[],
  adds: [] as (APIAsk | undefined)[],
  answers: [] as unknown[],
}));
vi.mock("@backend", async (original) => {
  const phone = await original<typeof import("@/targets/phone/backend")>();
  return {
    backend: {
      ...phone.backend,
      readAPI: async (_address: string, _reading: unknown, ask?: APIAsk) => {
        fake.asks.push(ask);
        return fake.answers.shift();
      },
      addAPI: async (_map: string, _address: string, _reading: unknown, _name: string, ask?: APIAsk) => {
        fake.adds.push(ask);
        return { ok: false, status: 409, said: "stop" };
      },
    },
  };
});

const layout = (blocks: number): DetailsLayout => ({
  sections: [
    {
      name: "Section 1",
      blocks: Array.from({ length: blocks }, (_, index) => ({
        handle: `b${index}`,
        kind: "text",
        name: "Text",
        counts: true,
      })),
    },
  ],
  used: blocks,
  limit: 10,
  parts: [],
  keys: ["line"],
  offers: [{ id: "text", title: "Text" }],
  words: { used: `${blocks} of 10 content blocks used`, addContent: "Add content", value: "Value", heading: "Heading" },
  header: { title: null, symbol: null, layerSymbol: "bus" },
  taps: [],
  choices: {},
  symbols: [],
});

const section = (blocks: number): OptionSection => ({
  kind: "details",
  title: "Details",
  footnote: "",
  layerScoped: true,
  layout: layout(blocks),
});

const read = (withLayout: OptionSection | undefined): { ok: true; value: APIRead } => ({
  ok: true,
  value: {
    reading: { itemsPath: "vehicles", spelling: "decimal", latitudeKey: "lat", longitudeKey: "lon", positionKey: "" },
    paths: ["vehicles"],
    keys: ["lat", "lon", "line"],
    points: 2,
    name: "buses.example",
    said: "Answered · 2 points",
    answer: { vehicles: [] },
    layout: withLayout,
  },
});

const open = async () => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  render(<APILayer start="https://buses.example/now" />);
  await act(async () => fireEvent.click(document.getElementById("readAPI")!));
};

beforeEach(() => {
  resetViewer();
  fake.asks = [];
  fake.adds = [];
  fake.answers = [];
});
afterEach(cleanup);

describe("An API layer's tapped point in Add layer", () => {
  // 296 a read asks the phone for the layout over no steps, and a phone that sends one gets a row
  it("asks for the layout and shows its row with the blocks used", async () => {
    fake.answers = [read(section(1))];
    await open();
    expect(fake.asks[0]?.ops).toEqual([]);
    expect(document.getElementById("apiDetailsLayout")?.textContent).toContain("1 of 10 content blocks used");
  });

  // 296 a phone from before sends no layout, so there is nothing to open
  it("shows no row where the phone sends no layout", async () => {
    fake.answers = [read(undefined)];
    await open();
    expect(document.getElementById("apiDetailsLayout")).toBeNull();
    expect(document.getElementById("apiTapped")).toBeNull();
  });

  // 296 each change is a step the phone replays; the page names a block it adds
  it("sends each step with the steps before it, naming an added block", async () => {
    fake.answers = [read(section(1)), read(section(2)), read(section(2))];
    await open();
    await act(async () => fireEvent.click(document.getElementById("apiDetailsLayout")!));
    expect(document.getElementById("apiLayout")).not.toBeNull();
    expect(document.querySelector(".preview-pane")).toBeNull();
    await act(async () => fireEvent.click(document.querySelector(".add-content-toggle")!));
    fireEvent.change(document.querySelector(".add-content select")!, { target: { value: "text" } });
    fireEvent.change(document.querySelector(".add-content input[placeholder='Value']")!, { target: { value: "Hi" } });
    await act(async () => fireEvent.click(document.querySelector(".add-content button")!));
    const added = fake.asks[1]?.ops ?? [];
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ details: "add", kind: "text", value: "Hi" });
    expect(added[0]?.id).toMatch(/^[0-9A-F-]{36}$/);
    await act(async () => fireEvent.click(document.getElementById("apiLayoutDone")!));
    expect(document.getElementById("apiDetailsLayout")?.textContent).toContain("2 of 10 content blocks used");
    await act(async () => fireEvent.click(document.getElementById("addAPI")!));
    expect(fake.adds[0]?.ops).toEqual(added);
  });

  // 296 a refused step is not kept: the next one is built on the steps the phone took
  it("keeps the steps the phone took when it refuses one", async () => {
    fake.answers = [read(section(1)), { ok: false, status: 409, said: "moved" }, read(section(2))];
    await open();
    await act(async () => fireEvent.click(document.getElementById("apiDetailsLayout")!));
    const add = async () => {
      await act(async () => fireEvent.click(document.querySelector(".add-section")!));
    };
    await add();
    await add();
    expect(fake.asks[1]?.ops).toHaveLength(1);
    expect(fake.asks[2]?.ops).toHaveLength(1);
  });
});
