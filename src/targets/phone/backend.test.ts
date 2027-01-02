import { afterEach, describe, expect, it, vi } from "vitest";
import { queryOf, shelfQueryOf, type Edit, type Shelving } from "@/lib/edit";
import { apiAskQuery, backend, esriQueryOf, offlineQueryOf } from "./backend";
import { savedName } from "./phone";

// 36 every edit is the query `PeerWebEdit(query:)` reads, as the store sent it before the split
const EDITS: [Edit, Record<string, string>][] = [
  [{ kind: "name", name: "Tatras" }, { name: "Tatras" }],
  [{ kind: "note", note: "Hikes" }, { note: "Hikes" }],
  [
    { kind: "nameIn", language: "sk", name: "Tatry" },
    { language: "sk", name: "Tatry" },
  ],
  [
    { kind: "noteIn", language: "sk", note: "" },
    { language: "sk", note: "" },
  ],
  [
    { kind: "layerShown", layer: "L", shown: false },
    { layer: "L", shown: "0" },
  ],
  [{ kind: "layersShown", shown: true }, { shownAll: "1" }],
  [
    { kind: "layerName", layer: "L", name: "Huts" },
    { layer: "L", name: "Huts" },
  ],
  [
    { kind: "layerOpacity", layer: "L", opacity: "0.5" },
    { layer: "L", opacity: "0.5" },
  ],
  [{ kind: "order", layers: ["A", "B"] }, { order: "A,B" }],
  [
    { kind: "styleName", style: "S", name: "Winter" },
    { style: "S", name: "Winter" },
  ],
  [{ kind: "addStyle", name: "New style 2" }, { addStyle: "New style 2" }],
  [{ kind: "removeStyle", style: "S" }, { removeStyle: "S" }],
  [
    // 393: the third goes along, or a phone would keep the one it had
    { kind: "minimumVersion", app: "0.18", browser: "", nakedEarth: "0.2" },
    { minimumApp: "0.18", minimumBrowser: "", minimumNakedEarth: "0.2" },
  ],
  [
    { kind: "start", start: { kind: "country", country: "SK" } },
    { start: "country", country: "SK" },
  ],
  [{ kind: "start", start: { kind: "location" } }, { start: "location" }],
  [
    { kind: "startAt", lat: "49.10000", lon: "20.00000", zoom: "" },
    { start: "coordinates", lat: "49.10000", lon: "20.00000", zoom: "" },
  ],
  [{ kind: "coverage", coverage: { continents: ["europe"] } }, { coverage: '{"continents":["europe"]}' }],
  [{ kind: "appearance", appearance: "dark" }, { appearance: "dark" }],
  [{ kind: "symbol", symbol: "tram" }, { symbol: "tram" }],
  [{ kind: "iconTint", tint: "" }, { iconTint: "" }],
  [{ kind: "addPackages", overlays: ["roads", "rails"] }, { addPackages: "roads,rails" }],
  // 368 no continent is every one, which the phone must be told, not left to guess
  [{ kind: "addAvalanche", continents: ["europe", "asia"] }, { addAvalanche: "europe,asia" }],
  [{ kind: "addAvalanche", continents: [] }, { addAvalanche: "" }],
  [{ kind: "removeLayer", layer: "L" }, { removeLayer: "L" }],
  [
    { kind: "layerOptions", fields: { layer: "L", lineWidth: "2" } },
    { layer: "L", lineWidth: "2" },
  ],
  [
    { kind: "layerDetails", fields: { layer: "L", details: "move" } },
    { layer: "L", details: "move" },
  ],
  // 50 the styles' order, the arranging rows and Availability's switches
  [{ kind: "styleOrder", styles: ["W", "S"] }, { styleOrder: "W,S" }],
  [{ kind: "arrange", action: "unite" }, { arrange: "unite" }],
  [{ kind: "arrange", action: "stylePerLayer" }, { arrange: "stylePerLayer" }],
  [{ kind: "groupByOrigin", groups: true }, { groupByOrigin: "1" }],
  [{ kind: "availability", switch: "carPlay", shown: false }, { carPlay: "0" }],
  [{ kind: "availability", switch: "world", shown: true }, { world: "1" }],
  // 336
  [{ kind: "availability", switch: "droppedPoint", shown: false }, { droppedPoint: "0" }],
  // 118 the lock reaches the phone as `lock=1|0`
  [{ kind: "lock", locked: true }, { lock: "1" }],
  [{ kind: "lock", locked: false }, { lock: "0" }],
  // 81 a title's translation is the layout change `details=translation`, text always sent
  [
    {
      kind: "layerDetails",
      fields: {
        layer: "L",
        details: "translation",
        target: "text",
        section: "0",
        block: "1",
        was: "t1",
        language: "sk",
        text: "O mieste",
      },
    },
    {
      layer: "L",
      details: "translation",
      target: "text",
      section: "0",
      block: "1",
      was: "t1",
      language: "sk",
      text: "O mieste",
    },
  ],
  [
    {
      kind: "layerDetails",
      fields: { layer: "L", details: "translation", target: "button", button: "b1", language: "de", text: "" },
    },
    { layer: "L", details: "translation", target: "button", button: "b1", language: "de", text: "" },
  ],
  // 80 a row's icon goes in the layout change as `symbol=`, kept when none is sent
  [
    {
      kind: "layerDetails",
      fields: {
        layer: "L",
        details: "editRow",
        section: "0",
        block: "1",
        was: "r1",
        row: "0",
        title: "Speed",
        value: "{speed}",
        symbol: "bus.fill",
      },
    },
    {
      layer: "L",
      details: "editRow",
      section: "0",
      block: "1",
      was: "r1",
      row: "0",
      title: "Speed",
      value: "{speed}",
      symbol: "bus.fill",
    },
  ],
  [
    { kind: "layerDetails", fields: { layer: "L", details: "addRow", was: "r1", title: "Line", value: "{line}" } },
    { layer: "L", details: "addRow", was: "r1", title: "Line", value: "{line}" },
  ],
  // 142 the map's own label, blank to take it away
  [{ kind: "category", category: "Hiking" }, { category: "Hiking" }],
  [{ kind: "category", category: "" }, { category: "" }],
  // 53
  [{ kind: "resetStyle", style: "S" }, { resetStyle: "S" }],
];

