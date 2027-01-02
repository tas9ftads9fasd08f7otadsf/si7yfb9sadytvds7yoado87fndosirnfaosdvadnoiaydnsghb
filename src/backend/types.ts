import type { Protocol } from "pmtiles";
import type { Edit, Shelving } from "@/lib/edit";
import type { PeopleAsk, Sharer } from "@/lib/people";
import type {
  BuiltInMap,
  AddressFileKind,
  AddressLook,
  APIAsk,
  APIRead,
  AssetListing,
  DXFReading,
  APIReading,
  CoveragePlaces,
  CoverageSummary,
  Device,
  DetailsSheet,
  EsriChange,
  EsriListing,
  EsriServiceInfo,
  ServiceKind,
  FoundPlace,
  IdentifyListing,
  PublishAnswer,
  PublishOffer,
  PublishRequest,
  PublishStarted,
  OptionSection,
  SavedChange,
  SavedChanged,
  SavedFormat,
  SavedImportAsk,
  SavedImportPreview,
  SavedListing,
  SavedShape,
  LayerOptions,
  LayerTest,
  Loading,
  MapSwitches,
  MapKeys,
  MapCredits,
  OtherLayers,
  RoadSigns,
  RoadSignsAsk,
  OfflineAsk,
  OfflinePlan,
  AvalancheAsk,
  Packages,
  PhonePlace,
  Portable,
  RegionList,
  EveryLayer,
  ServerChange,
  ServerForm,
  FoundServers,
  GPJob,
  GPListing,
  ServerLayerPage,
  ServerLook,
  ServerLayerTyped,
  ServerPreviewRead,
  ServerList,
  ServerPick,
  SessionAnswer,
  SharePeople,
  ChangesHistory,
  RegionNeed,
  RegionRow,
  StationCharts,
  StationChartsOffer,
} from "@/lib/types";

/** 260 A picture added to a layer: a file, a link or a copy of one it holds, under a name. */
export type AssetAdd =
  { name: string; file: Blob } | { name: string; url: string; offline?: boolean } | { name: string; copyOf: string };

/** What was asked for, or why not: the status and the words that came with it. */
/** 92 An ask to edit, shown as a QR code and the four letters the phone shows too. */
export interface PairStarted {
  id: string;
  code: string;
  expiresIn: number;
}

export type Answer<T> = { ok: true; value: T } | { ok: false; status: number; said: string };

/** 82 A call the target does not do yet: the page says so, and the connection is not lost. */
export class NotOnSite extends Error {}

/** 88 The core's rules are not all in the module yet: the page says so, and the connection is not lost. */
export class CoreNotReady extends NotOnSite {}

/** 82 The parts of the page a target may not answer yet; a screen offers only what it does. 86 `addLayer` is the panel
 * with a tile address and a service's layers; its packages, files, API layers and servers are offered apart.
 * 108 `people` reads who shares a map. 119 `fromMaps` copies the other maps' layers. 135 `saved` reads the phone's
 * saved places. 136 `publish` goes to the Gallery. 3701 `offline` downloads for offline: the phone, not the site. */
export type Feature =
  | "places"
  | "newMap"
  | "shelf"
  | "exportMap"
  | "duplicateMap"
  | "pictures"
  | "addLayer"
  | "addPackages"
  | "addFile"
  | "addAPI"
  /** 241 WMS and WMTS rows of their own, read by the kind the row names. */
  | "readService"
  | "servers"
  /** 346 Reading a server's address: the phone, as a browser has no keychain or network leave. */
  | "serverReading"
  | "fromMaps"
  | "coverage"
  | "pairing"
  | "people"
  /** 323 A shared map's Changes with Restore: the phone, whose person confirms it. */
  | "history"
  | "regionPackages"
  | "category"
  | "saved"
  | "mapKeys"
  | "credits"
  | "publish"
  | "offline";

