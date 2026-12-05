import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { APIRead, APIReading } from "@/lib/types";
import { resetViewer } from "@/store/viewer";
import { APILayer, drawsPlaces, withBulletins } from "./APILayer";

const EUREGIO = "https://avalanche.report/bulletins/latest/EUREGIO_en_CAAMLv6.json";
const plain: APIReading = {
  itemsPath: "bulletins",
  spelling: "position",
  latitudeKey: "",
  longitudeKey: "",
  positionKey: "",
  nameKey: "name",
};
const bulletins = {
  bulletins: [
    {
      bulletinID: "b1",
      regions: [{ regionID: "AT-07-12" }, { regionID: "AT-07-13" }],
      dangerRatings: [{ mainValue: "considerable" }],
    },
  ],
};
const fake = vi.hoisted(() => ({ asked: [] as string[], answer: null as unknown }));
vi.mock("@backend", async (original) => {
  const phone = await original<typeof import("@/targets/phone/backend")>();
  return {
    backend: {
      ...phone.backend,
      readAPI: async (address: string) => {
        fake.asked.push(address);
        return fake.answer;
      },
    },
  };
});
const read = (answer: unknown, reading: APIReading = plain): APIRead => ({
  reading,
  paths: ["bulletins"],
  keys: [],
  points: 0,
  name: "EUREGIO",
  said: "",
  answer,
});

beforeEach(() => {
  resetViewer();
  fake.asked = [];
});
afterEach(cleanup);

describe("Avalanche bulletins in Add layer › API", () => {
  // 267 bulletins read as their regions, the day's highest first, and hold places without points
  it("reads bulletins as regions that can be added", () => {
    const made = withBulletins(read(bulletins));
    expect(made?.reading?.avalanche).toEqual({ shown: "highest" });
    expect(made?.reading?.colourKey).toBe("riki_color");
    expect(drawsPlaces(made!)).toBe(true);
    expect(drawsPlaces(read(bulletins))).toBe(false);
  });

  // 267 a reading that read bulletins stops when the answer no longer is any
  it("stops reading bulletins for another answer", () => {
    const was = { ...plain, avalanche: { shown: "above" } };
    expect(withBulletins(read({ features: [] }, was))?.reading?.avalanche).toBeNull();
    expect(withBulletins(read({ features: [] }))?.reading).toBe(plain);
  });

  // 267 Details asks what the regions show, their marks and the language, as the app
  it("asks what the regions show and their language", async () => {
    fake.answer = { ok: true, value: read(bulletins) };
    render(<APILayer start={EUREGIO} />);
    await act(async () => fireEvent.click(document.getElementById("readAPI")!));
    const shown = document.getElementById("apiAvalanche");
    expect(shown).not.toBeNull();
    expect(shown?.querySelector('[aria-checked="true"]')?.getAttribute("data-level")).toBe("highest");
    await act(async () => fireEvent.click(shown!.querySelector('[data-level="above"]')!));
    expect(document.querySelector('[aria-checked="true"]')?.getAttribute("data-level")).toBe("above");
    expect((document.getElementById("addAPI") as HTMLButtonElement).disabled).toBe(false);
    const language = document.getElementById("avalancheLanguage") as HTMLSelectElement;
    expect([...language.options].map((option) => option.value)).toContain("de");
    await act(async () => fireEvent.change(language, { target: { value: "de" } }));
    expect(fake.asked.at(-1)).toBe("https://avalanche.report/bulletins/latest/EUREGIO_de_CAAMLv6.json");
  });
});