describe("queryOf", () => {
  it.each(EDITS)("%o", (edit, query) => {
    expect(queryOf(edit)).toEqual(query);
  });
});

describe("shelfQueryOf", () => {
  // 52 each arrangement as PeerWebShelf.shelving reads it
  it.each<[Shelving, Record<string, string>]>([
    [{ kind: "order", maps: ["a", "b"] }, { order: "a,b" }],
    [{ kind: "sort", sort: "nameDescending" }, { sort: "nameDescending" }],
    [
      { kind: "makeFolder", name: "Hills", maps: ["a", "b"] },
      { folder: "Hills", maps: "a,b" },
    ],
    [
      { kind: "join", folder: "F", map: "a" },
      { stack: "F", map: "a" },
    ],
    [{ kind: "leave", map: "a" }, { leave: "a" }],
    [
      { kind: "renameFolder", folder: "F", name: "Tatras" },
      { stack: "F", name: "Tatras" },
    ],
    // 56 a folder's mark and ground
    [
      { kind: "folderSymbol", folder: "F", symbol: "tray.full" },
      { stack: "F", symbol: "tray.full" },
    ],
    [
      { kind: "folderTint", folder: "F", tint: "#B5D8F2" },
      { stack: "F", iconTint: "#B5D8F2" },
    ],
  ])("%o", (shelving, query) => {
    expect(shelfQueryOf(shelving)).toEqual(query);
  });

  // 52 posted to the shelf with the token, the list read back from the answer
  it("posts to the shelf and reads the list back", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ name: "iPad", maps: [] })));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "t");
    const answer = await backend.shelve({ kind: "sort", sort: "nameAscending" });
    expect(answer).toEqual({ ok: true, value: { name: "iPad", maps: [] } });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/riki/v1/shelf?sort=nameAscending");
    expect(init.method).toBe("POST");
    vi.unstubAllGlobals();
  });
});

