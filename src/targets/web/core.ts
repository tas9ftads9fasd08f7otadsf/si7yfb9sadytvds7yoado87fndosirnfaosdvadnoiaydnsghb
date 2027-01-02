import { WASI } from "@bjorn3/browser_wasi_shim";
import { CoreNotReady } from "@/backend/types";
import type {
  AddressReading,
  DetailsSheet,
  Device,
  EsriListing,
  LayerOptions,
  MapSwitches,
  OtherLayers,
  Packages,
  Portable,
  RoadSigns,
  ServerLayerPage,
  ServerList,
  ServerPick,
  ShareRole,
} from "@/lib/types";
import { BASE } from "./base";
import type { CoreRow, CoreWrite } from "./records";
import type { StoredForCore } from "./regions/packages";
import type { PictureKind } from "./pictures";

/** 112 A region package the browser holds, as the core is told of it: its files, JSON texts and region's facts. */
export type StoredPackage = StoredForCore;

/** What the style is built for: the theme, the layers hidden and where the pipeline's and the site's files are. */
export interface StyleCatalog {
  /** 110 The site's glyphs, to which the core adds `/{fontstack}/{range}.pbf`; absolute. */
  glyphsBase: string;
  /** 110 The site's base sprite without its extension, as a style's `sprite` names it; absolute. */
  spriteBase: string;
  /** 112 The region packages held in this browser; the core draws from them and names the ones it lacks in `riki:needs`. */
  stored: StoredPackage[];
  theme: "light" | "dark";
  hidden: string[];
  tiles: string;
}

/**
 * 165 What an edit is asked with: the rows, the map, the edit as the query `PeerWebEdit(query:)` reads, or the layers
 * `riki_add_layer` made, and who it is written as.
 */
export interface ApplyAsk {
  rows: CoreRow[];
  id: string;
  styleID: string | null;
  edit?: Record<string, string>;
  layers?: unknown[];
  /** 202 A picture the browser sized, base64; none takes the picture away. */
  picture?: { kind: PictureKind; style?: string; data?: string };
  author: string | null;
}

/** The core's answer to an edit: rows to write and the map as it stands, or a refusal. */
export type Applied =
  | { map: Portable; write: CoreWrite[]; remove?: string[]; history?: CoreWrite | null }
  | { refused: string; status?: number; said?: string };

/** 86 What the browser got when it asked an address the core named. */
export interface Reply {
  url: string;
  /** 0 when the request failed. */
  status: number;
  contentType: string;
  text: string;
}

/** 165 `riki_read_address` has no network: it names the capabilities to fetch, and reads their text when asked again. */
export interface ReadAsk {
  address: string;
  document?: string;
}

/** 165 What it read: added as it is, a document to fetch first, or a service's layers to pick from. */
export type AddressRead =
  /** `probe`, one tile's address, is checked against the host before the layer is added. */
  | { kind: "direct"; probe?: string }
  | { kind: "fetch"; url: string }
  | ({ kind: "layers" } & AddressReading)
  | { refused: string; status?: number; said?: string };

/** 338 One tile the core asked for: its body in base64, and no `status` where the host gave none. */
export interface TileReply {
  z: number;
  x: number;
  y: number;
  status?: number;
  contentType?: string;
  data?: string;
}

/** 338 `riki_read_tiles` has no network: it is asked again with every tile fetched so far. */
export interface TilesAsk {
  address: string;
  /** Where the map looks, `[longitude, latitude]`, for tiles that cover only a part of the world. */
  near?: [number, number];
  answers: TileReply[];
  /** The TileJSON's text, once the core has named it. */
  document?: string;
  /** 411 Add layer's Advanced choice; none is measured from a tile. */
  tileSize?: number;
  /** 411 Asks only which sizes may be named. */
  options?: boolean;
}

/** 338 The next thing to fetch, or the layer the tiles make, which `riki_apply` writes. */
export type TilesRead =
  | { kind: "fetch"; tile: { z: number; x: number; y: number; url: string } }
  | { kind: "document"; url: string }
  | { kind: "layer"; layer: unknown; summary?: string }
  | { kind: "options"; tileSizes: number[] }
  | { refused: string; status?: number; said?: string };

/** 165 A service's ticked layers, read from the capabilities' text. */
export interface AddAsk {
  rows: CoreRow[];
  id: string;
  address: string;
  picks: string[];
  document: string;
}

/** 165 The layers the ticks made that the map took, and the map with them; `riki_apply` writes them. */
export type Added = { layers: unknown[]; map: Portable } | { refused: string; status?: number; said?: string };

