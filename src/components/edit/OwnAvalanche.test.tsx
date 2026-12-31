import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { APIRead, OptionSection } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { APILayer } from "./APILayer";
import { OptionsPanel } from "./OptionsPanel";

const BULLETIN = "https://x.test/b.json";
const offer = {
  areas: "Areas, GeoJSON",
  heights: "Split heights, GeoJSON",
  note: "A layer of your own reads this address.",
  add: "Add as its own layer",
};

const read = (ownAvalanche: APIRead["ownAvalanche"], points = 0): APIRead => ({
  reading: { itemsPath: "bulletins", spelling: "decimal", latitudeKey: "", longitudeKey: "", positionKey: "" },
  paths: ["bulletins"],
  keys: [],
  points,
  choices: { spellings: [], orders: [], refresh: [{ value: "0", title: "Never" }], cookieAges: [] },
  name: "x.test",
  said: "Answered · 0 points",
  answer: {
    bulletins: [{ regions: [{ regionID: "AT-07-12" }], dangerRatings: [{ mainValue: "low" }] }],
  },
  ownAvalanche,
});

let asked: URL[] = [];
let added: () => Response;

const phone = (ownAvalanche: APIRead["ownAvalanche"], points = 0) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://phone.test");
      asked.push(url);
      if (url.pathname.endsWith("/read-api")) return Response.json(read(ownAvalanche, points));
      if (url.pathname.endsWith("/add-api")) return added();
      return Response.json({ maps: [] });
    }),
  );

const adds = () => asked.filter((url) => url.pathname.endsWith("/add-api"));
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const tab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
const press = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

async function answered(
  { ownAvalanche, points = 0 }: { ownAvalanche?: APIRead["ownAvalanche"]; points?: number } = { ownAvalanche: offer },
) {
  phone(ownAvalanche, points);
  useViewer.setState({ mapID: "a", editToken: "t", device: { maps: [] } as never, addingPackages: true });
  render(<APILayer />);
  const words = useViewer.getState().words;
  fireEvent.change(screen.getByRole("textbox", { name: words.apiAddress }), { target: { value: BULLETIN } });
  await press(words.apiRead);
}

beforeEach(() => {
  resetViewer();
  asked = [];
  added = () => Response.json({ id: "a", name: "Tatry" });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Add layer's own avalanche layer", () => {
  // 407 the phone's words and order, and no plain Add, which it would refuse for bulletins
  it("offers the phone's fields, note and button", async () => {
    await answered();
    expect([field(offer.areas).value, field(offer.heights).value]).toEqual(["", ""]);
    expect(screen.getByRole("status").textContent).toBe(offer.note);
    expect(screen.getByRole("button", { name: offer.add })).toBeTruthy();
    expect(document.getElementById("addAPI")).toBeNull();
    expect(document.getElementById("apiRefresh")).toBeNull();
  });

  // 407 an answer of bulletins and points may be added either way
  it("keeps the plain Add and its form where the answer has points too", async () => {
    await answered({ ownAvalanche: offer, points: 3 });
    expect(screen.getByRole("button", { name: offer.add })).toBeTruthy();
    expect(document.querySelector<HTMLButtonElement>("#addAPI")?.disabled).toBe(false);
    expect(document.getElementById("apiRefresh")).not.toBeNull();
  });

  // 407 an older phone sends no offer: the form stays as it was
  it("offers nothing where the phone sends none", async () => {
    await answered({});
    expect(screen.queryByLabelText(offer.areas)).toBeNull();
    expect(screen.queryByRole("button", { name: offer.add })).toBeNull();
    expect(document.getElementById("addAPI")).not.toBeNull();
  });

  // 407
  it("sends the address, areas, heights and the name typed in Styling, then closes", async () => {
    await answered();
    type(offer.areas, " https://x.test/a.json ");
    type(offer.heights, "https://x.test/h.json");
    const words = useViewer.getState().words;
    tab(words.apiStyling);
    type(words.name, " Tatry ");
    tab(words.apiDetails);
    expect(field(offer.areas).value).toBe("https://x.test/a.json");
    await press(offer.add);
    expect(Object.fromEntries(adds()[0]!.searchParams)).toEqual({
      address: BULLETIN,
      areas: "https://x.test/a.json",
      heights: "https://x.test/h.json",
      name: "Tatry",
    });
    expect(useViewer.getState().addingPackages).toBe(false);
  });

  // 407 areas always go, so the phone judges them; blank heights and name are left out
  it.each(["", "   "])("leaves out heights and a name of %j", async (blank) => {
    await answered();
    type(offer.heights, blank);
    await press(offer.add);
    expect(Object.fromEntries(adds()[0]!.searchParams)).toEqual({ address: BULLETIN, areas: "" });
  });

  // 407
  it.each([
    [403, "This map is locked on the phone"],
    [404, "No such map"],
    [409, "Each avalanche bulletin needs the areas it rates, as GeoJSON."],
    [400, ""],
  ])("shows a %i refusal in the note's place and keeps what was typed", async (status, said) => {
    added = () => new Response(said, { status });
    await answered();
    type(offer.areas, "a.json");
    type(offer.heights, "h.json");
    await press(offer.add);
    expect(screen.getByRole("status").textContent).toBe(said || offer.note);
    expect([field(offer.areas).value, field(offer.heights).value]).toEqual(["a.json", "h.json"]);
    expect(useViewer.getState().addingPackages).toBe(true);
    added = () => Response.json({ id: "a", name: "Tatry" });
    await press(offer.add);
    expect(adds()).toHaveLength(2);
    expect(useViewer.getState().addingPackages).toBe(false);
  });

  // 407 a second press while the phone answers would add the layer twice
  it("asks once while the phone has not answered", async () => {
    await answered();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    const button = screen.getByRole<HTMLButtonElement>("button", { name: offer.add });
    fireEvent.click(button);
    expect(button.disabled).toBe(true);
  });
});

const address = (key: string, title: string, value: string): OptionSection => ({
  kind: "text",
  title,
  footnote: "",
  key,
  layerScoped: true,
  part: "data",
  value,
});

describe("Edit layer's own avalanche addresses", () => {
  const sections = [
    address("avalancheAreas0", offer.areas, "https://x.test/a.json"),
    address("avalancheHeights0", offer.heights, "https://x.test/h.json"),
  ];
  const show = (part: "data" | "styling") => {
    useViewer.setState({ mapID: "a", editToken: "t" });
    return render(<OptionsPanel id="L" sections={sections} part={part} />);
  };

  // 407 the phone's text sections are drawn and sent as any other, blank heights included
  it.each([
    [offer.areas, "avalancheAreas0", "https://y.test/a.json"],
    [offer.heights, "avalancheHeights0", ""],
  ])("sends %s as %s", (label, key, value) => {
    const ask = vi.fn((input: RequestInfo | URL) => (void input, new Promise<Response>(() => {})));
    vi.stubGlobal("fetch", ask);
    show("data");
    type(label, value);
    field(label).dispatchEvent(new Event("change", { bubbles: true }));
    const sent = new URL(String(ask.mock.calls[0]![0]), "http://phone.test").searchParams;
    expect([sent.get("layer"), sent.get(key)]).toEqual(["L", value]);
  });

  // 407
  it("stands on Data alone", () => {
    expect(show("styling").container.textContent).toBe("");
  });
});