/** 112 Why a region package did not come: no room, the host said no, the connection, a wrong size or an unreadable zip. */
export class RegionFailed extends Error {
  constructor(
    readonly why: "full" | "host" | "network" | "size" | "unreadable",
    detail = "",
  ) {
    super(detail || why);
  }
}

/** 112 Region packages a target downloads and keeps, which the style it draws from is built from. */
export interface RegionPackages {
  /** The regions of these needs and of what is held, with what each lacks. */
  rows(needs: RegionNeed[]): Promise<RegionRow[]>;
  /** Fetches what the region lacks, one piece after another; rejects with `RegionFailed`. */
  download(
    region: string,
    needs: RegionNeed[],
    progress: (done: number, total: number) => void,
    signal?: AbortSignal,
  ): Promise<void>;
  remove(region: string): Promise<void>;
}

/** 112 What the map asks of a target that keeps packages: its archives and sprite sheets, read from where they are kept. */
export interface StoredDrawing {
  /** Makes the archives a style names readable by the pmtiles protocol, before the style is set. */
  prepare(style: unknown, protocol: Protocol): Promise<void>;
  /** Answers MapLibre's request for a stored sprite sheet. */
  load(params: { url: string; type?: string }): Promise<{ data: unknown }>;
}

/** 78 A map whose rows another device changed, and the author its history names, if any. */
export interface ChangedElsewhere {
  mapID: string;
  name: string;
  author: string | null;
}

/** A file to hand the person, named as it was sent. */
export interface Saved {
  blob: Blob;
  name: string;
}

/** An icon drawn for the map, with how MapLibre should lay it on. */
export interface Icon {
  image: Blob;
  sdf: boolean;
  pixelRatio: number;
}

/** What the map view asks to draw a map's style. */
export interface StyleAsk {
  mapID: string;
  styleID: string | null;
  hidden: string[];
  theme: "light" | "dark";
  /** How many 512 px tiles the map's box holds, so the phone sizes its answer. */
  tiles: string;
  revision?: number | null;
  /** Sources that need nothing of the phone keep their own address. */
  direct?: boolean;
}

export interface AddressAsk {
  lon: number;
  lat: number;
  box: [number, number, number, number];
  size: [number, number];
  styleID: string | null;
}

/** 377 The steps back and forward `PeerWebUndoState` answers. */
export interface UndoState {
  undo: number;
  redo: number;
}

/**
 * Everything the page asks of where its maps live; each target answers it its own way.
 * A call rejects only when that place cannot be reached at all.
 */
export interface Backend {
  readonly target: "phone" | "web";
  /** 112 Region packages kept in the browser; the site's, when its server fetches them. */
  readonly regionPackages?: RegionPackages;
  readonly stored?: StoredDrawing;
  /** 82 Whether this target answers the calls behind a part of the page. */
  offers(feature: Feature): boolean;

  words(): Promise<unknown>;
  session(): Promise<Answer<SessionAnswer>>;
  askToJoin(): Promise<Answer<SessionAnswer>>;
  /** Trades the edit password for a token; 429 when tried too often. */
  unlock(key: string): Promise<Answer<{ token: string }>>;
  /** 92 Asks the phone for a QR code it can scan to let this browser edit. */
  pair?(): Promise<Answer<PairStarted>>;
  /** 92 Waiting until the phone said yes, then the token; 403 refused, 410 ran out. */
  pairState?(id: string): Promise<Answer<{ waiting: true } | { token: string }>>;
  /** 92 The address of the ask's QR code, drawn by the phone. */
  pairPicture?(id: string): string;
  /** The token later calls carry, read when each is made. */
  useToken(token: () => string | null): void;
  /** 76 Told when the maps changed elsewhere, or the person signed in or out; returns how to stop. */
  onChanged(listener: (changed?: ChangedElsewhere[]) => void): () => void;
  /** 137 Told how far the site's first read has come; the phone has nothing to tell. */
  loading?(listener: (loading: Loading) => void): () => void;
  /** 76 The site's Sign in with Apple or sign-out button, put in this element; the phone has none. */
  mountAccount?(button: "in" | "out", into: HTMLElement): void;
  /** 83 The name the site's changes are made under, typed in its account part; the phone has none. */
  readonly author?: { read(): string; keep(name: string): void };