describe("the phone backend", () => {
  afterEach(() => vi.unstubAllGlobals());

  // 122 bug: a viewer's Edit map asked the phone with "Bearer null", filling the console with 401s
  it("asks nothing that needs the edit password while the browser holds no token", async () => {
    const fetcher = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => null);
    expect(await backend.switches("M")).toEqual({ ok: false, status: 401, said: "" });
    expect(await backend.layerOptions("M")).toEqual({ ok: false, status: 401, said: "" });
    expect(await backend.coveragePlaces()).toEqual({ ok: false, status: 401, said: "" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  // 136 the Gallery's four calls: the offer, the request as JSON, the ask polled, and the ask taken back
  it("asks the phone to publish with the token, as JSON, and polls and cancels the ask", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "t");
    await backend.publishOffer("M");
    await backend.publishSend("M", { texts: { en: { title: "Tatras", body: "Hikes" } }, replaces: true });
    await backend.publishAnswer("M", "a b");
    await backend.publishCancel("M", "a b");
    const calls = fetcher.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([url, init]) => `${init.method} ${url}`)).toEqual([
      "GET /riki/v1/maps/M/publish",
      "POST /riki/v1/maps/M/publish",
      "GET /riki/v1/maps/M/publish?ask=a%20b",
      "POST /riki/v1/maps/M/publish?cancel=a%20b",
    ]);
    expect(JSON.parse(calls[1]![1].body as string)).toEqual({
      texts: { en: { title: "Tatras", body: "Hikes" } },
      replaces: true,
    });
    expect((calls[1]![1].headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    expect((calls[0]![1].headers as Record<string, string>).Authorization).toBe("Bearer t");
    backend.useToken(() => null);
    expect(await backend.publishOffer("M")).toEqual({ ok: false, status: 401, said: "" });
  });

  // 415 the folders reach the phone as one comma list
  it("posts the layer of saved places with the token", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "t");
    await backend.addSavedLayer("M", "H,U");
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(`${init.method} ${url}`).toBe("POST /riki/v1/maps/M/add-built-in?kind=saved&folders=H%2CU");
    vi.unstubAllGlobals();
  });

  // 414 a name with & or # reaches the phone whole, the kinds as one comma list
  it("posts a new layer of shared places with the token", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "t");
    await backend.addSharedPlaces("M", "Huts & #1", "map", ["point", "area"]);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(`${init.method} ${url}`).toBe(
      "POST /riki/v1/maps/M/add-shared-places?name=Huts+%26+%231&symbol=map&kinds=point%2Carea",
    );
    vi.unstubAllGlobals();
  });

  // 377 the steps are read and taken with the token, redo named in the query
  it("reads and takes the undo steps", async () => {
    const fetcher = vi.fn(async () => new Response('{"undo":1,"redo":0}', { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "t");
    expect(await backend.undoState!("M")).toEqual({ ok: true, value: { undo: 1, redo: 0 } });
    await backend.undo!("M");
    await backend.undo!("M", true);
    const calls = fetcher.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([path, init]) => `${init.method} ${path}`)).toEqual([
      "GET /riki/v1/maps/M/undo",
      "POST /riki/v1/maps/M/undo",
      "POST /riki/v1/maps/M/undo?redo=1",
    ]);
    backend.useToken(() => null);
    expect(await backend.undoState!("M")).toMatchObject({ ok: false, status: 401 });
  });

  // 135 the saved places are read with the token, the list and one feature by its id
  it("reads the saved places and one saved feature with the token", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "t");
    await backend.saved();
    await backend.savedFeature("A/B");
    const [list, one] = fetcher.mock.calls as unknown as [[string, RequestInit], [string, RequestInit]];
    expect(list[0]).toBe("/riki/v1/saved");
    expect(one[0]).toBe("/riki/v1/saved/A%2FB");
    expect((one[1].headers as Record<string, string>).Authorization).toBe("Bearer t");
    backend.useToken(() => null);
    expect(await backend.saved()).toEqual({ ok: false, status: 401, said: "" });
  });

  // 318 Export is a GET of the file, Import a POST of it with what to do in the query, a copy a JSON post
  it("sends Saved's export, import and copy to their own paths", async () => {
    const fetcher = vi.fn(async (path: string) =>
      path.includes("/export")
        ? new Response("x", { status: 200, headers: { "Content-Disposition": "attachment; filename*=UTF-8''Hut.gpx" } })
        : new Response("{}", { status: 200 }),
    );
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "t");
    const exported = await backend.savedExport!("gpx", { folder: "F1" });
    expect(exported.ok && exported.value.name).toBe("Hut.gpx");
    await backend.savedExport!("kmz", { ids: ["A", "B"] });
    await backend.savedExport!("geojson", {});
    const file = new File(["<gpx/>"], "Tatry 2026.gpx");
    await backend.savedImportPreview!({ file, into: "new", keepFolders: true });
    await backend.savedImport!({ file, into: "F1", folderName: "  " });
    await backend.savedImport!({ file, into: "new", folderName: " Peaks " });
    await backend.savedCopy!("A/B", null);
    const calls = fetcher.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([path, init]) => [init.method, path])).toEqual([
      ["GET", "/riki/v1/saved/export?format=gpx&folder=F1"],
      ["GET", "/riki/v1/saved/export?format=kmz&ids=A%2CB"],
      ["GET", "/riki/v1/saved/export?format=geojson"],
      ["POST", "/riki/v1/saved/import?file=Tatry+2026.gpx&into=new&keepFolders=1&preview=1"],
      ["POST", "/riki/v1/saved/import?file=Tatry+2026.gpx&into=F1"],
      ["POST", "/riki/v1/saved/import?file=Tatry+2026.gpx&into=new&folderName=Peaks"],
      ["POST", "/riki/v1/saved/A%2FB/copy"],
    ]);
    expect(calls[3]![1].body).toBe(file);
    expect((calls[3]![1].headers as Record<string, string>)["Content-Type"]).toBe("application/octet-stream");
    expect(calls[6]![1].body).toBe(JSON.stringify({ folder: null }));
    for (const [, init] of calls) expect((init.headers as Record<string, string>).Authorization).toBe("Bearer t");
  });

  // 308 each Saved edit is one POST with a JSON body (or none) to its path under saved, the token on it
  it("sends the Saved edits as JSON posts to their own paths", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "t");
    await backend.savedEdit("A/B", { name: "Ľadová", note: "" });
    await backend.savedMove(["A", "B"], null);
    await backend.savedMove(["A"], "F1");
    await backend.savedDelete(["A"]);
    await backend.savedNewFolder("Ski");
    await backend.savedRenameFolder("F 1", "Hike");
    await backend.savedDeleteFolder("F1", true);
    await backend.savedDeleteFolder("F1", false);
    await backend.savedMarks();
    const calls = fetcher.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([path, init]) => [init.method, path, init.body])).toEqual([
      ["POST", "/riki/v1/saved/A%2FB", JSON.stringify({ name: "Ľadová", note: "" })],
      ["POST", "/riki/v1/saved/move", JSON.stringify({ ids: ["A", "B"], folder: null })],
      ["POST", "/riki/v1/saved/move", JSON.stringify({ ids: ["A"], folder: "F1" })],
      ["POST", "/riki/v1/saved/delete", JSON.stringify({ ids: ["A"] })],
      ["POST", "/riki/v1/saved/folders", JSON.stringify({ name: "Ski" })],
      ["POST", "/riki/v1/saved/folders/F%201", JSON.stringify({ name: "Hike" })],
      ["POST", "/riki/v1/saved/folders/F1/delete?features=keep", undefined],
      ["POST", "/riki/v1/saved/folders/F1/delete?features=delete", undefined],
      ["GET", "/riki/v1/saved/marks", undefined],
    ]);
    for (const [, init] of calls) expect((init.headers as Record<string, string>).Authorization).toBe("Bearer t");
    expect((calls[0]![1].headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    backend.useToken(() => null);
    expect(await backend.savedDelete(["A"])).toEqual({ ok: false, status: 401, said: "" });
  });

  // 308 a refusal keeps the phone's own words, which the page shows
  it("keeps the words of a Saved edit the phone refuses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("This folder is read only on this phone", { status: 403 })),
    );
    backend.useToken(() => "t");
    expect(await backend.savedMove(["A"], "F2")).toEqual({
      ok: false,
      status: 403,
      said: "This folder is read only on this phone",
    });
  });

  // 36 the token is read when each call is made, and a refusal keeps the phone's words
  it("sends an edit with the style and the current token, and keeps a refusal's words", async () => {
    const fetcher = vi.fn(async () => new Response("A name cannot be blank", { status: 400 }));
    vi.stubGlobal("fetch", fetcher);
    let token = "first";
    backend.useToken(() => token);
    token = "second";
    const answer = await backend.change("M", "S", { kind: "name", name: "" });
    expect(answer).toEqual({ ok: false, status: 400, said: "A name cannot be blank" });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/riki/v1/maps/M/edit?name=&styleID=S");
    expect(init.headers).toEqual({ Authorization: "Bearer second" });
  });

  // 81 a language the app does not speak is refused with its status and words
  it("keeps the words of a refused translation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("The app has no such language", { status: 404 })),
    );
    backend.useToken(() => "t");
    const fields = { layer: "L", details: "translation", target: "header", language: "xx", text: "Linie" };
    expect(await backend.change("M", null, { kind: "layerDetails", fields })).toEqual({
      ok: false,
      status: 404,
      said: "The app has no such language",
    });
  });

  // 80 an icon the phone does not offer is refused with its status and words
  it("keeps the words of a refused row icon", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Edit map offers no such icon", { status: 404 })),
    );
    backend.useToken(() => "t");
    const fields = { layer: "L", details: "editRow", row: "0", title: "Speed", value: "{speed}", symbol: "nope" };
    expect(await backend.change("M", null, { kind: "layerDetails", fields })).toEqual({
      ok: false,
      status: 404,
      said: "Edit map offers no such icon",
    });
  });

  // 62 a delete posts the typed name with the token and reads no body back
  it("posts a delete with the typed name", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "t");
    expect(await backend.deleteMap("M", "High Tatras")).toEqual({ ok: true, value: null });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/riki/v1/maps/M/delete?name=High+Tatras");
    expect(init.method).toBe("POST");
  });

  // 43 the style is asked with direct=1 only by a browser loading tiles from their source
  it("asks for a style with direct=1 only when loading from the source", async () => {
    const fetcher = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetcher);
    const asked = (call: number) =>
      new URL((fetcher.mock.calls[call] as unknown as [string])[0], "http://phone").searchParams;
    const ask = { mapID: "M", styleID: null, hidden: [], theme: "light" as const, tiles: "4.00" };
    await backend.style({ ...ask, direct: true });
    await backend.style(ask);
    expect(asked(0).get("direct")).toBe("1");
    expect(asked(1).has("direct")).toBe(false);
  });

  // 36 a phone from before guests answers no session, and lets every browser in
  it("reads an older phone's missing session as let in", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );
    expect(await backend.session()).toEqual({ ok: true, value: { standing: "admitted", viewers: null } });
  });

  // 59 the People card reads with GET and changes with one POST each, carrying the token
  it("reads and changes a map's people at its people address", async () => {
    const fetcher = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "T");
    await backend.people({ kind: "map", id: "M" });
    await backend.askPeople({ kind: "map", id: "M" }, { kind: "invite", address: "eva@example.com", role: "editor" });
    const [read, readInit] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    const [asked, askedInit] = fetcher.mock.calls[1] as unknown as [string, RequestInit];
    expect([read, readInit.method]).toEqual(["/riki/v1/maps/M/people", "GET"]);
    expect([asked, askedInit.method]).toEqual(["/riki/v1/maps/M/people?invite=eva%40example.com&role=editor", "POST"]);
    expect(askedInit.headers).toEqual({ Authorization: "Bearer T" });
    // 68 a folder's share is asked at the folder
    await backend.askPeople({ kind: "folder", id: "F" }, { kind: "share" });
    expect((fetcher.mock.calls[2] as unknown as [string])[0]).toBe("/riki/v1/folders/F/people?share=1");
  });

  // 36 an unreachable phone rejects, so the store says it is away
  it("rejects when the phone cannot be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("offline");
      }),
    );
    await expect(backend.servers()).rejects.toThrow("offline");
  });

  it("names a saved file as the phone sent it, UTF-8 form first", () => {
    expect(savedName(`attachment; filename="a.mapson"; filename*=UTF-8''Pre%C5%A1ov.mapson`)).toBe("Prešov.mapson");
    expect(savedName(`attachment; filename="a.mapson"`)).toBe("a.mapson");
    expect(savedName("")).toBe("Map.mapson");
  });

  // 66 a DXF is read first, then sent again with the system picked; other files carry none
  it("reads a DXF and sends it again with the coordinate system picked", async () => {
    const fetcher = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetcher);
    const file = new File(["0\nEOF\n"], "plan.dxf");
    await backend.readDXF("M", file);
    await backend.addFile("M", file, "sjtsk");
    await backend.addFile("M", new File(["{}"], "huts.geojson"));
    const [read, added, plain] = fetcher.mock.calls.map(
      (call) => new URL((call as unknown as [string])[0], "http://phone"),
    );
    expect(read?.pathname).toBe("/riki/v1/maps/M/read-dxf");
    expect(read?.searchParams.get("file")).toBe("plan.dxf");
    expect(added?.searchParams.get("system")).toBe("sjtsk");
    expect(plain?.searchParams.has("system")).toBe(false);
  });

  // 61 a typed cookie travels in a header, never in the address; the page and colour in the query
  it("sends an API layer's cookie in a header and its page and colour in the query", async () => {
    const fetcher = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetcher);
    const cookies = { isOn: true, page: "https://buses.example/", seconds: 300 };
    const reading = {
      itemsPath: "vehicles",
      spelling: "decimal",
      latitudeKey: "lat",
      longitudeKey: "lon",
      positionKey: "",
    };
    await backend.addAPI("M", "https://buses.example/now", reading, "Buses", {
      cookies,
      cookie: " s=1 ",
      tint: "#FF8800",
    });
    const [path, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    const query = new URL(path, "http://phone").searchParams;
    expect(JSON.parse(query.get("cookies") ?? "")).toEqual(cookies);
    expect(query.get("tint")).toBe("#FF8800");
    expect(path).not.toContain("s=1");
    expect((init.headers as Record<string, string>)["X-Riki-Cookie"]).toBe("s=1");
    expect(apiAskQuery({ cookies: { ...cookies, isOn: false }, cookie: "s=1" })).toEqual({});
  });
});

