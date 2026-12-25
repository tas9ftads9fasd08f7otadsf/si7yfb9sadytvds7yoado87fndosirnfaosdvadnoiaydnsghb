import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetViewer, useViewer } from "@/store/viewer";
import { LayerPreview, frameOf, moved, zoomed } from "./LayerPreview";

describe("LayerPreview", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 190 panning wraps round the world and stops at its top and bottom rows
  it("moves by whole tiles, wrapping east and west", () => {
    expect(moved({ z: 2, x: 3, y: 1 }, 1, 0)).toEqual({ z: 2, x: 0, y: 1 });
    expect(moved({ z: 2, x: 0, y: 0 }, -1, -1)).toEqual({ z: 2, x: 3, y: 0 });
    expect(moved({ z: 2, x: 1, y: 3 }, 0, 2)).toEqual({ z: 2, x: 1, y: 3 });
  });

  // 190 zoom stays inside the zooms the layer publishes
  it("zooms over the same ground, within the layer's zooms", () => {
    const zooms = { minZoom: 6, maxZoom: 8 };
    expect(zoomed({ z: 7, x: 70, y: 44 }, 1, zooms)).toEqual({ z: 8, x: 140, y: 88 });
    expect(zoomed({ z: 7, x: 70, y: 44 }, -1, zooms)).toEqual({ z: 6, x: 35, y: 22 });
    expect(zoomed({ z: 8, x: 1, y: 1 }, 1, zooms)).toEqual({ z: 8, x: 1, y: 1 });
  });

  // 190 as the app's read row: the dot, Read or No reply, and Read again asks once more
  it("reads the layer, draws its picture, and reads it again", async () => {
    const answers = [
      { works: false, said: "Server replied 404" },
      { works: true, said: "256 px", picture: { z: 7, x: 70, y: 44, minZoom: 0, maxZoom: 17 } },
    ];
    const fetcher = vi.fn(async (url: string) =>
      url.includes("z=")
        ? new Response(new Uint8Array([0x89, 0x50]), { headers: { "Content-Type": "image/png" } })
        : new Response(JSON.stringify(answers.shift())),
    );
    vi.stubGlobal("fetch", fetcher);
    vi.stubGlobal(
      "URL",
      class extends URL {
        static override createObjectURL = () => "blob:tile";
        static override revokeObjectURL = () => undefined;
      },
    );
    useViewer.setState({ editToken: "t" });
    const { container } = render(<LayerPreview server="s" keyed={{ layer: "0" }} />);
    await waitFor(() => expect(screen.getByText("No reply from the server")).toBeTruthy());
    expect(container.querySelectorAll(".tile")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Read again" }));
    await waitFor(() => expect(screen.getByText("Read")).toBeTruthy());
    expect(container.querySelectorAll(".tile")).toHaveLength(15);
    await waitFor(() => expect(container.querySelector(".tile[data-tile='7/70/44']")?.className).toContain("drawn"));
    expect(String(fetcher.mock.calls[0]?.[0])).toBe("/riki/v1/server-preview?server=s&layer=0");
  });

  // 367 at the top of the world the row above it named the same tile twice
  it("leaves the frame blank past the poles and names every place once", () => {
    const corner = frameOf({ z: 7, x: 0, y: 0 });
    expect(corner.slice(0, 5).map(({ tile }) => tile)).toEqual([null, null, null, null, null]);
    expect(corner[5]?.tile).toEqual({ z: 7, x: 126, y: 0 });
    for (const centre of [
      { z: 0, x: 0, y: 0 },
      { z: 1, x: 1, y: 1 },
    ]) {
      const places = frameOf(centre).map(({ place }) => place);
      expect(new Set(places).size).toBe(15);
    }
  });

  describe("moved", () => {
    const START = { z: 7, x: 70, y: 44, minZoom: 6, maxZoom: 8 };
    let asked: URLSearchParams[] = [];

    /** A phone whose layer starts at `START`; it has the tiles `has` says. */
    async function show(has: (tile: URLSearchParams) => boolean = () => true, take?: string, start = START) {
      asked = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
          const query = new URL(url, "http://phone").searchParams;
          if (!query.has("z")) return new Response(JSON.stringify({ works: true, said: "256 px", picture: start }));
          asked.push(query);
          return has(query) ? new Response(new Uint8Array([0x89])) : new Response("", { status: 404 });
        }),
      );
      vi.stubGlobal(
        "URL",
        class extends URL {
          static override createObjectURL = () => "blob:tile";
          static override revokeObjectURL = () => undefined;
        },
      );
      useViewer.setState({ editToken: "t" });
      const shown = render(<LayerPreview server="s" keyed={KEYED} take={take} />);
      const picture = await screen.findByRole("application", { name: /^Preview.*arrow keys/i });
      await waitFor(() => expect(asked).toHaveLength(15));
      return { ...shown, picture };
    }
    const KEYED = { layer: "0" };
    const centre = (picture: HTMLElement) => picture.querySelectorAll<HTMLElement>(".tile")[7]?.dataset.tile;

    // 367 the picture moved with a mouse alone
    it("moves by the arrow keys and zooms by plus and minus", async () => {
      const { picture } = await show();
      expect(picture.tabIndex).toBe(0);
      expect(centre(picture)).toBe("7/70/44");
      for (const [key, tile] of [
        ["ArrowRight", "7/71/44"],
        ["ArrowDown", "7/71/45"],
        ["ArrowLeft", "7/70/45"],
        ["ArrowUp", "7/70/44"],
        ["+", "8/140/88"],
        ["=", "8/140/88"],
        ["-", "7/70/44"],
        ["-", "6/35/22"],
        ["-", "6/35/22"],
      ] as const) {
        expect(fireEvent.keyDown(picture, { key }), `${key} is the picture's own`).toBe(false);
        expect(centre(picture), key).toBe(tile);
      }
    });

    // 367
    it("leaves every other key to the page, and the browser's own shortcuts", async () => {
      const { picture } = await show();
      for (const pressed of [
        { key: "Tab" },
        { key: "Escape" },
        { key: "a" },
        { key: "ArrowLeft", altKey: true },
        { key: "-", ctrlKey: true },
        { key: "+", metaKey: true },
      ]) {
        expect(fireEvent.keyDown(picture, pressed)).toBe(true);
      }
      expect(centre(picture)).toBe("7/70/44");
    });

    // 367 a finger: the ground follows it, a second one or the system's own gesture moves nothing
    it("follows a finger and lands on whole tiles", async () => {
      const { picture } = await show();
      const at = (x: number, y: number, pointerId = 1) => ({ pointerId, pointerType: "touch", clientX: x, clientY: y });
      fireEvent.pointerDown(picture, at(500, 100));
      fireEvent.pointerDown(picture, at(10, 10, 2));
      fireEvent.pointerMove(picture, at(900, 900, 2));
      expect(picture.style.translate).toBe("");
      fireEvent.pointerMove(picture, at(260, 110));
      expect(picture.style.translate).toBe("-240px 10px");
      fireEvent.pointerUp(picture, at(900, 900, 2));
      fireEvent.pointerUp(picture, at(240, 110));
      expect(picture.style.translate).toBe("");
      expect(centre(picture)).toBe("7/71/44");
      fireEvent.pointerDown(picture, at(500, 100));
      fireEvent.pointerMove(picture, at(0, 100));
      fireEvent.pointerCancel(picture, at(0, 100));
      expect(picture.style.translate).toBe("");
      fireEvent.pointerUp(picture, at(0, 100));
      expect(centre(picture)).toBe("7/71/44");
    });

    // 367 the app says it of ground that holds none of the layer
    it("says when it holds nothing here, until a tile is drawn", async () => {
      const { picture } = await show((tile) => tile.get("x") === "73");
      await waitFor(() =>
        expect(screen.getByRole("status").textContent).toBe("It holds nothing here. Move or zoom out."),
      );
      fireEvent.keyDown(picture, { key: "ArrowRight" });
      expect(screen.getByRole("status").textContent).toBe("");
      await waitFor(() => expect(picture.querySelector("[data-tile='7/73/44']")?.className).toContain("drawn"));
      expect(screen.getByRole("status").textContent).toBe("");
    });

    // 367 a phone out of reach said that the ground was empty
    it.each([
      ["refuses", async () => new Response("", { status: 503 })],
      ["is out of reach", async () => Promise.reject(new TypeError("offline"))],
    ])("says nothing of the ground where the phone %s", async (_what, answer) => {
      const { picture } = await show();
      const reached = vi.fn(answer);
      vi.stubGlobal("fetch", reached);
      for (let press = 0; press < 5; press += 1) fireEvent.keyDown(picture, { key: "ArrowRight" });
      await waitFor(() => expect(reached).toHaveBeenCalled());
      await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
      expect(centre(picture)).toBe("7/75/44");
      expect(screen.getByRole("status").textContent).toBe("");
    });

    // 367 an Esri layer's tiles are asked for as it would be taken; a layer with no takes names none
    it("asks for the tiles as the layer is taken, again once that changes", async () => {
      const { rerender, picture } = await show(undefined, "live");
      expect(asked.every((query) => query.get("take") === "live")).toBe(true);
      fireEvent.keyDown(picture, { key: "ArrowRight" });
      asked = [];
      rerender(<LayerPreview server="s" keyed={KEYED} take="image" />);
      await waitFor(() => expect(asked).toHaveLength(15));
      expect(asked.every((query) => query.get("take") === "image")).toBe(true);
      expect(centre(picture), "the place is kept").toBe("7/71/44");
    });

    // 367
    it("names no take where the layer has none", async () => {
      await show();
      expect(asked.some((query) => query.has("take"))).toBe(false);
    });
  });
});