  maps(): Promise<Device>;
  map(id: string): Promise<Portable>;
  style(ask: StyleAsk): Promise<Answer<unknown>>;
  change(mapID: string, styleID: string | null, edit: Edit): Promise<Answer<Portable>>;
  /** 78 This browser's last change put back, or with `redo` made again, while the map is as it left it. */
  undo?(mapID: string, redo?: boolean): Promise<Answer<Portable>>;
  /** 377 How many changes `undo` can take back and forward; 404 from a phone without it. */
  undoState?(mapID: string): Promise<Answer<UndoState>>;
  newMap(name: string): Promise<Answer<{ id: string }>>;
  importMap(file: Blob): Promise<Answer<{ id: string }>>;
  /** 413 The built-in maps New map may add; the site has none. */
  builtInMaps?(): Promise<Answer<BuiltInMap[]>>;
  addBuiltInMap?(id: string): Promise<Answer<{ id: string }>>;
  exportMap(id: string): Promise<Answer<Saved>>;
  /** 50 A copy of the map, shared at once as a new map is. */
  duplicateMap(id: string): Promise<Answer<{ id: string }>>;
  /** 62 The map deleted as the Maps sheet deletes it, its name typed to confirm. */
  deleteMap(id: string, name: string): Promise<Answer<null>>;
  /** 52 The Maps list's order, sort and folders; the phone answers with the list again. */
  shelve(shelving: Shelving): Promise<Answer<Device>>;
  /** 50 What Availability and the Styles card's rows read, which the portable copy leaves out. */
  switches(mapID: string): Promise<Answer<MapSwitches>>;
  /** 65 `styleIcon` is the picture of the style named; VWS-008C `viewPreview` its preview. */
  setPicture(
    mapID: string,
    kind: "icon" | "preview" | "styleIcon" | "viewPreview",
    picture: ArrayBuffer,
    style?: string,
  ): Promise<Answer<Portable>>;
  /** 59 Who a map, or since 68 a folder, is shared with, read off the phone's share. */
  /** 323 The shared map's changes, newest first. */
  history(mapID: string): Promise<Answer<ChangesHistory>>;
  /** 323 Puts back the map as it was before a change; the phone's person confirms first (403 if nobody does). */
  restoreChange(mapID: string, change: string): Promise<Answer<ChangesHistory>>;
  people(of: Sharer): Promise<Answer<SharePeople>>;
  /** 59 One change to the share, carried out by the phone; it answers with the people again. */
  askPeople(of: Sharer, ask: PeopleAsk): Promise<Answer<SharePeople>>;