// 57 the area, the zoom and the ticked layers as `PeerWebOffline.Asked` reads them
describe("offlineQueryOf", () => {
  it("writes the view, and what was chosen only when it was", () => {
    expect(offlineQueryOf({ box: [1, 2, 3, 4], chosen: false })).toEqual({ box: "1,2,3,4" });
    expect(offlineQueryOf({ box: [1, 2, 3, 4], chosen: true, zoom: 12, layers: ["A", "B"] })).toEqual({
      box: "1,2,3,4",
      chosen: "1",
      zoom: "12",
      layers: "A,B",
    });
  });

  // 374 a drawn area goes as one list, longitude first, to a metre
  it("writes a drawn area", () => {
    const outline: [number, number][] = [
      [17.1234567, 48],
      [17.4, 48],
      [17.123, 48.4],
    ];
    expect(offlineQueryOf({ box: [17.123, 48, 17.4, 48.4], chosen: true, outline })).toEqual({
      box: "17.123,48,17.4,48.4",
      chosen: "1",
      outline: "17.12346,48.00000,17.40000,48.00000,17.12300,48.40000",
    });
  });
});

// 67 a service's change as `PeerWebEsriServices.asked` reads it
describe("esriQueryOf", () => {
  it("names the service and the one thing asked", () => {
    expect(esriQueryOf("G", { kind: "add", layer: 2 })).toEqual({ service: "G", add: "2" });
    expect(esriQueryOf("G", { kind: "remove", layer: 0 })).toEqual({ service: "G", remove: "0" });
    expect(esriQueryOf("G", { kind: "read" })).toEqual({ service: "G", read: "1" });
    expect(esriQueryOf("G", { kind: "forget" })).toEqual({ service: "G", forget: "1" });
  });
});