/** One line of a map's history, newest first, as the core decodes its row. */
export interface HistoryEntry {
  id: string;
  /** The record name of the map it belongs to. */
  map: string;
  author: string | null;
  origin?: string | null;
  lines: string[];
}

/** 108 Who holds a map, read off its share and member rows by the app's rules (README). */
export interface PeopleRead {
  shared: boolean;
  role: ShareRole;
  people: { id: string; name: string | null; role: ShareRole; hasAccepted: boolean; isYou: boolean }[];
  linkRole: ShareRole | null;
}

/** 346 What `riki_servers` is asked: no action lists the servers. */
export interface ServersAsk {
  rows: CoreRow[];
  action?: "edit" | "duplicate" | "delete" | "add-layer" | "remove-layer";
  server?: string;
  query?: Record<string, string>;
}

/** 346 The servers after a change, and the rows to write and remove, both empty on a list. */
export interface ServersSaid extends ServerList {
  database: "private" | "shared";
  zone: string;
  write: CoreWrite[];
  /** Record names. */
  remove: string[];
}

/** 346 A call the core would not do, in its own words where it has them. */
export interface CoreRefusal {
  refused: string;
  status?: number;
  said?: string;
}

/** The rules of the maps, as `riki-core.wasm` answers them; none of them is written again here. */
export interface Core {
  maps(rows: CoreRow[]): Device;
  map(rows: CoreRow[], id: string): Portable;
  style(rows: CoreRow[], mapID: string, styleID: string | null, catalog: StyleCatalog): unknown;
  apply(ask: ApplyAsk): Applied;
  /** 86 What an address is; see `ReadAsk`. */
  readAddress(ask: ReadAsk): AddressRead;
  /** 165 The layers a service's ticks add; `apply` writes them. */
  addLayer(ask: AddAsk): Added;
  /** 338 A tile address read tile by tile; `CoreNotReady` before rikimaps 3702. */
  readTiles(ask: TilesAsk): TilesRead;
  changes(rows: CoreRow[]): HistoryEntry[];
  /** 108 Who holds the map; `CoreNotReady` while the module has no `riki_people`. */
  people(rows: CoreRow[], mapID: string): PeopleRead | { refused: string; status?: number };
  /** 175 Edit map's and Styles' switches; `CoreNotReady` while the module has no `riki_switches`. */
  switches(rows: CoreRow[], mapID: string): MapSwitches | { refused: string; status?: number };
  /** 176 The map's .mapson as the phone hands it out; `CoreNotReady` before rikimaps 3651. */
  exportMap(rows: CoreRow[], mapID: string): MapsonFile | { refused: string; status?: number };
  /** 198 Edit map's Duplicate as new rows; `CoreNotReady` before rikimaps 3671. */
  duplicate(rows: CoreRow[], mapID: string): Made | { refused: string; status?: number; said?: string };
  /** 205 Edit map's Esri services, times in `timeZone`; `CoreNotReady` before rikimaps 3689. */
  esriServices(
    rows: CoreRow[],
    mapID: string,
    timeZone: string,
  ): EsriListing | { refused: string; status?: number; said?: string };
  /** 207 Edit layer's options, told the header values the browser opened; `CoreNotReady` before rikimaps 3774. */
  layerOptions(
    rows: CoreRow[],
    mapID: string,
    keys: Record<string, Record<string, string>>,
  ): LayerOptions | { refused: string; status?: number; said?: string };
  /** 207 The traffic signs' key, read from the road packages the browser holds (rikimaps 3700). */
  roadSigns(ask: RoadSignsCoreAsk): RoadSigns | { refused: string; status?: number; said?: string };
  /** 204 Add layer's Riki packages, `pieces` those the browser holds; `CoreNotReady` before rikimaps 3684. */
  packages(
    rows: CoreRow[],
    mapID: string,
    pieces: string[],
  ): Packages | { refused: string; status?: number; said?: string };
  /** 203 Add layer's From your maps: the other maps' layers to tick; `CoreNotReady` before rikimaps 3685. */
  otherLayers(rows: CoreRow[], mapID: string): OtherLayers | { refused: string; status?: number; said?: string };
  /** 203 The ticked layers copied for the map, which `apply` then adds. */
  copyLayers(
    rows: CoreRow[],
    mapID: string,
    layers: string[],
  ): { layers: unknown[] } | { refused: string; status?: number; said?: string };
  /** 201 The Maps list arranged, `shelf` as the phone's `/shelf` query; `CoreNotReady` before rikimaps 3675. */
  shelve(rows: CoreRow[], shelf: Record<string, string>): Shelved | { refused: string; status?: number; said?: string };
  /** 200 The Maps sheet's Delete, the name as typed; `CoreNotReady` before rikimaps 3678. */
  deleteMap(
    rows: CoreRow[],
    mapID: string,
    name: string,
  ): Deleted | { refused: string; status?: number; said?: string };
  /** 199 New map's blank map as new rows; `CoreNotReady` before rikimaps 3679. */
  newMap(rows: CoreRow[], name: string): Made | { refused: string; status?: number; said?: string };
  /** 199 A .mapson file's maps as new rows; `CoreNotReady` before rikimaps 3680. */
  importMap(
    rows: CoreRow[],
    text: string,
    allowUnsigned: boolean,
  ): Imported | { refused: string; status?: number; said?: string };
  /** 234 A drawn feature's sheet, null where nothing is laid out; none before maps-core 35. */
  details(
    rows: CoreRow[],
    mapID: string,
    layer: string,
    values: Record<string, string>,
  ): DetailsSheet | null | { refused: string; status?: number; said?: string };
  /** 346 False in a module from before maps-core 565, whose calls below throw `CoreNotReady`. */
  hasServers: boolean;
  /** 346 The saved servers, listed or changed. */
  servers(ask: ServersAsk): ServersSaid | CoreRefusal;
  /** 346 One server's layer and the maps that took it. */
  serverLayer(rows: CoreRow[], server: string, layer: string, service?: string): ServerLayerPage | CoreRefusal;
  /** 346 The ticked server layers made for the map, which `apply` then adds. */
  serverLayers(rows: CoreRow[], mapID: string, picks: ServerPick[]): { layers: unknown[] } | CoreRefusal;
  /** 346 One server, or all, as a .servson without header values. */
  serverFile(rows: CoreRow[], server?: string): MapsonFile | CoreRefusal;
  /** 346 A .servson's servers the account lacks, as `servers` answers. */
  importServers(rows: CoreRow[], text: string): ServersSaid | CoreRefusal;
}

