import type { Answer, Backend, PairStarted, Saved } from "@/backend/types";
import { queryOf, shelfQueryOf } from "@/lib/edit";
import { peoplePathOf, peopleQueryOf } from "@/lib/people";
import type {
  APIAsk,
  APIRead,
  DetailsSheet,
  EsriChange,
  OfflineAsk,
  PhonePlace,
  Portable,
  SavedImportAsk,
  SessionAnswer,
  StationChartsOffer,
} from "@/lib/types";
import { EDIT_CHECK, PAIR, ROOT, SESSION, WORDS_PATH, readJSON, readJSONIfAny, savedName } from "./phone";

let token: () => string | null = () => null;

async function answered<T>(answer: Response, read: (answer: Response) => Promise<T>): Promise<Answer<T>> {
  if (!answer.ok) return { ok: false, status: answer.status, said: await answer.text() };
  return { ok: true, value: await read(answer) };
}

/** 418 A read the key widens, asked again if the key changed while it was out. */
async function keyed<T>(ask: (headers?: Record<string, string>) => Promise<T>): Promise<T> {
  for (;;) {
    const key = token();
    const answer = await ask(key ? { Authorization: `Bearer ${key}` } : undefined);
    if (token() === key) return answer;
  }
}

const stationChartsPath = (mapID: string, offer: StationChartsOffer, asked: Record<string, string>) =>
  `${ROOT}/maps/${mapID}/station-charts?${new URLSearchParams({ layer: offer.layer, station: offer.station, ...asked })}`;

const json = <T>(answer: Response) => answer.json() as Promise<T>;

/** A call that may change something carries the token the password was traded for. */
async function editing<T>(
  path: string,
  method = "POST",
  body?: BodyInit,
  read: (answer: Response) => Promise<T> = json<T>,
  more: Record<string, string> = {},
): Promise<Answer<T>> {
  // Without a token the phone can only refuse, and Chrome logs every refusal as an error.
  if (!token()) return { ok: false, status: 401, said: "" };
  const answer = await fetch(path, {
    method,
    body,
    cache: "no-store",
    headers: { ...more, Authorization: `Bearer ${token()}` },
  });
  return answered(answer, read);
}

/** 308 One of the Saved tab's edits: a JSON body to a path under `saved`, the phone answering what changed. */
const savedPost = <T>(path: string, body?: object) =>
  editing<T>(`${ROOT}/saved${path}`, "POST", body ? JSON.stringify(body) : undefined, undefined, {
    "Content-Type": "application/json",
  });

/** 318 The file as the body, what to do with it in the query, as the phone's import reads it. */
const savedImporting = <T>(ask: SavedImportAsk, preview: boolean) =>
  editing<T>(
    `${ROOT}/saved/import?${new URLSearchParams({
      file: ask.file.name,
      into: ask.into,
      ...(ask.folderName?.trim() ? { folderName: ask.folderName.trim() } : {}),
      ...(ask.keepFolders ? { keepFolders: "1" } : {}),
      ...(preview ? { preview: "1" } : {}),
    })}`,
    "POST",
    ask.file,
    undefined,
    { "Content-Type": "application/octet-stream" },
  );

const saved = async (answer: Response): Promise<Saved> => ({
  blob: await answer.blob(),
  name: savedName(answer.headers.get("Content-Disposition") ?? ""),
});

/** 3397 What `PeerWebAPIForm` reads off the query; the cookie itself goes in a header, never the address. */
export function apiAskQuery(ask: APIAsk = {}): Record<string, string> {
  const query: Record<string, string> = {};
  if (ask.cookies?.isOn) query.cookies = JSON.stringify(ask.cookies);
  if (ask.tint) query.tint = ask.tint;
  if (ask.ops) {
    query.layout = "1";
    query.ops = JSON.stringify(ask.ops);
  }
  return query;
}

const COOKIE_HEADER = "X-Riki-Cookie";