// 129 the places search is a plain read with the words and the centre of the map; an older phone's 404 is null
describe("search", () => {
  it("asks the phone without a token, with the centre, and reads the places", async () => {
    // 418 a browser that holds a key sends it here, read-key.test.ts
    backend.useToken(() => null);
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ places: [{ title: "Poprad", lat: 49.06, lon: 20.3, properties: {} }] })),
    );
    vi.stubGlobal("fetch", fetcher);
    const places = await backend.search("M", "Pop rad", { lat: 49.123456789, lng: 20.1 });
    const [path, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit | undefined];
    const address = new URL(path, "http://phone");
    expect(address.pathname).toBe("/riki/v1/maps/M/search");
    expect(Object.fromEntries(address.searchParams)).toEqual({ q: "Pop rad", lat: "49.12346", lon: "20.10000" });
    expect(init?.headers).toBeUndefined();
    expect(places?.map((place) => place.title)).toEqual(["Poprad"]);
  });

  it("leaves the centre out when the map has none, and reads an answer with no places as none", async () => {
    const fetcher = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetcher);
    expect(await backend.search("M", "pop", null)).toEqual([]);
    const [path] = fetcher.mock.calls[0] as unknown as [string];
    expect([...new URL(path, "http://phone").searchParams.keys()]).toEqual(["q"]);
  });

  it("answers null from a phone that has no such answer, and rejects any other refusal", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );
    expect(await backend.search("M", "pop", null)).toBeNull();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Busy", { status: 503 })),
    );
    await expect(backend.search("M", "pop", null)).rejects.toThrow("Busy");
  });
});

