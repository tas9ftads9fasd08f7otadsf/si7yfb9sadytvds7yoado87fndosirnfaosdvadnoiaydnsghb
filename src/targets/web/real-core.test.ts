import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { WASI } from "@bjorn3/browser_wasi_shim";
import { describe, expect, it } from "vitest";
import recorded from "../../../e2e/fixtures/recorded-records.json";
import { CoreNotReady } from "@/backend/types";
import type { CKRecord } from "./cloud";
import { CORE_ARGS, NoSuchMap, coreOf, type CoreExports, type TilesAsk } from "./core";
import { SHARE_TYPE, rowOf, shareRowOf, type CoreRow } from "./records";

/** 159 The module `RIKI_CORE_WASM` names, which must be there, else the one `npm run build:core` made, if any. */
const ASKED = process.env.RIKI_CORE_WASM;
const MODULE = ASKED ?? path.join(__dirname, "../../../dist/riki-core/riki-core.wasm");

const TATRAS = "6F1E2A10-0000-4000-8000-000000000001";
const BESKYDY = "6F1E2A10-0000-4000-8000-000000000003";
const DOPRAVA = "6F1E2A10-0000-4000-8000-000000000002";

async function realCore() {
  const wasi = new WASI(CORE_ARGS, [], []);
  const { instance } = await WebAssembly.instantiate(readFileSync(MODULE), {
    wasi_snapshot_preview1: wasi.wasiImport as unknown as WebAssembly.ModuleImports,
  });
  wasi.initialize(instance as unknown as Parameters<WASI["initialize"]>[0]);
  const exports = instance.exports as unknown as CoreExports;
  return {
    core: coreOf(exports),
    hasPeople: typeof exports.riki_people === "function",
    hasSwitches: typeof exports.riki_switches === "function",
    hasExport: typeof exports.riki_export === "function",
    hasServers: typeof exports.riki_servers === "function",
  };
}

/** The rows as the site reads them from CloudKit: `rowOf` for the mirror's records, `shareRowOf` for a share. */
async function rows(): Promise<CoreRow[]> {
  const read = recorded.zones.map(async ({ database, zone, records, ...rest }) => {
    const where = {
      database: database as CoreRow["database"],
      zone,
      ...("owner" in rest ? { owner: rest.owner } : {}),
    };
    return Promise.all(
      (records as unknown as CKRecord[]).map((record) =>
        record.recordType === SHARE_TYPE ? shareRowOf(record, where) : rowOf(record, where),
      ),
    );
  });
  return (await Promise.all(read)).flat();
}