  layerOptions(mapID: string): Promise<Answer<LayerOptions>>;
  /** 260 A layer's pictures, and what the phone takes; only a phone that keeps them answers. */
  assets?(mapID: string, layerID: string): Promise<Answer<AssetListing>>;
  addAsset?(mapID: string, layerID: string, add: AssetAdd): Promise<Answer<AssetListing>>;
  /** 314 A `.laysets` set the phone fetches from its address; its pictures replace those named alike. */
  importAssetSet?(mapID: string, layerID: string, address: string): Promise<Answer<AssetListing>>;
  /** 260 A file or link put in place of the picture, under the same name. */
  replaceAsset?(
    mapID: string,
    layerID: string,
    name: string,
    by: { file: Blob } | { url: string; offline?: boolean },
  ): Promise<Answer<AssetListing>>;
  /** 260 The name changed, in every place of the layout that reads it. */
  renameAsset?(mapID: string, layerID: string, name: string, to: string): Promise<Answer<AssetListing>>;
  removeAsset?(mapID: string, layerID: string, name: string): Promise<Answer<AssetListing>>;
  /** 260 Where a file picture is fetched from, for an `img`. */
  assetURL?(mapID: string, layerID: string, name: string): string;
  /** 69 The traffic signs' key for one country. */
  roadSigns(mapID: string, ask: RoadSignsAsk): Promise<Answer<RoadSigns>>;
  /** 69 Where a picture the phone draws, a sign among them, is fetched from. */
  iconURL(name: string): string;
  /** 60 The layer's address asked as the phone's Test asks it. */
  testLayer(mapID: string, layerID: string): Promise<Answer<LayerTest>>;
  /** 368 With `avalanche` the phone may take seconds to read the continents. */
  packages(mapID: string, avalanche?: AvalancheAsk): Promise<Answer<Packages>>;
  /** 119 The other maps' layers, as Add layer's picker on the phone lists them. */
  otherLayers(mapID: string): Promise<Answer<OtherLayers>>;
  /** 326 The keys a copied map came without; a value is only ever written, never read back. */
  mapKeys(mapID: string): Promise<Answer<MapKeys>>;
  /** 326 Keys entered by their ids; the phone writes them and answers with what is still missing. */
  enterMapKeys(mapID: string, values: Record<string, string>): Promise<Answer<MapKeys>>;
  /** 325 The map's credits, licences and changes, as Edit map's Credits lists them; read only. */
  credits(mapID: string): Promise<Answer<MapCredits>>;
  /** 119 The ticked layers taken as copies; the map comes back. */
  addCopies(mapID: string, layers: string[]): Promise<Answer<Portable>>;
  /** WED-004C: `folders` is `everything` or folder ids joined by commas; the map comes back. */
  addSavedLayer(mapID: string, folders: string): Promise<Answer<Portable>>;
  /** WED-005C: a new layer of shared places, which the phone makes; the map comes back. */
  addSharedPlaces(mapID: string, name: string, symbol: string, kinds: string[]): Promise<Answer<Portable>>;
  servers(): Promise<Answer<ServerList>>;
  addServer(
    kind: string,
    address: string,
    name: string,
    found?: { id: string; page: string },
  ): Promise<Answer<ServerList>>;
  findServers(page: string): Promise<Answer<FoundServers>>;
  /** 4684 A layer's address kept as a server, read as Edit layer's Send to Servers reads it; the kept server's id. */
  sendLayerToServers(mapID: string, layerID: string): Promise<Answer<{ server: string }>>;
  editServer(id: string, change: ServerChange): Promise<Answer<ServerList>>;
  duplicateServer(id: string): Promise<Answer<ServerList>>;
  deleteServer(id: string): Promise<Answer<ServerList>>;
  addServerLayer(id: string, typed: ServerLayerTyped): Promise<Answer<ServerList>>;
  removeServerLayer(id: string, layer: string): Promise<Answer<ServerList>>;
  saveServerForm(id: string, form: ServerForm): Promise<Answer<ServerList>>;
  serverLayer(id: string, layer: string, service?: string): Promise<Answer<ServerLayerPage>>;
  /** 294 An API server's layer look, as Edit layer's options list it; read at first as adding it would make it. */
  serverLook(id: string, layer: string, service?: string): Promise<Answer<ServerLook>>;
  /** 294 One change of that look, the fields Edit layer sends; the look as it now stands answers. */
  changeServerLook(
    id: string,
    layer: string,
    service: string | undefined,
    fields: Record<string, string>,
  ): Promise<Answer<ServerLook>>;
  /** 302 The look's address asked as Test asks it, with the values the phone keeps for its host. */
  testServerLook(id: string, layer: string, service?: string): Promise<Answer<LayerTest>>;
  /** 309 The look's layout filled from one of its API's points, as `details` fills a map's layer's; null where it lays nothing out. */
  serverLookDetails(
    id: string,
    layer: string,
    service: string | undefined,
    values: Record<string, string>,
  ): Promise<DetailsSheet | null>;
  serverPreview(id: string, layer: string, service?: string): Promise<Answer<ServerPreviewRead>>;
  serverPreviewTile(
    id: string,
    layer: string,
    service: string | undefined,
    tile: { z: number; x: number; y: number },
    take?: string,
  ): Promise<Answer<Blob>>;
  importServers(file: Blob): Promise<Answer<ServerList>>;
  exportServers(id?: string): Promise<Answer<Saved>>;
  addServerLayers(mapID: string, picks: ServerPick[]): Promise<Answer<Portable>>;
  /** 406 Every layer of a server that can go one way, as its page's Add every layer to. */
  addEveryServerLayer(mapID: string, server: string, every: EveryLayer): Promise<Answer<Portable>>;
  readAPI(address: string, reading?: APIReading | null, ask?: APIAsk): Promise<Answer<APIRead>>;
  addAPI(mapID: string, address: string, reading: APIReading, name: string, ask?: APIAsk): Promise<Answer<Portable>>;
  /** 407 A bulletin address as a layer of its own; blank heights and name are left out. */
  addOwnAvalanche(
    mapID: string,
    address: string,
    asked: { areas: string; heights: string; name: string },
  ): Promise<Answer<Portable>>;
  addFile(mapID: string, file: File, system?: string): Promise<Answer<Portable>>;
  readDXF(mapID: string, file: File): Promise<Answer<DXFReading>>;
  /** 67 Edit map's Esri services and each one's page. */
  esriServices(mapID: string): Promise<Answer<EsriListing>>;
  /** 376 What a service says about itself, read from it by the phone; only where the listing `readsInfo`. */
  esriServiceInfo?(mapID: string, serviceID: string): Promise<Answer<EsriServiceInfo>>;
  /** 67 A layer ticked or taken off, the service read again or forgotten; the map comes back. */
  changeEsriService(mapID: string, serviceID: string, asked: EsriChange): Promise<Answer<Portable>>;
  readAddress(address: string, kind?: ServiceKind): Promise<Answer<{ kind: string }>>;
  /** 338 `near` is where the map looks, `[longitude, latitude]`; the site reads its tiles there. */
  addTiles(mapID: string, template: string, near?: [number, number], tileSize?: number): Promise<Answer<Portable>>;
  /** 411 The site asks its core for the sizes; a phone names them in its session. */
  tileSizes?(): Promise<number[]>;
  /** 412 Only a phone runs geoprocessing; the site's core has no network of its own. */
  readGP?(address: string): Promise<Answer<GPListing>>;
  /** 412 Starts a run and answers its job; `point` is `[longitude, latitude]`. */
  runGP?(
    mapID: string,
    address: string,
    task: string,
    values: Record<string, string>,
    point?: [number, number],
  ): Promise<Answer<{ job: string }>>;
  gpJob?(mapID: string, job: string): Promise<Answer<GPJob>>;
  addServiceLayers(mapID: string, address: string, picks: string[], kind?: ServiceKind): Promise<Answer<Portable>>;
  /** 241 An archive's kind and size, read from its first bytes before it is fetched. */
  lookAddress(address: string): Promise<Answer<AddressLook>>;
  /** 241 A GeoJSON or tile archive the phone fetches from its address and adds. */
  addFileAddress(mapID: string, address: string, wanted: AddressFileKind): Promise<Answer<Portable>>;