describe("assets", () => {
  const listing = { assets: [], limits: { file: 2097152, layer: 10485760 }, accepts: ["image/png"] };
  const stubbed = () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(listing)));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "t");
    return () => {
      const [path, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
      const address = new URL(path, "http://phone");
      return { path: address.pathname, query: Object.fromEntries(address.searchParams), init };
    };
  };

  // 260 the contract in the PR: list, add, replace, rename and remove a layer's pictures
  it("lists a layer's pictures", async () => {
    const sent = stubbed();
    const answer = await backend.assets?.("M", "L");
    expect(sent()).toMatchObject({ path: "/riki/v1/maps/M/assets", query: { layer: "L" }, init: { method: "GET" } });
    expect(answer).toEqual({ ok: true, value: listing });
  });

  it("adds a file with its type as the body, a link or a copy by the query", async () => {
    let sent = stubbed();
    const file = new Blob(["png"], { type: "image/png" });
    await backend.addAsset?.("M", "L", { name: "tram", file });
    expect(sent()).toMatchObject({
      path: "/riki/v1/maps/M/assets",
      query: { layer: "L", name: "tram" },
      init: { method: "POST", body: file },
    });
    expect((sent().init.headers as Record<string, string>)["Content-Type"]).toBe("image/png");

    sent = stubbed();
    await backend.addAsset?.("M", "L", { name: "logo", url: "https://e.org/{id}.png", offline: true });
    expect(sent().query).toEqual({ layer: "L", name: "logo", url: "https://e.org/{id}.png", offline: "1" });

    sent = stubbed();
    await backend.addAsset?.("M", "L", { name: "tram-2", copyOf: "tram" });
    expect(sent().query).toEqual({ layer: "L", name: "tram-2", copyOf: "tram" });
  });

  it("replaces, renames and removes one picture by its name", async () => {
    let sent = stubbed();
    await backend.replaceAsset?.("M", "L", "a b", { url: "https://e.org/a.png" });
    expect(sent()).toMatchObject({
      path: "/riki/v1/maps/M/assets/a%20b",
      query: { layer: "L", url: "https://e.org/a.png" },
      init: { method: "PUT" },
    });

    sent = stubbed();
    await backend.renameAsset?.("M", "L", "tram", "tram-old");
    expect(sent()).toMatchObject({
      path: "/riki/v1/maps/M/assets/tram/rename",
      query: { layer: "L", to: "tram-old" },
      init: { method: "POST" },
    });

    sent = stubbed();
    await backend.removeAsset?.("M", "L", "tram");
    expect(sent()).toMatchObject({ path: "/riki/v1/maps/M/assets/tram", init: { method: "DELETE" } });
  });

  it("names a file picture's address for an img, with no token", () => {
    expect(backend.assetURL?.("M", "L", "tram")).toBe("/riki/v1/maps/M/assets/tram/file?layer=L");
  });
});