/** 201 The rows an arrangement changes, and the list as it stands after. */
export interface Shelved {
  write: CoreWrite[];
  catalog: Device;
}

/** 200 What a deleted map takes with it: records in one zone, or private zones whole. */
export interface Deleted {
  reach: "onlyYou" | "everyone" | "yourList";
  database: "private" | "shared";
  zone: string;
  remove: string[];
  removeZones: string[];
}

/** 199 A file's maps the core made, in the file's order, and hosts whose keys the file held. */
export interface Imported extends Omit<Made, "map"> {
  maps: { id: string; name: string }[];
  leftHosts: string[];
}

/** 207 What the signs' key is read for: the packages held, the country picked or under the view, a search. */
export interface RoadSignsCoreAsk {
  stored: StoredPackage[];
  country?: string;
  near?: string;
  q?: string;
  languages: string[];
}

/** 198 A map of the person's own the core made: its new rows, the zone they go to, and the map. */
export interface Made {
  database: "private" | "shared";
  zone: string;
  write: CoreWrite[];
  map: Portable;
}

/** 176 A .mapson file's name and text, as `riki_export` answers them. */
export interface MapsonFile {
  name: string;
  text: string;
}

/** The release asset is not in the site yet; the site cannot read a map without it. */
export class CoreMissing extends Error {
  constructor(address: string) {
    super(`riki-core.wasm is not at ${address}: the site is packed without RikiCore's release`);
  }
}