// 159 the browser specs stand in for the core, so its contract with the site had no test of the real module
describe.skipIf(!ASKED && !existsSync(MODULE))("the real riki-core.wasm on records the app writes", () => {
  // 404 VWS-008C the module takes a view's preview within 480 by 320, and takes it away again
  it("writes a view's preview into the map, refuses one too wide and removes it", async () => {
    const { core } = await realCore();
    const read = await rows();
    const style = core.map(read, TATRAS).styles![0]!.id;
    const png = (width: number, height: number) => {
      const header = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
      const size = new Uint8Array(13);
      new DataView(size.buffer).setUint32(0, width);
      new DataView(size.buffer).setUint32(4, height);
      size.set([8, 2], 8);
      return btoa(String.fromCharCode(...header, ...size));
    };
    const ask = (data?: string) =>
      core.apply({
        rows: read,
        id: TATRAS,
        styleID: null,
        picture: { kind: "viewPreview", style, ...(data ? { data } : {}) },
        author: "Eva",
      });
    const set = ask(png(480, 320));
    if ("refused" in set) throw new Error(set.refused);
    expect(set.map.styles![0]!.previewPicture).toBe(png(480, 320));
    expect(JSON.stringify(set.write)).toContain("previewPicture");
    expect(ask(png(481, 320))).toMatchObject({ refused: "badPicture" });
    const removed = ask();
    if ("refused" in removed) throw new Error(removed.refused);
    expect(removed.map.styles![0]!.previewPicture ?? null).toBeNull();
  });

  // 408 the site's module trapped counting a layer's Details blocks, which ICU data would format
  it.each([TATRAS, BESKYDY, DOPRAVA])("lists every layer's options of %s", async (id) => {
    const { core } = await realCore();
    const listing = core.layerOptions(await rows(), id, {}) as unknown as { layers: unknown[] };
    expect(listing.layers.length).toBeGreaterThan(0);
  });

  it("lists every map with a payload in rank order, with its layers top first and whose it is", async () => {
    const { core } = await realCore();
    const device = core.maps(await rows());
    expect(device.maps.map((each) => [each.id, each.name, each.role])).toEqual([
      [BESKYDY, "Beskydy", "own"],
      [TATRAS, "High Tatras", "own"],
      [DOPRAVA, "Doprava", "view"],
    ]);
    const tatras = device.maps.find((each) => each.id === TATRAS);
    expect(tatras?.layers.map((each) => each.name)).toEqual(["Trails", "Roads"]);
    expect(tatras?.styles).toEqual(["Summer"]);
  });

  it("opens a map by its id in any case, and throws NoSuchMap for one the rows lack", async () => {
    const { core } = await realCore();
    const read = await rows();
    const tatras = core.map(read, TATRAS.toLowerCase());
    expect(tatras.name).toBe("High Tatras");
    expect(tatras.stack?.map((each) => each.name)).toEqual(["Roads", "Trails"]);
    expect(tatras.styles?.map((each) => each.name)).toEqual(["Summer"]);
    expect(() => core.map(read, "nothing")).toThrow(NoSuchMap);
  });

  it("reads the history's lines with their author and where they were made", async () => {
    const { core } = await realCore();
    expect(core.changes(await rows())).toEqual([
      { id: "change-1", map: "own-tatras", author: "Eva", origin: "web", lines: ["Trails added"] },
    ]);
  });

  it("reads who holds a map by the app's roles, or says not ready in a module from before rikimaps 3560", async () => {
    const { core, hasPeople } = await realCore();
    const read = await rows();
    if (!hasPeople) {
      expect(() => core.people(read, BESKYDY)).toThrow(CoreNotReady);
      return;
    }
    expect(core.people(read, BESKYDY)).toEqual({
      shared: true,
      role: "owner",
      linkRole: "reader",
      people: [
        { id: "_me", name: "Riki Tester", role: "owner", hasAccepted: true, isYou: true },
        { id: "_jana", name: "Jana", role: "admin", hasAccepted: true, isYou: false },
        {
          id: "invite:email:marek@example.com",
          name: "marek@example.com",
          role: "editor",
          hasAccepted: false,
          isYou: false,
        },
        { id: "_petr", name: "petr@example.com", role: "reader", hasAccepted: false, isYou: false },
      ],
    });
    expect(core.people(read, DOPRAVA)).toMatchObject({
      shared: true,
      role: "reader",
      linkRole: null,
      people: [
        { id: "_friki", role: "owner" },
        { id: "_me", role: "reader", isYou: true },
      ],
    });
  });

  // 175 riki_switches: an own map's switches are its own; a view role's map's are the owner's
  it("reads a map's switches by its role, or says not ready in a module from before rikimaps 3650", async () => {
    const { core, hasSwitches } = await realCore();
    const read = await rows();
    if (!hasSwitches) {
      expect(() => core.switches(read, TATRAS)).toThrow(CoreNotReady);
      return;
    }
    expect(core.switches(read, TATRAS)).toMatchObject({
      ownsSettings: true,
      picker: true,
      removedStyles: 0,
      legendEverywhere: true,
      worldEverywhere: true,
    });
    expect(core.switches(read, DOPRAVA)).toMatchObject({ ownsSettings: false });
    expect(core.switches(read, "nothing")).toMatchObject({ refused: "noSuchMap" });
  });

  // 338 bug: a tile address went to riki_add_layer, which refused it as badRows, so none was ever added
  it("reads a tile address by the tiles it names and adds the layer they make", async () => {
    const { core } = await realCore();
    const read = await rows();
    const address = "https://tiles.example/{z}/{x}/{y}.png";
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const ask: TilesAsk = { address, near: [20.1, 49.2], answers: [] };
    let answer = core.readTiles(ask);
    for (let asked = 0; asked < 40 && "kind" in answer && answer.kind === "fetch"; asked += 1) {
      const { url, ...tile } = answer.tile;
      expect(url).toBe(`https://tiles.example/${tile.z}/${tile.x}/${tile.y}.png`);
      ask.answers.push(tile.z <= 16 ? { ...tile, status: 200, contentType: "image/png", data: png } : tile);
      answer = core.readTiles(ask);
    }
    expect(answer).toMatchObject({ kind: "layer", layer: { source: { url: { template: address, maxZoom: 16 } } } });
    const layer = (answer as { layer: unknown }).layer;
    const added = core.apply({ rows: read, id: TATRAS, styleID: null, layers: [layer], author: "Eva" });
    if ("refused" in added) throw new Error(`riki_apply refused ${added.refused}`);
    expect(added.map.stack?.map((each) => each.name)).toContain("tiles.example");
    expect(added.history).toBeTruthy();
  });

  // 338
  // 411 the page shows the sizes the core names, so a core that stops naming them hides the choice
  it("names the tile sizes an address may take", async () => {
    const { core } = await realCore();
    expect(core.readTiles({ address: "", options: true, answers: [] })).toEqual({
      kind: "options",
      tileSizes: [256, 512],
    });
  });

  it("names a TileJSON to fetch, and refuses a host that gives nothing and a PMTiles archive", async () => {
    const { core } = await realCore();
    const url = "https://tiles.example/tiles.json";
    expect(core.readTiles({ address: url, answers: [] })).toEqual({ kind: "document", url });
    const document = JSON.stringify({ tilejson: "3.0.0", name: "Hills", tiles: ["https://t.example/{z}/{x}/{y}.png"] });
    expect(core.readTiles({ address: url, answers: [], document })).toMatchObject({
      kind: "layer",
      layer: { name: "Hills" },
    });
    const silent: TilesAsk = { address: "https://tiles.example/{z}/{x}/{y}.png", near: [20, 49], answers: [] };
    for (let answer = core.readTiles(silent); "kind" in answer && answer.kind === "fetch";) {
      const { url: _, ...tile } = answer.tile;
      silent.answers.push(tile);
      answer = core.readTiles(silent);
    }
    expect(core.readTiles(silent)).toMatchObject({ refused: "unreadable", status: 409 });
    expect(core.readTiles({ address: "https://tiles.example/a.pmtiles", answers: [] })).toMatchObject({
      refused: "archive",
    });
  });

  // 176 riki_export: the file is the map the rows hold, signed and in the schema it names
  it("writes a map's .mapson under its name, or says not ready in a module from before rikimaps 3651", async () => {
    const { core, hasExport } = await realCore();
    const read = await rows();
    if (!hasExport) {
      expect(() => core.exportMap(read, TATRAS)).toThrow(CoreNotReady);
      return;
    }
    const name = core.map(read, TATRAS).name;
    const file = core.exportMap(read, TATRAS);
    if ("refused" in file) throw new Error(`riki_export refused ${file.refused}`);
    expect(file.name).toBe(`${name.replaceAll("/", "-").trim()}.mapson`);
    const mapson = JSON.parse(file.text) as Record<string, unknown>;
    expect(mapson).toMatchObject({ name, _schemaVersion: 1 });
    expect(String(mapson.$schema)).toMatch(/mapson\.schema\.json$/);
    expect(String(mapson._signature)).toMatch(/^[A-Za-z0-9+/]{43}=$/);
    expect(core.exportMap(read, "nothing")).toMatchObject({ refused: "noSuchMap", status: 404 });
  });

  // 346 maps-core 565's server calls over rows as the site reads them
  it("lists, imports, changes and exports servers, or says not ready in a module from before maps-core 565", async () => {
    const { core, hasServers } = await realCore();
    const read = await rows();
    if (!hasServers) {
      expect(core.hasServers).toBe(false);
      expect(() => core.servers({ rows: read })).toThrow(CoreNotReady);
      return;
    }
    const listed = core.servers({ rows: read });
    expect(listed).toMatchObject({ database: "private", write: [], remove: [] });
    // A server as `MapServer` decodes it: every field without an optional is named.
    const hills = {
      id: "6F1E2A10-0000-4000-8000-0000000000AA",
      name: "Hills",
      kind: "tiles",
      url: "https://tiles.example/{z}/{x}/{y}.png",
      headerNames: [],
      symbol: "server.rack",
      format: "raster",
      maxZoom: 16,
      attribution: "",
      allowsOffline: true,
      layers: [],
      facts: [],
      addedAt: 1789000000,
    };
    const text = JSON.stringify({ _dates: "unix", _schemaVersion: 1, servers: [hills] });
    const imported = core.importServers(read, text);
    if ("refused" in imported) throw new Error(`riki_server_file refused ${imported.refused} ${imported.said}`);
    expect(imported.write.map((each) => each.entity)).toEqual(["ServerRecord"]);
    const { database, zone } = imported;
    const held: CoreRow[] = [...read, ...imported.write.map((each) => ({ ...each, database, zone, tag: "t1" }))];
    const id = imported.servers.find((each) => each.name === "Hills")!.id;
    const edited = core.servers({ rows: held, action: "edit", server: id, query: { name: "Peaks" } });
    expect(edited).toMatchObject({ write: [{ entity: "ServerRecord" }], remove: [] });
    const gone = core.servers({ rows: held, action: "delete", server: id });
    expect(gone).toMatchObject({ remove: [imported.write[0]!.id] });
    expect(core.servers({ rows: read, action: "delete", server: id })).toMatchObject({ refused: "noSuchServer" });
    // The server's one layer, its page and its way into a map; `layers: []` is a tile server's own address.
    const grown = core.servers({
      rows: held,
      action: "add-layer",
      server: id,
      query: { name: "Sat", address: "https://tiles.example/sat/{z}/{x}/{y}.png" },
    });
    if ("refused" in grown) throw new Error(`add-layer refused ${grown.refused} ${grown.said}`);
    const layered = held.map((row) => ({
      ...row,
      fields: { ...row.fields, ...grown.write.find((each) => each.id === row.id)?.fields },
    }));
    const listedRow = grown.servers.find((each) => each.id === id)!.rows.at(-1)!;
    const layer = String(listedRow.pick!.layer);
    expect(core.serverLayer(layered, id, layer)).toMatchObject({ serverName: "Hills" });
    const taken = core.serverLayers(layered, TATRAS, [listedRow.pick!]);
    if ("refused" in taken) throw new Error(`riki_server_layers refused ${taken.refused} ${taken.said}`);
    const added = core.apply({ rows: layered, id: TATRAS, styleID: null, layers: taken.layers, author: "Eva" });
    if ("refused" in added) throw new Error(`riki_apply refused ${added.refused}`);
    expect(added.history).toBeTruthy();
    expect(core.serverLayers(layered, "nothing", [])).toMatchObject({ refused: "noSuchMap" });
    // 406 every layer at once: the whole tileset first, then the one typed in
    const every = grown.servers.find((each) => each.id === id)!.every;
    expect(every).toEqual([{ layers: ["", layer] }]);
    const picks = every![0]!.layers.map((each) => ({ server: id, layer: each }));
    const all = core.serverLayers(layered, TATRAS, picks);
    if ("refused" in all) throw new Error(`riki_server_layers refused ${all.refused} ${all.said}`);
    expect(all.layers).toHaveLength(2);
    // 406 what the site shows of a credit, and that iCloud's choice stays the phone's to say
    const credit = { holder: "Example Maps", license: "CC BY 4.0" };
    const credited = core.servers({
      rows: held,
      action: "edit",
      server: id,
      query: { credit: JSON.stringify(credit) },
    });
    if ("refused" in credited) throw new Error(`the credit was refused ${credited.refused}`);
    const shown = credited.servers.find((each) => each.id === id)!;
    expect(shown.credit).toMatchObject(credit);
    expect(shown.iCloud).toBeUndefined();
    const trimmed = core.servers({ rows: layered, action: "remove-layer", server: id, query: { layer } });
    expect(trimmed).toMatchObject({ write: [{ entity: "ServerRecord" }] });
    const file = core.serverFile(held, id);
    if ("refused" in file) throw new Error(`riki_server_file refused ${file.refused}`);
    expect(file.text).toContain("Hills");
    expect(core.importServers(read, "not a list")).toMatchObject({ refused: "notServers" });
  });

  // 195 the module anyone can download spelled out the app's field names (rikimaps 3731)
  it("names none of the app's fields that only Swift's reflection would carry", () => {
    const text = readFileSync(MODULE).toString("latin1");
    expect(["blockedReason", "buttonToActions", "aerialWinterMaxzoom"].filter((field) => text.includes(field))).toEqual(
      [],
    );
  });
});