// 368 the packages alone never wait for the continents, so the page says when it does
describe("The phone's avalanche offer", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [undefined, ""],
    [{ ticked: [] }, "?avalanche="],
    [{ ticked: ["europe", "asia"], toggled: "asia" }, "?avalanche=europe%2Casia&avalancheContinent=asia"],
  ])("asks for %o as %s", async (ask, query) => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    await backend.packages("M", ask);
    expect(String((fetcher.mock.calls as unknown as [string][])[0]![0])).toMatch(/\/maps\/M\/packages(\?.*)?$/);
    expect(String((fetcher.mock.calls as unknown as [string][])[0]![0]).split("/packages")[1]).toBe(query);
  });
});

// 411 a phone from before refuses nothing it is not sent, so none picked names no size
describe("The phone's tile address", () => {
  afterEach(() => {
    backend.useToken(() => null);
    vi.unstubAllGlobals();
  });

  it.each([
    [undefined, null],
    [256, "256"],
  ])("sends the size %o as %s", async (size, sent) => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "t");
    await backend.addTiles("M", "https://t.test/{z}/{x}/{y}.png", undefined, size);
    const asked = new URL(String((fetcher.mock.calls as unknown as [string][])[0]![0]), "http://phone");
    expect(asked.pathname).toBe("/riki/v1/maps/M/add-tiles");
    expect(asked.searchParams.get("tileSize")).toBe(sent);
  });
});