  coverage(mapID: string): Promise<Answer<CoverageSummary>>;
  coveragePlaces(): Promise<Answer<CoveragePlaces>>;
  startPlaces(kind: string, query: string): Promise<Answer<FoundPlace[]>>;
  /** 136 The Gallery sheet as the phone would open it, and the publication it asks its person about. */
  publishOffer(mapID: string): Promise<Answer<PublishOffer>>;
  publishSend(mapID: string, request: PublishRequest): Promise<Answer<PublishStarted>>;
  /** How the phone's person has answered, polled; 410 once the phone forgot the ask. */
  publishAnswer(mapID: string, ask: string): Promise<Answer<PublishAnswer>>;
  publishCancel(mapID: string, ask: string): Promise<Answer<null>>;
  /** 135 What the phone saved, read only; a shape comes apart, by the row's id. */
  saved(): Promise<Answer<SavedListing>>;
  savedFeature(id: string): Promise<Answer<SavedShape>>;
  /** 308 The icons a saved place's mark may be, as Edit layer's icon picker lists them. */
  savedMarks(): Promise<Answer<OptionSection>>;
  /** 308 The Saved tab's edits: a place's fields, places filed into a folder (null: none) or deleted, and folders. */
  savedEdit(id: string, change: SavedChange): Promise<Answer<SavedChanged>>;
  savedMove(ids: string[], folder: string | null): Promise<Answer<SavedChanged>>;
  savedDelete(ids: string[]): Promise<Answer<SavedChanged>>;
  savedNewFolder(name: string): Promise<Answer<SavedChanged>>;
  savedRenameFolder(id: string, name: string): Promise<Answer<SavedChanged>>;
  savedDeleteFolder(id: string, keepFeatures: boolean): Promise<Answer<SavedChanged>>;
  /** 318 Saved's Export: a folder's, some places' or everything, as a file of the format. */
  savedExport?(format: SavedFormat, which: { folder?: string; ids?: string[] }): Promise<Answer<Saved>>;
  /** 318 Import into a folder: what the file holds first, then the import itself. */
  savedImportPreview?(ask: SavedImportAsk): Promise<Answer<SavedImportPreview>>;
  savedImport?(ask: SavedImportAsk): Promise<Answer<SavedChanged>>;
  /** 318 Save a copy of a place read only here, into a folder of the person's (null: Unfiled). */
  savedCopy?(id: string, folder: string | null): Promise<Answer<SavedChanged>>;
  regions(mapID: string): Promise<RegionList>;
  downloadRegion(mapID: string, regionID: string): Promise<Answer<null>>;
  /** 57 Download tiles for the whole map, as the phone counts it for this area. */
  offlinePlan(mapID: string, ask: OfflineAsk): Promise<Answer<OfflinePlan>>;
  /** 57 Queues the ticked layers, or cancels them; the plan comes back as it now stands. */
  offlineDownload(mapID: string, ask: OfflineAsk, action: "start" | "cancel"): Promise<Answer<OfflinePlan>>;
  /** 57 Deletes what a layer has stored, as Edit map's Delete does. */
  discardStored(mapID: string, layerID: string): Promise<Answer<null>>;