/** What the module exports: JSON in a buffer from `riki_alloc`, a length-prefixed JSON buffer back. */
export interface CoreExports {
  memory: WebAssembly.Memory;
  riki_alloc(length: number): number;
  riki_free(pointer: number, length: number): void;
  riki_maps(pointer: number, length: number): number;
  riki_map(pointer: number, length: number): number;
  riki_apply(pointer: number, length: number): number;
  riki_style(pointer: number, length: number): number;
  riki_changes(pointer: number, length: number): number;
  riki_read_address(pointer: number, length: number): number;
  riki_add_layer(pointer: number, length: number): number;
  /** 108 In modules from rikimaps 3560 on; an older one has none and says not ready. */
  riki_people?(pointer: number, length: number): number;
  /** 175 In modules from rikimaps 3650 on (ABI 0.6.0). */
  riki_switches?(pointer: number, length: number): number;
  /** 176 In modules from rikimaps 3651 on (ABI 0.7.0). */
  riki_export?(pointer: number, length: number): number;
  /** 198 In modules from rikimaps 3671 on. */
  riki_duplicate?(pointer: number, length: number): number;
  /** 205 In modules from rikimaps 3689 on. */
  riki_esri_services?(pointer: number, length: number): number;
  /** 207 In modules from rikimaps 3700 on. */
  riki_road_signs?(pointer: number, length: number): number;
  /** 338 In modules from rikimaps 3702 on. */
  riki_read_tiles?(pointer: number, length: number): number;
  /** 207 In modules from rikimaps 3774 on. */
  riki_layer_options?(pointer: number, length: number): number;
  /** 204 In modules from rikimaps 3684 on. */
  riki_packages?(pointer: number, length: number): number;
  /** 203 In modules from rikimaps 3685 on. */
  riki_copies?(pointer: number, length: number): number;
  /** 201 In modules from rikimaps 3675 on. */
  riki_shelve?(pointer: number, length: number): number;
  /** 200 In modules from rikimaps 3678 on. */
  riki_delete?(pointer: number, length: number): number;
  /** 199 In modules from rikimaps 3679 on. */
  riki_new_map?(pointer: number, length: number): number;
  /** 199 In modules from rikimaps 3680 on. */
  riki_import?(pointer: number, length: number): number;
  /** 234 In modules from maps-core 35 on (ABI 0.21.0). */
  riki_details?(pointer: number, length: number): number;
  /** 346 These four are in modules from maps-core 565 on. */
  riki_servers?(pointer: number, length: number): number;
  riki_server_layer?(pointer: number, length: number): number;
  riki_server_layers?(pointer: number, length: number): number;
  riki_server_file?(pointer: number, length: number): number;
}

type Call =
  | "riki_maps"
  | "riki_map"
  | "riki_apply"
  | "riki_style"
  | "riki_changes"
  | "riki_read_address"
  | "riki_add_layer"
  | "riki_people"
  | "riki_switches"
  | "riki_export"
  | "riki_duplicate"
  | "riki_esri_services"
  | "riki_road_signs"
  | "riki_read_tiles"
  | "riki_layer_options"
  | "riki_packages"
  | "riki_copies"
  | "riki_shelve"
  | "riki_delete"
  | "riki_new_map"
  | "riki_import"
  | "riki_details"
  | "riki_servers"
  | "riki_server_layer"
  | "riki_server_layers"
  | "riki_server_file";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** One call: the request written into the module, the answer read out and both buffers freed. */
export function callJSON<T>(exports: CoreExports, call: Call, request: unknown): T {
  const run = exports[call];
  if (!run) throw new CoreNotReady(`riki-core.wasm has no ${call} yet`);
  const bytes = encoder.encode(JSON.stringify(request));
  const input = exports.riki_alloc(bytes.length);
  new Uint8Array(exports.memory.buffer, input, bytes.length).set(bytes);
  const output = run(input, bytes.length);
  exports.riki_free(input, bytes.length);
  const length = new DataView(exports.memory.buffer).getUint32(output, true);
  const text = decoder.decode(new Uint8Array(exports.memory.buffer, output + 4, length));
  exports.riki_free(output, length + 4);
  const answer = JSON.parse(text) as T;
  // While the rules are still moving into the module, a call it cannot answer yet says so by this word.
  if ((answer as { refused?: unknown } | null)?.refused === "coreNotReady")
    throw new CoreNotReady(`riki-core.wasm cannot answer ${call} yet`);
  return answer;
}

/** 157 The core holds no such map; thrown, as the phone's 404 is, so the page opens nothing to edit. */
export class NoSuchMap extends Error {
  constructor(readonly id: string) {
    super(`The rows hold no map ${id}`);
  }
}