const cookieHeader = (ask: APIAsk = {}): Record<string, string> =>
  ask.cookie?.trim() ? { [COOKIE_HEADER]: ask.cookie.trim() } : {};

/** 67 A service's change as `PeerWebEsriServices.asked` reads it. */
export function esriQueryOf(serviceID: string, asked: EsriChange): Record<string, string> {
  switch (asked.kind) {
    case "add":
      return { service: serviceID, add: String(asked.layer) };
    case "remove":
      return { service: serviceID, remove: String(asked.layer) };
    case "read":
      return { service: serviceID, read: "1" };
    case "forget":
      return { service: serviceID, forget: "1" };
  }
}

/** 57 An area, a zoom and the ticked layers as `PeerWebOffline.Asked` reads them. */
export function offlineQueryOf(ask: OfflineAsk): Record<string, string> {
  const query: Record<string, string> = { box: ask.box.join(",") };
  if (ask.chosen) query.chosen = "1";
  if (ask.zoom != null) query.zoom = String(ask.zoom);
  if (ask.layers) query.layers = ask.layers.join(",");
  // A metre is enough for a tile, and keeps the address short.
  if (ask.outline) query.outline = ask.outline.map((place) => place.map((each) => each.toFixed(5)).join(",")).join(",");
  return query;
}

/** 260 `/assets` of a layer, or one picture's path under it, the layer in the query. */
export function assetsPath(
  mapID: string,
  layerID: string,
  more: Record<string, string> = {},
  name?: string,
  tail?: "rename" | "file",
): string {
  const base = `${ROOT}/maps/${mapID}/assets${name ? `/${encodeURIComponent(name)}` : ""}${tail ? `/${tail}` : ""}`;
  return `${base}?${new URLSearchParams({ layer: layerID, ...more })}`;
}