// 412 the queries `PeerWebGeoprocessing` reads
describe("The phone's geoprocessing", () => {
  afterEach(() => {
    backend.useToken(() => null);
    vi.unstubAllGlobals();
  });

  const asking = async (ask: () => Promise<unknown>) => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    backend.useToken(() => "t");
    await ask();
    const [path, init] = (fetcher.mock.calls as unknown as [string, RequestInit][])[0]!;
    return { url: new URL(path, "http://phone"), method: init.method };
  };

  it("reads a service, starts a run and asks about its job", async () => {
    const address = "https://gp.test/T/GPServer";
    const read = await asking(() => backend.readGP!(address));
    expect([read.method, read.url.pathname]).toEqual(["GET", "/riki/v1/read-gp"]);
    expect(read.url.searchParams.get("address")).toBe(address);
    const run = await asking(() => backend.runGP!("M", address, "Reach", { far: "5 & 6" }, [17.1, 48.1]));
    expect([run.method, run.url.pathname]).toEqual(["POST", "/riki/v1/maps/M/run-gp"]);
    expect(Object.fromEntries(run.url.searchParams)).toEqual({
      address,
      task: "Reach",
      values: '{"far":"5 & 6"}',
      lon: "17.1",
      lat: "48.1",
    });
    const job = await asking(() => backend.gpJob!("M", "j1"));
    expect([job.method, job.url.search]).toEqual(["GET", "?job=j1"]);
  });

  it("sends no point where the task takes none", async () => {
    const run = await asking(() => backend.runGP!("M", "a", "T", {}));
    expect(run.url.searchParams.has("lon")).toBe(false);
    expect(run.url.searchParams.has("lat")).toBe(false);
  });
});