/** The core's functions behind `Core`. */
export function coreOf(exports: CoreExports): Core {
  return {
    maps: (rows) => callJSON(exports, "riki_maps", { rows }),
    map: (rows, id) => {
      const answer = callJSON<Portable | { refused: string }>(exports, "riki_map", { rows, id });
      if ("refused" in answer) throw new NoSuchMap(id);
      return answer;
    },
    style: (rows, mapID, styleID, catalog) => callJSON(exports, "riki_style", { rows, id: mapID, styleID, catalog }),
    apply: (ask) => callJSON(exports, "riki_apply", ask),
    readAddress: (ask) => callJSON(exports, "riki_read_address", ask),
    addLayer: (ask) => callJSON(exports, "riki_add_layer", ask),
    readTiles: (ask) => callJSON(exports, "riki_read_tiles", ask),
    changes: (rows) => callJSON(exports, "riki_changes", { rows }),
    people: (rows, mapID) => callJSON(exports, "riki_people", { rows, id: mapID }),
    switches: (rows, mapID) => callJSON(exports, "riki_switches", { rows, id: mapID }),
    exportMap: (rows, mapID) => callJSON(exports, "riki_export", { rows, id: mapID }),
    duplicate: (rows, mapID) => callJSON(exports, "riki_duplicate", { rows, id: mapID }),
    esriServices: (rows, mapID, timeZone) => callJSON(exports, "riki_esri_services", { rows, id: mapID, timeZone }),
    layerOptions: (rows, mapID, keys) => callJSON(exports, "riki_layer_options", { rows, id: mapID, keys }),
    roadSigns: (ask) => callJSON(exports, "riki_road_signs", ask),
    packages: (rows, mapID, pieces) => callJSON(exports, "riki_packages", { rows, id: mapID, pieces }),
    otherLayers: (rows, mapID) => callJSON(exports, "riki_copies", { rows, id: mapID }),
    copyLayers: (rows, mapID, layers) => callJSON(exports, "riki_copies", { rows, id: mapID, layers }),
    shelve: (rows, shelf) => callJSON(exports, "riki_shelve", { rows, shelf }),
    deleteMap: (rows, mapID, name) => callJSON(exports, "riki_delete", { rows, id: mapID, name }),
    newMap: (rows, name) => callJSON(exports, "riki_new_map", { rows, name }),
    importMap: (rows, text, allowUnsigned) => callJSON(exports, "riki_import", { rows, text, allowUnsigned }),
    details: (rows, mapID, layer, values) => callJSON(exports, "riki_details", { rows, id: mapID, layer, values }),
    hasServers: typeof exports.riki_servers === "function",
    servers: (ask) => callJSON(exports, "riki_servers", ask),
    serverLayer: (rows, server, layer, service) =>
      callJSON(exports, "riki_server_layer", { rows, server, layer, service }),
    serverLayers: (rows, mapID, picks) => callJSON(exports, "riki_server_layers", { rows, id: mapID, picks }),
    serverFile: (rows, server) => callJSON(exports, "riki_server_file", { rows, server }),
    importServers: (rows, text) => callJSON(exports, "riki_server_file", { rows, text }),
  };
}

/** 155 Foundation's `UserDefaults` traps in the module when it is given no `argv[0]`. */
export const CORE_ARGS = ["riki-core"];

let loaded: Promise<Core> | null = null;

/** 137 The answer's bytes, told piece by piece as they arrive; a server may not say the size. */
async function bytesOf(answer: Response, onBytes?: (done: number, total: number | null) => void): Promise<ArrayBuffer> {
  const reader = onBytes ? answer.body?.getReader() : undefined;
  if (!reader) return answer.arrayBuffer();
  const total = Number(answer.headers.get("content-length")) || null;
  const pieces: Uint8Array[] = [];
  let done = 0;
  onBytes?.(0, total);
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    pieces.push(read.value);
    done += read.value.byteLength;
    onBytes?.(done, total);
  }
  onBytes?.(done, done);
  const whole = new Uint8Array(done);
  let at = 0;
  for (const piece of pieces) {
    whole.set(piece, at);
    at += piece.byteLength;
  }
  return whole.buffer;
}

/** Instantiates `riki-core.wasm` once, with the WASI shim the Swift runtime asks for. */
export function loadCore(
  fetcher: typeof fetch = fetch,
  base = BASE,
  onBytes?: (done: number, total: number | null) => void,
): Promise<Core> {
  loaded ??= (async () => {
    const address = `${base}/riki-core.wasm`;
    const answer = await fetcher(address);
    if (!answer.ok) throw new CoreMissing(address);
    const wasi = new WASI(CORE_ARGS, [], []);
    const { instance } = await WebAssembly.instantiate(await bytesOf(answer, onBytes), {
      wasi_snapshot_preview1: wasi.wasiImport as unknown as WebAssembly.ModuleImports,
    });
    const exports = instance.exports as unknown as CoreExports & { _initialize?: () => void };
    if (exports._initialize) wasi.initialize(instance as unknown as Parameters<WASI["initialize"]>[0]);
    return coreOf(exports);
  })();
  loaded.catch(() => {
    loaded = null;
  });
  return loaded;
}

export function forgetCore() {
  loaded = null;
}