  live(mapID: string, layerID: string, box: string): Promise<unknown>;
  identify(mapID: string, ask: AddressAsk): Promise<IdentifyListing>;
  /** 240 `preview` asks for the app's parts as the phone's editor draws their examples. */
  details(
    mapID: string,
    layerID: string,
    values: Record<string, string>,
    preview?: boolean,
  ): Promise<DetailsSheet | null>;
  /** 345 A station's charts over a span, which the phone reads from the station's service. */
  stationCharts(mapID: string, offer: StationChartsOffer, span: string): Promise<StationCharts>;
  /** 345 How big the season's file is, in words, said before it is asked for. */
  stationSeasonSize(mapID: string, offer: StationChartsOffer): Promise<string | null>;
  /** 345 The service's own chart of a span, passed on by the phone. */
  stationPictureURL(mapID: string, offer: StationChartsOffer, span: string): string;
  /** 129 The phone's places for the words, near where the map looks; null from a phone that has no such answer. */
  search(mapID: string, text: string, near: { lat: number; lng: number } | null): Promise<PhonePlace[] | null>;
  phoneLocation(): Promise<{ lat: number; lon: number }>;
  icon(name: string): Promise<Icon | null>;
  /** A CSS `url(…)` of a symbol, laid on as a mask. */
  symbolURL(name?: string | null): string;
}