/** The phone sharing these maps, asked over `/riki/v1` as Nearby sharing answers. */
export const backend: Backend = {
  target: "phone",
  offers: () => true,

  words: () => readJSON(WORDS_PATH),

  async session() {
    const answer = await fetch(SESSION, { cache: "no-store" });
    // A phone from before guests lets every browser in.
    if (answer.status === 404) return { ok: true, value: { standing: "admitted", viewers: null } as SessionAnswer };
    return answered(answer, json<SessionAnswer>);
  },

  askToJoin: async () =>
    answered(await fetch(`${SESSION}/ask`, { method: "POST", cache: "no-store" }), json<SessionAnswer>),

  unlock: async (key) =>
    answered(
      await fetch(EDIT_CHECK, { method: "POST", cache: "no-store", headers: { "X-Riki-Edit": key } }),
      json<{ token: string }>,
    ),

  pair: async () => answered(await fetch(PAIR, { method: "POST", cache: "no-store" }), json<PairStarted>),

  pairState: async (id) =>
    answered(await fetch(`${PAIR}/${id}`, { cache: "no-store" }), json<{ waiting: true } | { token: string }>),

  pairPicture: (id) => `${PAIR}/${id}.png`,

  useToken(get) {
    token = get;
  },

  // 76 The phone is asked again on its heartbeat.
  onChanged: () => () => {},

  maps: () => keyed((headers) => readJSON(`${ROOT}/device`, headers)),
  map: (id) => keyed((headers) => readJSON(`${ROOT}/maps/${id}`, headers)),

  async style(ask) {
    const query = new URLSearchParams({
      theme: ask.theme,
      tiles: ask.tiles,
      hide: [...ask.hidden].sort().join(","),
      atlas: "1",
    });
    if (ask.styleID) query.set("styleID", ask.styleID);
    if (ask.revision != null) query.set("rev", String(ask.revision));
    if (ask.direct) query.set("direct", "1");
    // 416 the phone draws its own layers only for the key, sent to no address but its own
    const path = `${ROOT}/maps/${ask.mapID}/style?${query.toString()}`;
    return keyed(async (headers) => answered(await fetch(path, { cache: "no-store", headers }), json));
  },

  change(mapID, styleID, edit) {
    const asked = new URLSearchParams(queryOf(edit));
    if (styleID) asked.set("styleID", styleID);
    return editing(`${ROOT}/maps/${mapID}/edit?${asked.toString()}`);
  },

  newMap: (name) => editing(`${ROOT}/new-map?${new URLSearchParams({ name })}`),
  importMap: async (file) => editing(`${ROOT}/new-map`, "POST", await file.arrayBuffer()),
  builtInMaps: () => editing(`${ROOT}/built-in-maps`, "GET"),
  addBuiltInMap: (id) => editing(`${ROOT}/new-map?${new URLSearchParams({ builtIn: id })}`),
  exportMap: (id) => editing(`${ROOT}/maps/${id}/mapson`, "GET", undefined, saved),
  duplicateMap: (id) => editing(`${ROOT}/maps/${id}/duplicate`),
  deleteMap: (id, name) =>
    editing(`${ROOT}/maps/${id}/delete?${new URLSearchParams({ name })}`, "POST", undefined, async () => null),
  shelve: (shelving) => editing(`${ROOT}/shelf?${new URLSearchParams(shelfQueryOf(shelving))}`),
  switches: (mapID) => editing(`${ROOT}/maps/${mapID}/switches`, "GET"),
  setPicture: (mapID, kind, picture, style) =>
    editing(
      `${ROOT}/maps/${mapID}/picture?kind=${kind}` + (style ? `&style=${encodeURIComponent(style)}` : ""),
      "POST",
      picture,
    ),
  history: (mapID) => editing(`${ROOT}/maps/${mapID}/history`, "GET"),
  undo: (mapID, redo) => editing(`${ROOT}/maps/${mapID}/undo${redo ? "?redo=1" : ""}`),
  undoState: (mapID) => editing(`${ROOT}/maps/${mapID}/undo`, "GET"),

  restoreChange: (mapID, change) =>
    editing(`${ROOT}/maps/${mapID}/history?${new URLSearchParams({ restore: change })}`),
  people: (of) => editing(`${ROOT}/${peoplePathOf(of)}`, "GET"),
  askPeople: (of, ask) => editing(`${ROOT}/${peoplePathOf(of)}?${new URLSearchParams(peopleQueryOf(ask))}`),

  layerOptions: (mapID) => editing(`${ROOT}/maps/${mapID}/layer-options`, "GET"),
  assets: (mapID, layerID) => editing(assetsPath(mapID, layerID), "GET"),
  addAsset(mapID, layerID, add) {
    const { name } = add;
    if ("file" in add) {
      return editing(assetsPath(mapID, layerID, { name }), "POST", add.file, undefined, {
        "Content-Type": add.file.type || "application/octet-stream",
      });
    }
    const more: Record<string, string> =
      "url" in add ? { url: add.url, ...(add.offline ? { offline: "1" } : {}) } : { copyOf: add.copyOf };
    return editing(assetsPath(mapID, layerID, { name, ...more }));
  },
  importAssetSet: (mapID, layerID, address) => editing(assetsPath(mapID, layerID, { set: address })),
  replaceAsset(mapID, layerID, name, by) {
    const more = "url" in by ? { url: by.url, ...(by.offline ? { offline: "1" } : {}) } : {};
    const path = assetsPath(mapID, layerID, more, name);
    if ("file" in by) {
      return editing(path, "PUT", by.file, undefined, { "Content-Type": by.file.type || "application/octet-stream" });
    }
    return editing(path, "PUT");
  },
  renameAsset: (mapID, layerID, name, to) => editing(assetsPath(mapID, layerID, { to }, name, "rename")),
  removeAsset: (mapID, layerID, name) => editing(assetsPath(mapID, layerID, {}, name), "DELETE"),
  assetURL: (mapID, layerID, name) => assetsPath(mapID, layerID, {}, name, "file"),
  roadSigns(mapID, ask) {
    const query = new URLSearchParams(Object.entries(ask).filter(([, value]) => value) as [string, string][]);
    return editing(`${ROOT}/maps/${mapID}/road-signs?${query}`, "GET");
  },
  iconURL: (name) => `/web/icons/${encodeURIComponent(name)}`,
  testLayer: (mapID, layerID) =>
    editing(`${ROOT}/maps/${mapID}/layer-test?${new URLSearchParams({ layer: layerID })}`, "GET"),
  packages(mapID, avalanche) {
    const { ticked = [], toggled } = avalanche ?? {};
    const query = new URLSearchParams({
      avalanche: ticked.join(","),
      ...(toggled ? { avalancheContinent: toggled } : {}),
    });
    return editing(`${ROOT}/maps/${mapID}/packages${avalanche ? `?${query}` : ""}`, "GET");
  },
  mapKeys: (mapID) => editing(`${ROOT}/maps/${mapID}/keys`, "GET"),
  enterMapKeys: (mapID, values) =>
    editing(`${ROOT}/maps/${mapID}/keys`, "POST", JSON.stringify({ keys: values }), undefined, {
      "Content-Type": "application/json",
    }),
  credits: (mapID) => editing(`${ROOT}/maps/${mapID}/credits`, "GET"),
  otherLayers: (mapID) => editing(`${ROOT}/maps/${mapID}/other-layers`, "GET"),
  addCopies: (mapID, layers) =>
    editing(`${ROOT}/maps/${mapID}/add-copies?${new URLSearchParams({ layers: layers.join(",") })}`),
  addSavedLayer: (mapID, folders) =>
    editing(`${ROOT}/maps/${mapID}/add-built-in?${new URLSearchParams({ kind: "saved", folders })}`),
  addSharedPlaces: (mapID, name, symbol, kinds) =>
    editing(`${ROOT}/maps/${mapID}/add-shared-places?${new URLSearchParams({ name, symbol, kinds: kinds.join(",") })}`),
  servers: () => editing(`${ROOT}/servers`, "GET"),
  addServer: (kind, address, name, found) =>
    editing(
      `${ROOT}/add-server?${new URLSearchParams({
        kind,
        address,
        name,
        ...(found ? { found: found.id, page: found.page } : {}),
      })}`,
    ),
  sendLayerToServers: (mapID, layerID) =>
    editing(`${ROOT}/maps/${mapID}/send-layer-to-servers?${new URLSearchParams({ layer: layerID })}`),
  findServers: (page) => editing(`${ROOT}/find-servers?${new URLSearchParams({ page })}`, "GET"),
  editServer: (id, { name, symbol, tintHex, credit, carried }) => {
    const asked = Object.entries({
      name,
      symbol,
      tint: tintHex,
      credit: credit && JSON.stringify(credit),
      carried: carried === undefined ? undefined : carried ? "1" : "0",
    }).filter(([, value]) => value !== undefined);
    return editing(`${ROOT}/servers/${id}/edit?${new URLSearchParams(asked as [string, string][])}`);
  },
  duplicateServer: (id) => editing(`${ROOT}/servers/${id}/duplicate`),
  deleteServer: (id) => editing(`${ROOT}/servers/${id}/delete`),
  addServerLayer: (id, { name, address, number }) => {
    const asked = Object.entries({ name, address, number: number?.toString() }).filter(
      ([, value]) => value !== undefined,
    );
    return editing(`${ROOT}/servers/${id}/add-layer?${new URLSearchParams(asked as [string, string][])}`);
  },
  serverPreview: (server, layer, service) =>
    editing(`${ROOT}/server-preview?${new URLSearchParams({ server, layer, ...(service ? { service } : {}) })}`, "GET"),
  serverPreviewTile: (server, layer, service, { z, x, y }, take) =>
    editing(
      `${ROOT}/server-preview?${new URLSearchParams({
        server,
        layer,
        ...(service ? { service } : {}),
        z: String(z),
        x: String(x),
        y: String(y),
        ...(take ? { take } : {}),
      })}`,
      "GET",
      undefined,
      (answer) => answer.blob(),
    ),
  serverLayer: (server, layer, service) =>
    editing(`${ROOT}/server-layer?${new URLSearchParams({ server, layer, ...(service ? { service } : {}) })}`, "GET"),
  serverLook: (server, layer, service) =>
    editing(`${ROOT}/server-look?${new URLSearchParams({ server, layer, ...(service ? { service } : {}) })}`, "GET"),
  testServerLook: (id, layer, service) =>
    editing(
      `${ROOT}/server-look-test?${new URLSearchParams({ server: id, layer, ...(service ? { service } : {}) })}`,
      "GET",
    ),
  async serverLookDetails(id, layer, service, values) {
    // a look is the editor's own, so its sheet is asked with the token as the look itself is
    if (!token()) return null;
    const query = new URLSearchParams({
      server: id,
      layer,
      values: JSON.stringify(values),
      preview: "1",
      ...(service ? { service } : {}),
    });
    const answer = await fetch(`${ROOT}/server-look-details?${query}`, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token()}` },
    });
    return answer.ok && answer.status !== 204 ? ((await answer.json()) as DetailsSheet) : null;
  },
  changeServerLook: (id, layer, service, fields) =>
    editing(
      `${ROOT}/servers/${id}/look?${new URLSearchParams({ ...fields, serverLayer: layer, ...(service ? { service } : {}) })}`,
    ),
  saveServerForm: (id, { kind, address, referrer, headers, login }) =>
    editing(
      `${ROOT}/servers/${id}/form?${new URLSearchParams({
        kind,
        address,
        referrer,
        headers: JSON.stringify(headers),
        login: JSON.stringify(login),
      })}`,
    ),
  removeServerLayer: (id, layer) => editing(`${ROOT}/servers/${id}/remove-layer?${new URLSearchParams({ layer })}`),
  importServers: async (file) => editing(`${ROOT}/import-servers`, "POST", await file.arrayBuffer()),
  exportServers: (id) =>
    editing(id ? `${ROOT}/servson?${new URLSearchParams({ server: id })}` : `${ROOT}/servson`, "GET", undefined, saved),
  addServerLayers: (mapID, picks) =>
    editing(`${ROOT}/maps/${mapID}/add-server-layers?${new URLSearchParams({ picks: JSON.stringify(picks) })}`),

  // 406 the phone lists the layers itself: a long list would not fit the 32 KB a request's head may have
  addEveryServerLayer: (mapID, server, { take }) =>
    editing(
      `${ROOT}/maps/${mapID}/add-server-layers?${new URLSearchParams({ every: server, ...(take ? { take: take.id } : {}) })}`,
    ),

  readAPI(address, reading, ask) {
    const query = new URLSearchParams({ address, ...apiAskQuery(ask) });
    if (reading) query.set("reading", JSON.stringify(reading));
    return editing(`${ROOT}/read-api?${query}`, "GET", undefined, json<APIRead>, cookieHeader(ask));
  },

  addAPI(mapID, address, reading, name, ask) {
    const query = new URLSearchParams({ address, reading: JSON.stringify(reading), name, ...apiAskQuery(ask) });
    return editing(`${ROOT}/maps/${mapID}/add-api?${query}`, "POST", undefined, json<Portable>, cookieHeader(ask));
  },

  addOwnAvalanche(mapID, address, { areas, heights, name }) {
    const query = new URLSearchParams({ address, areas });
    if (heights) query.set("heights", heights);
    if (name) query.set("name", name);
    return editing(`${ROOT}/maps/${mapID}/add-api?${query}`);
  },

  addFile: async (mapID, file, system) =>
    editing(
      `${ROOT}/maps/${mapID}/add-file?${new URLSearchParams({ file: file.name, ...(system ? { system } : {}) })}`,
      "POST",
      await file.arrayBuffer(),
    ),
  readDXF: async (mapID, file) =>
    editing(
      `${ROOT}/maps/${mapID}/read-dxf?${new URLSearchParams({ file: file.name })}`,
      "POST",
      await file.arrayBuffer(),
    ),
  esriServices: (mapID) => editing(`${ROOT}/maps/${mapID}/esri-services`, "GET"),
  esriServiceInfo: (mapID, serviceID) =>
    editing(`${ROOT}/maps/${mapID}/esri-service-info?${new URLSearchParams({ service: serviceID })}`, "GET"),
  changeEsriService: (mapID, serviceID, asked) =>
    editing(`${ROOT}/maps/${mapID}/esri-service?${new URLSearchParams(esriQueryOf(serviceID, asked))}`),
  readAddress: (address, kind) =>
    editing(`${ROOT}/read-address?${new URLSearchParams({ address, ...(kind ? { kind } : {}) })}`, "GET"),
  addTiles: (mapID, template, _near, tileSize) => {
    const query = new URLSearchParams({ template, ...(tileSize ? { tileSize: String(tileSize) } : {}) });
    return editing(`${ROOT}/maps/${mapID}/add-tiles?${query}`);
  },
  readGP: (address) => editing(`${ROOT}/read-gp?${new URLSearchParams({ address })}`, "GET"),
  runGP: (mapID, address, task, values, point) => {
    const query = new URLSearchParams({ address, task, values: JSON.stringify(values) });
    if (point) {
      query.set("lon", String(point[0]));
      query.set("lat", String(point[1]));
    }
    return editing(`${ROOT}/maps/${mapID}/run-gp?${query}`);
  },
  gpJob: (mapID, job) => editing(`${ROOT}/maps/${mapID}/run-gp?${new URLSearchParams({ job })}`, "GET"),
  addServiceLayers: (mapID, address, picks, kind) =>
    editing(
      `${ROOT}/maps/${mapID}/add-service-layers?${new URLSearchParams({
        address,
        picks: JSON.stringify(picks),
        ...(kind ? { kind } : {}),
      })}`,
    ),
  lookAddress: (address) => editing(`${ROOT}/look-address?${new URLSearchParams({ address })}`, "GET"),
  addFileAddress: (mapID, address, wanted) =>
    editing(`${ROOT}/maps/${mapID}/add-file-address?${new URLSearchParams({ address, wanted })}`),

  coverage: (mapID) => editing(`${ROOT}/maps/${mapID}/coverage`, "GET"),
  coveragePlaces: () => editing(`${ROOT}/coverage-places`, "GET"),

  startPlaces(kind, query) {
    const asked = new URLSearchParams({ kind });
    if (query) asked.set("q", query);
    return editing(`${ROOT}/start-places?${asked.toString()}`, "GET");
  },

  publishOffer: (mapID) => editing(`${ROOT}/maps/${mapID}/publish`, "GET"),
  publishSend: (mapID, request) =>
    editing(`${ROOT}/maps/${mapID}/publish`, "POST", JSON.stringify(request), undefined, {
      "Content-Type": "application/json",
    }),
  publishAnswer: (mapID, ask) => editing(`${ROOT}/maps/${mapID}/publish?ask=${encodeURIComponent(ask)}`, "GET"),
  publishCancel: (mapID, ask) =>
    editing(`${ROOT}/maps/${mapID}/publish?cancel=${encodeURIComponent(ask)}`, "POST", undefined, async () => null),
  saved: () => editing(`${ROOT}/saved`, "GET"),
  savedFeature: (id) => editing(`${ROOT}/saved/${encodeURIComponent(id)}`, "GET"),
  savedMarks: () => editing(`${ROOT}/saved/marks`, "GET"),
  savedEdit: (id, change) => savedPost(`/${encodeURIComponent(id)}`, change),
  savedMove: (ids, folder) => savedPost("/move", { ids, folder }),
  savedDelete: (ids) => savedPost("/delete", { ids }),
  savedNewFolder: (name) => savedPost("/folders", { name }),
  savedRenameFolder: (id, name) => savedPost(`/folders/${encodeURIComponent(id)}`, { name }),
  savedExport: (format, which) =>
    editing(
      `${ROOT}/saved/export?${new URLSearchParams({
        format,
        ...(which.folder ? { folder: which.folder } : {}),
        ...(which.ids ? { ids: which.ids.join(",") } : {}),
      })}`,
      "GET",
      undefined,
      saved,
    ),
  savedImportPreview: (ask) => savedImporting(ask, true),
  savedImport: (ask) => savedImporting(ask, false),
  savedCopy: (id, folder) => savedPost(`/${encodeURIComponent(id)}/copy`, { folder }),
  savedDeleteFolder: (id, keepFeatures) =>
    savedPost(
      `/folders/${encodeURIComponent(id)}/delete?${new URLSearchParams({ features: keepFeatures ? "keep" : "delete" })}`,
    ),

  regions: (mapID) => readJSON(`${ROOT}/maps/${mapID}/regions`),
  downloadRegion: (mapID, regionID) =>
    editing(
      `${ROOT}/maps/${mapID}/download?region=${encodeURIComponent(regionID)}`,
      "POST",
      undefined,
      async () => null,
    ),

  offlinePlan: (mapID, ask) =>
    editing(`${ROOT}/maps/${mapID}/tile-download?${new URLSearchParams(offlineQueryOf(ask))}`, "GET"),
  offlineDownload: (mapID, ask, action) =>
    editing(`${ROOT}/maps/${mapID}/tile-download?${new URLSearchParams({ ...offlineQueryOf(ask), [action]: "1" })}`),
  discardStored: (mapID, layerID) =>
    editing(
      `${ROOT}/maps/${mapID}/discard-stored?${new URLSearchParams({ layer: layerID })}`,
      "POST",
      undefined,
      async () => null,
    ),

  live: (mapID, layerID, box) => readJSON(`${ROOT}/maps/${mapID}/live/${layerID}?bbox=${box}`),

  identify(mapID, ask) {
    const query = new URLSearchParams({
      lon: String(ask.lon),
      lat: String(ask.lat),
      box: ask.box.join(","),
      size: ask.size.join(","),
    });
    if (ask.styleID) query.set("style", ask.styleID);
    return keyed((headers) => readJSON(`${ROOT}/maps/${mapID}/identify?${query}`, headers));
  },

  details(mapID, layerID, values, preview) {
    const query = new URLSearchParams({ layer: layerID, values: JSON.stringify(values) });
    if (preview) query.set("preview", "1");
    return keyed((headers) => readJSONIfAny(`${ROOT}/maps/${mapID}/details?${query}`, headers));
  },

  // 345
  stationCharts: (mapID, offer, span) => readJSON(stationChartsPath(mapID, offer, { span })),
  stationSeasonSize: async (mapID, offer) =>
    (await readJSON<{ size?: string | null }>(stationChartsPath(mapID, offer, { size: "1" }))).size ?? null,
  stationPictureURL: (mapID, offer, span) => stationChartsPath(mapID, offer, { picture: span }),

  async search(mapID, text, near) {
    const query = new URLSearchParams({ q: text });
    if (near) {
      query.set("lat", near.lat.toFixed(5));
      query.set("lon", near.lng.toFixed(5));
    }
    return keyed(async (headers) => {
      const answer = await fetch(`${ROOT}/maps/${mapID}/search?${query}`, { cache: "no-store", headers });
      if (answer.status === 404) return null;
      if (!answer.ok) throw new Error(await answer.text());
      return ((await answer.json()) as { places?: PhonePlace[] }).places ?? [];
    });
  },

  phoneLocation: () => readJSON(`${ROOT}/location`),

  async icon(name) {
    const answer = await fetch(`/web/icons/${encodeURIComponent(name)}`);
    if (!answer.ok) return null;
    return {
      image: await answer.blob(),
      sdf: answer.headers.get("X-Riki-SDF") === "1",
      pixelRatio: Number(answer.headers.get("X-Riki-Pixel-Ratio")) || 1,
    };
  },

  symbolURL: (name) => `url("/web/symbols/${encodeURIComponent(name || "map")}")`,
};
