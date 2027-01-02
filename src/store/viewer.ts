import { create } from "zustand";
import type { Speeds } from "@/lib/traffic";
import { edited } from "@/lib/coverage";
import { backend } from "@backend";
import { DIRECT_KEY, SIDE_KEY } from "@/lib/page";
import { CoreNotReady, NotOnSite, type Answer, type ChangedElsewhere, type Feature, type Saved } from "@/backend/types";
import type { Edit, Shelving } from "@/lib/edit";
import type { LayerPart } from "@/lib/layer-parts";
import { HEARTBEAT_EVERY, PLACE_LIVE_EVERY, RETRY_EVERY, THEME_KEY, TOKEN_KEY, typedKey } from "@/lib/page";
import { BY_NAME } from "@/lib/places";
import { type EditTab, type Route, type ServerLayerKey, type ServerPart, mapOf, pathOf, readRoute } from "@/lib/route";
import type { RegionOffer } from "@/lib/region";
import type {
  BuiltInMap,
  AddressFileKind,
  AddressLook,
  ServiceKind,
  APIAsk,
  APIRead,
  AssetListing,
  APIReading,
  DXFReading,
  Coverage,
  CoveragePlaces,
  EsriChange,
  EsriListing,
  EsriServiceInfo,
  CoverageSide,
  CoverageSideKey,
  CoverageSummary,
  Device,
  FoundPlace,
  LayerOptions,
  LayerTest,
  MapSwitches,
  OtherLayers,
  RoadSigns,
  RoadSignsAsk,
  OfflineAsk,
  OfflinePlan,
  PackageRow,
  Packages,
  Pictures,
  Portable,
  Region,
  Server,
  ServerChange,
  ServerForm,
  ServerLayerPage,
  ServerLook,
  ServerLayerTyped,
  ServerList,
  ServerPreviewRead,
  FoundServers,
  ServerPick,
  EveryLayer,
  ServerRow,
  ServerTune,
  ServiceRead,
  GPRead,
  Loading,
  OptionSection,
  SavedChange,
  SavedChanged,
  SavedFormat,
  SavedImportAsk,
  SavedImportPreview,
  SavedListing,
  SavedRow,
  SavedShape,
  SessionAnswer,
  SharedMap,
  DetailsSheet,
  RegionList,
  Standing,
  StackLayer,
  Start,
} from "@/lib/types";
import { ALL_SAVED, NO_FILTER, type SavedFilter, mergeSaved, savedBox, shownSaved } from "@/lib/saved";
import { ENGLISH, type Words, filledIn, readPhoneWords } from "@/lib/words";
import { mapControl } from "@/map/control";
import { type NameHit, findNames, indexedPlaces, pointOn, withPhoneHits, worthAsking } from "@/lib/search";
import { textValues } from "@/lib/feature";
import { sameFeature } from "@/lib/live";
import { standingRoute } from "@/lib/standing-route";
import { markChangedHere } from "@/lib/repository";

export type Theme = "auto" | "light" | "dark";
export { SERVER_PARTS, type ServerPart } from "@/lib/route";
export const THEMES: Record<Theme, string> = { auto: "circle.lefthalf.filled", light: "sun.max", dark: "moon" };

/** AEzw A second map over the first, cut at a border; both move as one. */
export interface SplitView {
  shown: boolean;
  mapID: string | null;
  portable: Portable | null;
  hidden: Set<string>;
  /** Where the border is, as a share of the map's width. */
  at: number;
}

export const NO_SPLIT: SplitView = { shown: false, mapID: null, portable: null, hidden: new Set(), at: 0.5 };

export interface ViewerState {
  route: Route;
  split: SplitView;
  words: Words;
  standing: Standing | null;
  /** 137 How far the site's first read has come, and why it last stopped. */
  loading: Loading | null;
  loadFailed: string | null;
  edits: boolean;
  /** The phone lets a browser load tiles from their source. */
  directAllowed: boolean;
  /** 411 The tile sizes Add layer may name; none where the phone or the core takes none. */
  tileSizes: number[];
  /** 413 The phone answers which built-in maps it adds. */
  builtInOffered: boolean;
  /** This browser's choice to do so, kept between visits. */
  tilesDirect: boolean;
  viewers: number | null;
  /** Whether the phone answered last time it was asked; null until it has been. */
  connected: boolean | null;
  gateDevice: string;
  /** 185 Apple's sign-in window never answered the last sign-in. */
  signInUnanswered: boolean;
  /** The map is being read from the phone. */
  picking: boolean;
  /** The style or its tiles are still on their way. */
  mapBusy: boolean;
  /** 85 The layers, lowercased, this browser cannot draw, as the last style said. */
  undrawn: Set<string>;
  editToken: string | null;
  device: Device | null;
  mapID: string | null;
  styleID: string | null;
  portable: Portable | null;
  hidden: Set<string>;
  pictures: Map<string, Pictures>;
  sideShown: boolean;
  editing: boolean;
  editEpoch: number;
  theme: Theme;
  notice: string | null;
  sharesLocation: boolean;
  /** Bytes a second now arriving from the phone and from elsewhere; null until measured. */
  traffic: Speeds | null;
  regionOffer: RegionOffer;
  pointerText: string;
  addedLanguages: Set<string>;
  startKind: string | null;
  startFound: FoundPlace[] | null;
  coverage: CoverageSummary | null;
  coverageShown: boolean;
  coverageSide: CoverageSideKey;
  coverageOpen: Map<string, boolean>;
  coverageQuery: string;
  coveragePlaces: CoveragePlaces | null;
  packages: Packages | null;
  packageTicks: Set<string>;
  addingPackages: boolean;
  servers: ServerList | null;
  otherLayers: OtherLayers | null;
  copyTicks: Set<string>;
  serverID: string | null;
  serverPart: ServerPart;
  serverPicks: Map<string, ServerPick>;
  /** 182 The ticked layer whose own page is open, as the app's sliders open it. */
  serverTuning: { server: Server; row: ServerRow } | null;
  serviceRead: ServiceRead | null;
  /** 412 The phone says it runs geoprocessing. */
  geoprocessing: boolean;
  /** 412 A GPServer's tasks, the one picked and its run. */
  gpRead: GPRead | null;
  /** 294 The look of the API server's layer whose page is open, as Edit layer's options list it. */
  serverLook: { server: string; layer: string; service?: string; look: ServerLook } | null;
  /** 294 Counts each saved change of that look, so the page's rows and maps are read again. */
  serverLookEpoch: number;
  layerOptions: LayerOptions | null;
  /** 58 The sources whose layers are folded open; each opening of Edit map starts closed, as the app's. */
  originsOpen: Set<string>;
  switches: MapSwitches | null;
  /** 67 Edit map's Esri services as the phone last listed them, and the one opened. */
  esri: EsriListing | null;
  esriOpen: string | null;
  /** 57 Download tiles as the phone last counted it, and what it was asked for. */
  offline: OfflinePlan | null;
  offlineAsk: OfflineAsk | null;
  offlineOpen: boolean;
  /** 375 Layout changes on their way to the phone, and how often all of them were answered. */
  layoutAsks: { waiting: number; round: number };
  /** 391 The same of the changes to a layer's options. */
  optionAsks: { waiting: number; round: number };
  /** 90 The layer switcher over the map, and whether the side bar's map card is folded open. */
  switcherOpen: boolean;
  mapCardOpen: boolean;
  /** 100 What a tap or a search found, shown in the place panel. */
  place: Place | null;
  /** 100 The names the search found in the map's data, and the places the phone found. */
  nameHits: NameHit[] | null;
  foundPlaces: FoundPlace[] | null;
  /** 107 The side bar lists the map's styles as cards in place of its layers. */
  sideStyles: boolean;
  /** 101 The regions of the map on screen, as the Data page lists them. */
  regionList: RegionList | null;
  /** 135 The phone's saved places as last read, how they are narrowed, and the shape of the one open. */
  saved: SavedListing | null;
  savedFilter: SavedFilter;
  savedShape: SavedShape["geometry"] | null;
  /** False once the phone answered 404: an older app, so the rail leaves Saved out. */
  savedReadable: boolean;
  /** 308 The icons a saved place's mark may be, read once, when its editor first opens. */
  savedMarks: OptionSection | null;
}

/** 100 A feature as the place panel shows it: its tags, its layer, and its layout once the phone fills it. */
export interface ShownFeature {
  properties: Record<string, unknown>;
  layer: string;
  details?: DetailsSheet | null;
  /** 130 The layer's id, for the live answer an open panel keeps reading; and when its Details arrived. */
  layerID?: string;
  asked?: number;
  /** 129 What a search listed it as, when its tags hold no name; and an indexed place's category. */
  title?: string;
  kind?: string;
}

export interface Place {
  found: ShownFeature[];
  lng: number;
  lat: number;
  /** 135 Set for a saved place, which the panel words as the phone's Saved sheet does. */
  saved?: SavedRow;
}

const firstState = (): ViewerState => ({
  route: { screen: "home" },
  words: ENGLISH,
  standing: null,
  loading: null,
  loadFailed: null,
  edits: false,
  viewers: null,
  connected: null,
  gateDevice: "",
  signInUnanswered: false,
  picking: false,
  mapBusy: false,
  undrawn: new Set(),
  editToken: null,
  device: null,
  mapID: null,
  styleID: null,
  portable: null,
  hidden: new Set(),
  split: NO_SPLIT,
  pictures: new Map(),
  sideShown: true,
  editing: false,
  editEpoch: 0,
  theme: "auto",
  notice: null,
  sharesLocation: false,
  traffic: null,
  regionOffer: null,
  pointerText: "",
  addedLanguages: new Set(),
  startKind: null,
  startFound: null,
  coverage: null,
  coverageShown: false,
  coverageSide: "include",
  coverageOpen: new Map(),
  coverageQuery: "",
  coveragePlaces: null,
  packages: null,
  packageTicks: new Set(),
  addingPackages: false,
  servers: null,
  serverID: null,
  serverPart: "layers",
  otherLayers: null,
  copyTicks: new Set(),
  serverPicks: new Map(),
  serverTuning: null,
  serviceRead: null,
  serverLook: null,
  serverLookEpoch: 0,
  layerOptions: null,
  directAllowed: false,
  tileSizes: [],
  geoprocessing: false,
  gpRead: null,
  builtInOffered: false,
  tilesDirect: false,
  switches: null,
  originsOpen: new Set(),
  offline: null,
  offlineAsk: null,
  offlineOpen: false,
  layoutAsks: { waiting: 0, round: 0 },
  optionAsks: { waiting: 0, round: 0 },
  esri: null,
  esriOpen: null,
  switcherOpen: false,
  mapCardOpen: true,
  place: null,
  nameHits: null,
  foundPlaces: null,
  regionList: null,
  sideStyles: false,
  saved: null,
  savedFilter: NO_FILTER,
  savedShape: null,
  savedReadable: true,
  savedMarks: null,
});

export const useViewer = create<ViewerState>(firstState);

const get = useViewer.getState;
const set = useViewer.setState;

// Guards and timers no screen shows.
const busy = {
  places: false,
  sessionStarted: false,
  heartbeat: undefined as ReturnType<typeof setTimeout> | undefined,
  notice: undefined as ReturnType<typeof setTimeout> | undefined,
  layerOptions: null as string | null,
  packages: null as string | null,
  otherLayers: null as string | null,
  servers: false,
  coverage: null as string | null,
  addressKey: null as string | null,
  coverageEdits: Promise.resolve(),
  avalancheAsks: Promise.resolve(),
  optionsAsked: 0,
  offline: undefined as ReturnType<typeof setTimeout> | undefined,
  offlineAsked: 0,
  search: undefined as ReturnType<typeof setTimeout> | undefined,
  saved: false,
  savedAsked: 0,
  savedMarks: false,
  inSaved: false,
  savedDrawn: false,
  /** 412 Counts up to drop a GPServer read or run that is no longer wanted. */
  gpAsked: 0,
  /** 366 The layer an address opened, until its row is brought into view. */
  arrival: null as string | null,
  placeLive: undefined as ReturnType<typeof setTimeout> | undefined,
  /** 129 The maps whose phone answered 404 to the places search, which an older phone does. */
  noPlacesSearch: new Set<string>(),
};

export function resetViewer() {
  clearTimeout(busy.heartbeat);
  clearTimeout(busy.notice);
  clearTimeout(busy.offline);
  clearTimeout(busy.placeLive);
  Object.assign(busy, {
    sessionStarted: false,
    layerOptions: null,
    packages: null,
    otherLayers: null,
    servers: false,
    coverage: null,
    addressKey: null,
    coverageEdits: Promise.resolve(),
    avalancheAsks: Promise.resolve(),
    noPlacesSearch: new Set<string>(),
    saved: false,
    savedAsked: 0,
    savedMarks: false,
    inSaved: false,
    savedDrawn: false,
    arrival: null,
  });
  clearTimeout(busy.search);
  busy.gpAsked += 1;
  set(firstState(), true);
}

export const shownMapOf = (state: ViewerState): SharedMap | undefined =>
  state.device?.maps.find((each) => each.id === state.mapID);

export function notice(text: string | null) {
  clearTimeout(busy.notice);
  set({ notice: text });
  if (text) busy.notice = setTimeout(() => notice(null), 4000);
}

/** 82 Whether the page's target answers a part of the page; a screen offers only what it does. */
export const offers = (feature: Feature) => backend.offers(feature);

/** The phone could not be reached: the page says so until a beat is answered again. */
export const away = () => setConnected(false);

/** 88 A call that rejected: a core not ready is told as a notice, anything else is a lost connection. */
export function failed(error: unknown): boolean {
  if (!(error instanceof CoreNotReady)) {
    away();
    return false;
  }
  notice(get().words.coreNotReady);
  return true;
}

function setConnected(connected: boolean) {
  const was = get().connected;
  set({ connected });
  if (connected && was === false) {
    notice(get().words.connectedAgain);
    void catchUp();
  }
}

/** What changed on the phone while it was out of reach, drawn without a reload. */
async function catchUp() {
  if (get().standing !== "admitted" || !get().device) return;
  await refreshDevice();
  mapControl()?.draw();
}

// MARK: - Starting up

/** The phone's words; English from a phone or a file that has none. */
export async function loadWords() {
  try {
    const said = readPhoneWords(await backend.words());
    if (said) {
      set({ words: said.words as Words });
      document.documentElement.lang = said.language;
    }
  } catch {
    /* English */
  }
}

export function restoreKept() {
  const { route } = get();
  busy.addressKey = route.screen === "unlock" ? route.key : null;
  try {
    set({ editToken: sessionStorage.getItem(TOKEN_KEY) });
  } catch {
    /* asked again */
  }
  try {
    const kept = localStorage.getItem(THEME_KEY);
    if (kept === "auto" || kept === "light" || kept === "dark") set({ theme: kept });
  } catch {
    /* no storage: Automatic */
  }
  try {
    set({ tilesDirect: localStorage.getItem(DIRECT_KEY) === "1" });
  } catch {
    /* no storage: through the phone */
  }
  try {
    if (localStorage.getItem(SIDE_KEY) === "0") set({ sideShown: false });
  } catch {
    /* no storage: the side bar opens */
  }
  applyTheme();
}

// MARK: - Where tiles come from

/** Tiles straight from their source only while the phone allows it and this browser chose it. */
export const loadsDirect = (state: ViewerState) => state.directAllowed && state.tilesDirect;

export function setTilesDirect(tilesDirect: boolean) {
  if (get().tilesDirect === tilesDirect) return;
  set({ tilesDirect });
  try {
    localStorage.setItem(DIRECT_KEY, tilesDirect ? "1" : "0");
  } catch {
    /* kept for this visit only */
  }
  if (get().directAllowed) mapControl()?.draw();
}

// MARK: - Light or dark

export function isDark() {
  const { theme } = get();
  return theme === "dark" || (theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
}

function applyTheme() {
  const { theme } = get();
  if (theme === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

/** 103 Light, dark or the computer's, as Settings picks it; kept for the next visit. */
export function setTheme(theme: Theme) {
  if (theme === get().theme) return;
  set({ theme });
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* kept for this visit only */
  }
  applyTheme();
  mapControl()?.draw();
}

// MARK: - Let in by the phone

async function heartbeat() {
  clearTimeout(busy.heartbeat);
  try {
    const answer = await backend.session();
    setConnected(answer.ok);
    if (answer.ok) applySession(answer.value);
  } catch {
    away();
  }
  busy.heartbeat = setTimeout(heartbeat, get().connected === false ? RETRY_EVERY : HEARTBEAT_EVERY);
}

export async function askToJoin() {
  try {
    const answer = await backend.askToJoin();
    if (answer.ok) applySession(answer.value);
  } catch {
    away();
  }
}

export function applySession(answer: SessionAnswer) {
  const was = get().standing;
  const drewDirect = loadsDirect(get());
  const edits = answer.edits === true;
  set({
    standing: answer.standing,
    edits,
    viewers: typeof answer.viewers === "number" ? answer.viewers : null,
    signInUnanswered: answer.signInUnanswered === true,
  });
  if (!edits && get().editToken) keepToken(null);
  else if (edits && answer.token && get().editToken !== answer.token) keepToken(answer.token);
  if (answer.device) set({ gateDevice: answer.device });
  set({
    directAllowed: answer.direct === true,
    geoprocessing: answer.geoprocessing === true,
    builtInOffered: answer.builtInMaps === true,
  });
  if (!backend.tileSizes) set({ tileSizes: answer.tileSizes ?? [] });
  if (answer.standing !== "admitted") {
    mapControl()?.stopLive();
  } else if (was === "admitted" && drewDirect !== loadsDirect(get())) {
    mapControl()?.draw();
  } else if (was !== "admitted") {
    void readDevice();
    if (busy.addressKey) void checkKey(busy.addressKey);
  }
}

/** Counts this browser as one looking and follows what changes elsewhere. */
export function startSession() {
  if (busy.sessionStarted) return;
  busy.sessionStarted = true;
  backend.loading?.((loading) => set({ loading }));
  void heartbeat();
  // 76 A change made elsewhere, or a sign-in, is read without waiting for the next beat.
  backend.onChanged((changed) => {
    const beat = heartbeat();
    void catchUp();
    // After the beat, which may say "Connected again" over it.
    if (changed?.length) void beat.then(() => tellChanged(changed));
  });
}

/** 78 Names the maps changed elsewhere, reads the shown one and puts the open tab back. */
async function tellChanged(changed: ChangedElsewhere[]) {
  const { words, mapID } = get();
  notice(
    changed
      .map((each) =>
        each.author
          ? filledIn(filledIn(words.changedBy, "map", each.name), "author", each.author)
          : filledIn(words.changedAway, "map", each.name),
      )
      .join(" "),
  );
  if (!mapID || !changed.some((each) => each.mapID === mapID)) return;
  try {
    const portable = await backend.map(mapID);
    if (mapID !== get().mapID) return;
    set({ portable });
    if (get().editing) set({ editEpoch: get().editEpoch + 1 });
  } catch {
    /* the next change reads it again */
  }
}

// MARK: - Reading the phone

// MARK: - The address

const LAST_MAP_KEY = "riki-map";

/** Moves to a screen: a new entry in the browser's history, or the one shown replaced. */
export function go(route: Route, { replace = false } = {}) {
  const address = pathOf(route) + location.hash;
  if (address !== location.pathname + location.hash) {
    // Next's router follows these and keeps its own state in the entry.
    if (replace) history.replaceState(null, "", address);
    else history.pushState(null, "", address);
  }
  followRoute(route);
}

/** The address the page opened at or was walked back to. */
export function readAddress() {
  followRoute(readRoute(location.pathname));
}

function followRoute(route: Route) {
  const open = openLayerOf({ route });
  if (open !== openLayerOf(get())) busy.arrival = open ?? null;
  // 151 The layer switcher is open exactly where the address says so, /maps/<map>/layers.
  set({
    route,
    editing: route.screen === "edit",
    switcherOpen: route.screen === "map" && route.panel === "layers",
    serverID: route.screen === "servers" ? (route.server ?? null) : null,
    serverPart: route.screen === "servers" ? (route.part ?? "layers") : "layers",
  });
  followSaved(route);
  const { device, mapID, styleID } = get();
  if (!device) return;
  const wanted = mapOf(route);
  const style = "style" in route ? route.style : undefined;
  if (wanted && wanted !== mapID && device.maps.some((each) => each.id === wanted)) void pickMap(wanted, style ?? null);
  else if (wanted === mapID && style && style !== styleID) pickStyle(style);
  else remember();
}

/** 366 The layer whose settings Edit map shows, in the ids' own upper case. */
export const openLayerOf = ({ route }: Pick<ViewerState, "route">): string | undefined =>
  route.screen === "edit" ? route.layer?.toUpperCase() : undefined;

/** 366 Whether `id` waits to be brought into view; `isLast` ends the wait. */
export function takeArrival(id: string, isLast: boolean): boolean {
  if (busy.arrival !== id.toUpperCase()) return false;
  if (isLast) busy.arrival = null;
  return true;
}

/** 366 An address naming what is not there moves to the nearest page that is, once that is known. */
export function settleAddress() {
  const { route, mapID, portable, picking, standing, editToken, edits, layerOptions } = get();
  if (standing !== "admitted" || picking || !portable || mapOf(route) !== mapID) return;
  const next = standingRoute(route, { portable, options: layerOptions, mayEdit: editToken != null || edits });
  if (next !== route) go(next, { replace: true });
}

const defaultStyleOf = (portable: Portable | null) => portable?.selectedStyleID || portable?.styles?.[0]?.id;

/** The address follows the map and style on screen; the style only when it is not the one a map opens on. */
function remember() {
  const { route, mapID, styleID, portable, device } = get();
  if (!mapID) {
    if (route.screen === "home" && device?.maps.length === 0) go({ screen: "maps" }, { replace: true });
    return;
  }
  const style = styleID && styleID !== defaultStyleOf(portable) ? styleID : undefined;
  if (route.screen === "home" && !route.modal) {
    go(style ? { screen: "map", map: mapID, style } : { screen: "map", map: mapID }, { replace: true });
  } else if (route.screen === "map" && (route.map !== mapID || route.style !== style)) {
    const moved = { ...route, map: mapID };
    if (style) moved.style = style;
    else delete moved.style;
    go(moved, { replace: true });
  } else if ("map" in route && route.map !== mapID) {
    go({ ...route, map: mapID }, { replace: true });
  }
}

function lastMap(): string | null {
  try {
    return localStorage.getItem(LAST_MAP_KEY);
  } catch {
    return null;
  }
}

export async function readDevice() {
  let device: Device;
  try {
    device = await backend.maps();
  } catch (error) {
    if (get().standing !== "admitted") return;
    set({ loadFailed: error instanceof Error ? error.message : String(error) });
    setTimeout(readDevice, failed(error) ? 30_000 : 5000);
    return;
  }
  set({ device, loadFailed: null });
  const { words, mapID, styleID, route } = get();
  document.title = `${device.name} · ${words.app}`;
  const named = (id: string | null | undefined) => device.maps.find((each) => each.id === id);
  const first = named(mapID || mapOf(route)) ?? named(lastMap()) ?? device.maps[0];
  const style = "style" in route ? route.style : undefined;
  if (first) await pickMap(first.id, styleID || style || null);
  else remember();
  void readPictures();
  mapControl()?.watchPhone(device.sharesLocation === true);
  set({ sharesLocation: device.sharesLocation === true });
}

function picturesOf(portable: Portable | null): Pictures {
  const url = (data?: string | null) => (data ? `data:image/jpeg;base64,${data}` : null);
  return {
    preview: url(portable?.previewPicture),
    icon: url(portable?.iconPicture),
    symbol: portable?.symbol,
    tint: portable?.iconTintHex,
  };
}

function keepPictures(id: string, pictures: Pictures) {
  set({ pictures: new Map(get().pictures).set(id, pictures) });
}

/** A map's picture is in its portable copy; read once each, after the list stands. */
async function readPictures() {
  for (const shared of get().device?.maps ?? []) {
    if (get().pictures.has(shared.id)) continue;
    try {
      keepPictures(shared.id, picturesOf(await backend.map(shared.id)));
    } catch {
      keepPictures(shared.id, {});
    }
  }
}

export async function pickMap(id: string, styleID: string | null) {
  busy.layerOptions = null;
  if (id !== get().mapID) stopGP();
  try {
    localStorage.setItem(LAST_MAP_KEY, id);
  } catch {
    /* the first map next time */
  }
  set({
    picking: true,
    mapID: id,
    addedLanguages: new Set(),
    startKind: null,
    startFound: null,
    coverage: null,
    coverageShown: false,
    coverageOpen: new Map(),
    packages: null,
    addingPackages: false,
    switches: null,
    offline: null,
    offlineAsk: null,
    offlineOpen: false,
    esri: null,
    esriOpen: null,
    otherLayers: null,
    copyTicks: new Set(),
    serverPicks: new Map(),
    serverTuning: null,
    serviceRead: null,
    layerOptions: null,
    originsOpen: new Set(),
  });
  let portable: Portable | null = null;
  try {
    portable = await backend.map(id);
    keepPictures(id, picturesOf(portable));
  } catch {
    /* drawn with nothing to edit */
  }
  if (get().mapID !== id) return;
  set({ portable, picking: false });
  const styles = portable?.styles ?? [];
  const wanted = styles.find((style) => style.id === styleID);
  pickStyle(wanted ? wanted.id : portable?.selectedStyleID || styles[0]?.id || null);
}

/** A style is an arrangement of the same layers: what it hides, the rest drawn. */
export function pickStyle(styleID: string | null) {
  const { portable } = get();
  const style = (portable?.styles ?? []).find((each) => each.id === styleID);
  const hidden =
    style?.arrangement?.hidden ?? (portable?.stack ?? []).filter((layer) => !layer.isEnabled).map((layer) => layer.id);
  set({ styleID, hidden: new Set(hidden) });
  drawStyle();
}

export function drawStyle() {
  const state = get();
  if (!shownMapOf(state) || state.standing !== "admitted") return;
  remember();
  mapControl()?.draw();
}

export function setLayerShown(id: string, isShown: boolean) {
  const hidden = new Set(get().hidden);
  if (isShown) hidden.delete(id);
  else hidden.add(id);
  set({ hidden });
  drawStyle();
}

// MARK: - Split view

/** AEzw Turned on, it opens with a map other than the one shown, if the phone shares one. */
export function showSplit(shown: boolean) {
  const { split, device, mapID } = get();
  set({ split: { ...split, shown } });
  const other = device?.maps.find((each) => each.id !== mapID) ?? device?.maps[0];
  if (shown && !split.mapID && other) {
    void pickSplitMap(other.id);
    return;
  }
  mapControl()?.drawSplit();
}

export async function pickSplitMap(id: string) {
  set({ split: { ...get().split, mapID: id, portable: null, hidden: new Set() } });
  let portable: Portable | null = null;
  try {
    portable = await backend.map(id);
  } catch {
    /* drawn as the phone keeps it */
  }
  if (get().split.mapID !== id) return;
  set({ split: { ...get().split, portable, hidden: new Set(hiddenIn(portable, portable?.selectedStyleID ?? null)) } });
  mapControl()?.drawSplit();
}

export function setSplitLayerShown(id: string, isShown: boolean) {
  const hidden = new Set(get().split.hidden);
  if (isShown) hidden.delete(id);
  else hidden.add(id);
  set({ split: { ...get().split, hidden } });
  mapControl()?.drawSplit();
}

export function moveSplit(at: number) {
  set({ split: { ...get().split, at } });
  mapControl()?.placeSplit();
}

/** What a style leaves out; with none, the layers switched off. */
function hiddenIn(portable: Portable | null, styleID: string | null): string[] {
  const styles = portable?.styles ?? [];
  const style = styles.find((each) => each.id === styleID) ?? styles[0];
  return (
    style?.arrangement?.hidden ?? (portable?.stack ?? []).filter((layer) => !layer.isEnabled).map((layer) => layer.id)
  );
}

// MARK: - The side bar

export function showSide(sideShown: boolean) {
  set({ sideShown });
  try {
    localStorage.setItem(SIDE_KEY, sideShown ? "1" : "0");
  } catch {
    /* kept for this visit only */
  }
  setTimeout(() => mapControl()?.resize(), 220);
}

export const toggleSide = () => showSide(!get().sideShown);

// MARK: - Search and places

export function showPlace(place: Place | null) {
  const { route, place: was } = get();
  clearTimeout(busy.placeLive);
  set({ place });
  if (place?.found.some((one) => one.layerID && one.details?.live)) {
    busy.placeLive = setTimeout(() => void readLive(place), PLACE_LIVE_EVERY);
  }
  if (place || !was?.saved) return;
  set({ savedShape: null });
  drawSaved();
  if (route.screen === "saved" && route.id) go({ screen: "saved" }, { replace: true });
}

/** 130 An open panel of a live layer reads the layer's live answer again and asks for the feature's Details anew,
 * which is what renews the pill's age; the phone's `details` only words the values it is given. */
async function readLive(shown: Place) {
  const { mapID, editing: isEditing, route } = get();
  if (!mapID || get().place !== shown) return;
  if (isEditing || ["details", "assets", "data", "settings"].includes(route.screen)) return showPlace(shown);
  const box = mapControl()?.box();
  let at: [number, number] = [shown.lng, shown.lat];
  const found = await Promise.all(
    shown.found.map(async (one) => {
      if (!one.layerID || !one.details?.live) return one;
      let properties = one.properties;
      try {
        const answer =
          box?.length === 4
            ? await backend.live(mapID, one.layerID, box.map((value) => value.toFixed(5)).join(","))
            : null;
        const same = sameFeature(one.properties, answer, [shown.lng, shown.lat]);
        if (!same?.properties) return one;
        properties = same.properties;
        at = pointOn(same.geometry) ?? at;
        const details = await backend.details(mapID, one.layerID, textValues(properties));
        return details ? { ...one, properties, details, asked: Date.now() } : one;
      } catch {
        return one;
      }
    }),
  );
  if (get().place !== shown) return;
  showPlace({ found, lng: at[0], lat: at[1] });
}

const SEARCH_WAIT = 250;

/** 100 The words typed: the map's own names at once, the phone's places when it may be asked; "" ends it. */
export function search(text: string) {
  const { mapID, route } = get();
  const typed = text.trim();
  if (!mapID) return;
  if (!typed) {
    set({ nameHits: null, foundPlaces: null });
    if (route.screen === "search") go({ screen: "map", map: mapID }, { replace: true });
    return;
  }
  go({ screen: "search", map: mapID, text: typed }, { replace: route.screen === "search" });
  const point = coordinatesIn(typed);
  set({
    nameHits: point
      ? [{ name: typed, layer: get().words.coordinates, lat: point[0], lng: point[1], properties: {} }]
      : findNames(mapControl()?.namedFeatures() ?? [], typed),
    foundPlaces: null,
  });
  clearTimeout(busy.search);
  busy.search = setTimeout(() => void askPlaces(mapID, typed, point != null), SEARCH_WAIT);
}

/** 129 The phone's places search, with the centre of the map; where the phone has none, the cities of an editing browser. */
async function askPlaces(mapID: string, typed: string, isPoint: boolean) {
  const stands = () => {
    const now = get().route;
    return get().mapID === mapID && now.screen === "search" && now.text === typed;
  };
  if (!isPoint && !busy.noPlacesSearch.has(mapID)) {
    if (!worthAsking(typed)) return;
    try {
      const centre = mapControl()?.camera();
      const places = await backend.search(mapID, typed, centre ? { lat: centre.lat, lng: centre.lng } : null);
      if (places) {
        if (stands())
          set({ nameHits: withPhoneHits(get().nameHits ?? [], places), foundPlaces: indexedPlaces(places) });
        return;
      }
      busy.noPlacesSearch.add(mapID);
    } catch {
      return;
    }
  }
  if (!get().editToken || !offers("places")) return;
  const answer = await editing(() => backend.startPlaces("city", typed), { quiet: true });
  if (answer?.ok && stands()) set({ foundPlaces: answer.value });
}

/** 100 Latitude and longitude typed as people write them, "48.1486, 17.1077". */
export function coordinatesIn(typed: string): [number, number] | null {
  const match = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(typed);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
}

/** 100 A name found: the map goes there and the panel shows what it carries. */
export function openHit(hit: NameHit) {
  if (hit.box) mapControl()?.flyTo(hit.lng, hit.lat, hit.box);
  else mapControl()?.flyTo(hit.lng, hit.lat);
  const shown: Place = {
    found: [{ properties: hit.properties, layer: hit.layer, ...(hit.layerID ? { title: hit.name } : {}) }],
    lng: hit.lng,
    lat: hit.lat,
  };
  showPlace(shown);
  if (hit.layerID) void wearDetails(shown, hit.layerID);
}

/** 129 A feature of the map's own wears its layer's Details, as a tap's card does. */
async function wearDetails(shown: Place, layerID: string) {
  const { mapID } = get();
  const [first] = shown.found;
  if (!mapID || !first) return;
  const values = Object.fromEntries(Object.entries(first.properties).map(([key, value]) => [key, String(value)]));
  let details: DetailsSheet | null;
  try {
    details = await backend.details(mapID, layerID, values);
  } catch {
    return;
  }
  if (details && get().place === shown) showPlace({ ...shown, found: [{ ...first, details }] });
}

/** 100 A place the phone found: the map frames it, and one of the phone's search opens in the panel. */
export function openFound(found: FoundPlace) {
  const { start } = found;
  const box = start.box
    ? ([start.box.minLon, start.box.minLat, start.box.maxLon, start.box.maxLat] as [number, number, number, number])
    : undefined;
  if (start.longitude == null || start.latitude == null) return;
  mapControl()?.flyTo(start.longitude, start.latitude, box);
  if (!found.properties) return;
  showPlace({
    found: [
      { properties: found.properties, layer: "", title: found.title, ...(found.kind ? { kind: found.kind } : {}) },
    ],
    lng: start.longitude,
    lat: start.latitude,
  });
}

// MARK: - 135 Saved

/** The screen reads the phone's saved places afresh each time it opens; any other screen clears the map. */
function followSaved(route: Route) {
  if (route.screen === "saved") {
    if (!busy.inSaved) void loadSaved();
    busy.inSaved = true;
    return;
  }
  busy.inSaved = false;
  if (get().place?.saved) set({ place: null });
  if (get().savedShape) set({ savedShape: null });
  drawSaved();
}

export async function loadSaved() {
  if (busy.saved || !offers("saved") || !get().editToken) return;
  busy.saved = true;
  const answer = await editing(() => backend.saved(), { quiet: true });
  busy.saved = false;
  if (!answer) return;
  if (!answer.ok) {
    if (answer.status === 404) set({ savedReadable: false });
    return;
  }
  set({ saved: answer.value, savedReadable: true });
  const { route } = get();
  if (route.screen !== "saved") return;
  drawSaved();
  if (route.id) void showSavedRow(route.id);
}

// MARK: - 308 Saved edits

/** An edit's answer says what changed: the listing, the open place and the map take it in. */
function takeSaved(changed: SavedChanged) {
  const { saved, place, savedFilter } = get();
  if (!saved) return;
  const next = mergeSaved(saved, changed);
  const folder = savedFilter.folder;
  set({
    saved: next,
    savedFilter:
      next.folders.some((each) => each.id === folder) || folder === ALL_SAVED || folder === "unfiled"
        ? savedFilter
        : { ...savedFilter, folder: ALL_SAVED },
  });
  const open = place?.saved;
  if (open) {
    const now = next.features.find((each) => each.id === open.id);
    if (now) set({ place: { ...place, saved: now } as Place });
    else showPlace(null);
  }
  drawSaved();
}

/** Sends one edit, and takes in what the phone says changed; false once its words for a refusal are shown. */
async function savedEdited(asking: () => Promise<Answer<SavedChanged>>): Promise<boolean> {
  const changed = told(await editing(asking));
  if (!changed) return false;
  takeSaved(changed);
  return true;
}

export const changeSaved = (id: string, change: SavedChange) => savedEdited(() => backend.savedEdit(id, change));
export const moveSaved = (ids: string[], folder: string | null) => savedEdited(() => backend.savedMove(ids, folder));
export const deleteSaved = (ids: string[]) => savedEdited(() => backend.savedDelete(ids));
export const addSavedFolder = (name: string) => savedEdited(() => backend.savedNewFolder(name));
export const renameSavedFolder = (id: string, name: string) => savedEdited(() => backend.savedRenameFolder(id, name));
export const deleteSavedFolder = (id: string, keepFeatures: boolean) =>
  savedEdited(() => backend.savedDeleteFolder(id, keepFeatures));
export const copySaved = (id: string, folder: string | null) =>
  savedEdited(async () => (await backend.savedCopy?.(id, folder)) ?? { ok: false, status: 404, said: "" });
export const importSaved = (ask: SavedImportAsk) =>
  savedEdited(async () => (await backend.savedImport?.(ask)) ?? { ok: false, status: 404, said: "" });
/** 318 What the file holds, for the import form; null once the phone's words for a refusal are shown. */
export async function previewSavedImport(ask: SavedImportAsk): Promise<SavedImportPreview | null> {
  return told(
    await editing(async () => (await backend.savedImportPreview?.(ask)) ?? { ok: false, status: 404, said: "" }),
  );
}
export const exportSaved = (format: SavedFormat, which: { folder?: string; ids?: string[] }) =>
  saveFrom(async () => (await backend.savedExport?.(format, which)) ?? { ok: false, status: 404, said: "" });

/** The icons a mark may be, asked once; the picker waits for them. */
export async function loadSavedMarks() {
  if (get().savedMarks || busy.savedMarks) return;
  busy.savedMarks = true;
  const answer = await editing(() => backend.savedMarks(), { quiet: true });
  busy.savedMarks = false;
  if (answer?.ok) set({ savedMarks: answer.value });
}

/** The marks of the points the filters leave, and the opened shape, on the map; none off the screen. */
export function drawSaved() {
  const { saved, savedFilter, route, savedShape } = get();
  if (route.screen !== "saved" || !saved) {
    if (busy.savedDrawn) mapControl()?.showSaved(null, null);
    busy.savedDrawn = false;
    return;
  }
  busy.savedDrawn = true;
  const marks = shownSaved(saved.features, savedFilter)
    .filter((row) => row.kind === "point")
    .map((row) => ({ id: row.id, lng: row.longitude, lat: row.latitude, ink: row.ink }));
  mapControl()?.showSaved(marks, savedShape);
}

export function setSavedFilter(more: Partial<SavedFilter>) {
  set({ savedFilter: { ...get().savedFilter, ...more } });
  drawSaved();
}

/** A row picked: the address names it, the map goes there and the panel words it. */
export function openSaved(row: SavedRow) {
  go({ screen: "saved", id: row.id });
  void showSavedRow(row.id);
}

async function showSavedRow(id: string) {
  const row = get().saved?.features.find((each) => each.id === id);
  if (!row) return;
  const asked = ++busy.savedAsked;
  let shape: SavedShape["geometry"] | null = null;
  if (row.kind !== "point") {
    const answer = await editing(() => backend.savedFeature(id), { quiet: true });
    if (asked !== busy.savedAsked) return;
    shape = answer?.ok ? answer.value.geometry : null;
  }
  set({ savedShape: shape, place: { found: [], lng: row.longitude, lat: row.latitude, saved: row } });
  drawSaved();
  mapControl()?.flyTo(row.longitude, row.latitude, savedBox(row));
}

/** 94 One of Edit map's tabs, in the address as the design's routes have it. */
export function showEditTab(tab: EditTab) {
  const { mapID } = get();
  if (mapID) go({ screen: "edit", map: mapID, tab });
}

export function showSwitcher(isOpen: boolean) {
  const { route } = get();
  if (route.screen !== "map") {
    set({ switcherOpen: isOpen });
    return;
  }
  const next = { ...route };
  if (isOpen) next.panel = "layers";
  else delete next.panel;
  go(next, { replace: true });
}
export const toggleMapCard = () => set({ mapCardOpen: !get().mapCardOpen });
export const showSideStyles = (sideStyles: boolean) => set({ sideStyles });
/** 97 New map's window, over the screen it was opened from; its address is /new. */
export const openNewMap = () => go({ ...get().route, modal: { kind: "new" } });

export function closeModal() {
  const { route } = get();
  if (!route.modal) return;
  const under: Route = { ...route };
  delete under.modal;
  const { mapID } = get();
  go(under.screen === "home" && mapID ? { screen: "map", map: mapID } : under);
}

/** Edit map opens on its first tab; Done goes back to the map it edits. */
export function showEdit(editing: boolean) {
  const { mapID, route } = get();
  if (editing) {
    set({ originsOpen: new Set() });
    if (mapID) go({ screen: "edit", map: mapID, tab: "layers" });
    showSide(true);
    return;
  }
  if (route.screen === "edit") go({ screen: "map", map: route.map });
  else set({ editing: false });
  const page = document.getElementById("editPage");
  if (page?.contains(document.activeElement)) {
    // A field left focused off screen drags the side bar after it.
    (document.activeElement as HTMLElement).blur();
    document.getElementById("side")?.scrollTo({ left: 0 });
  }
}

// MARK: - The edit password

/** The phone counts wrong guesses; after five it stops listening for ten minutes. */
export async function checkKey(typed: string) {
  const key = typedKey(typed);
  if (!key) return;
  let answer: Answer<{ token: string }>;
  try {
    answer = await backend.unlock(key);
  } catch {
    away();
    return;
  }
  if (answer.ok) {
    keepToken(answer.value.token);
  } else {
    keepToken(null);
    const { words } = get();
    notice(answer.status === 429 ? words.tooManyTries : words.wrongPassword);
  }
  // The key leaves the address, and the history, once the phone has answered it.
  if (get().route.screen === "unlock") {
    busy.addressKey = null;
    go({ screen: "home" }, { replace: true });
  }
}

/** 92 The token the phone gave once it was scanned and said yes. */
export function allowEditing(token: string) {
  keepToken(token);
}

function keepToken(token: string | null) {
  const changed = (token || null) !== get().editToken;
  set({ editToken: token || null });
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* kept for this page only */
  }
  // 416 what the phone draws depends on the key
  if (changed) {
    mapControl()?.draw();
    mapControl()?.drawSplit();
    void rereadForKey();
  }
}

/** 418 The lists depend on the key too: what the other one read goes. */
async function rereadForKey() {
  const locked = !get().editToken;
  const { route } = get();
  clearTimeout(busy.search);
  set({ pictures: new Map() });
  if (locked) {
    set({ nameHits: null, foundPlaces: null });
    if (get().place && !get().place?.saved) showPlace(null);
    if (route.screen === "search") go({ screen: "map", map: route.map }, { replace: true });
  }
  if (get().standing !== "admitted" || !get().device) return;
  await refreshDevice();
  await Promise.all([rereadShown(locked), rereadSplit(locked)]);
  void readPictures();
  const now = get().route;
  if (!locked && now.screen === "search") search(now.text);
}

/** What `now` hides: the browser's own switches, and the style's for layers new to it. */
function hiddenAfter(hidden: Set<string>, was: Portable | null, now: Portable, styleID: string | null) {
  const had = new Set(was?.stack?.map((layer) => layer.id));
  const more = hiddenIn(now, styleID).filter((id) => !had.has(id) && !hidden.has(id));
  return more.length ? new Set([...hidden, ...more]) : hidden;
}

async function rereadShown(locked: boolean) {
  const { mapID, picking } = get();
  if (!mapID || picking) return;
  const portable = await backend.map(mapID).catch(() => null);
  if (get().mapID !== mapID || (!portable && !locked)) return;
  const { hidden, styleID, portable: was } = get();
  const next = portable ? hiddenAfter(hidden, was, portable, styleID) : hidden;
  set({ portable, hidden: next });
  if (next !== hidden) mapControl()?.draw();
}

async function rereadSplit(locked: boolean) {
  const { mapID } = get().split;
  if (!mapID) return;
  const portable = await backend.map(mapID).catch(() => null);
  const { split } = get();
  if (split.mapID !== mapID || (!portable && !locked)) return;
  const styleID = portable?.selectedStyleID ?? null;
  const next = portable ? hiddenAfter(split.hidden, split.portable, portable, styleID) : split.hidden;
  set({ split: { ...split, portable, hidden: next } });
  if (next !== split.hidden) mapControl()?.drawSplit();
}

backend.useToken(() => get().editToken);

/**
 * Asks something that needs the edit password: null when the phone can't be reached or the
 * token went stale, which sends the browser back to the password.
 */
export async function editing<T>(asking: () => Promise<Answer<T>>, { quiet = false } = {}): Promise<Answer<T> | null> {
  let answer: Answer<T>;
  try {
    answer = await asking();
  } catch (error) {
    if (error instanceof CoreNotReady) {
      if (!quiet) notice(get().words.coreNotReady);
    } else if (error instanceof NotOnSite) {
      if (!quiet) notice(get().words.notOnSite);
    } else if (!quiet) away();
    return null;
  }
  if (!answer.ok && answer.status === 401) {
    keepToken(null);
    if (get().editing) showEdit(false);
    notice(get().words.passwordAgain);
    return null;
  }
  return answer;
}

/** The value, or null once the phone's words for a refusal are shown. */
export function told<T>(answer: Answer<T> | null): T | null {
  if (!answer) return null;
  if (answer.ok) return answer.value;
  notice(answer.said);
  return null;
}

// MARK: - Edit map

async function refreshDevice() {
  try {
    set({ device: await backend.maps() });
  } catch {
    /* names wait */
  }
}

/** Sends one change; the phone answers with the map as it now stands. */
export async function change(edit: Edit, refused?: (said: string) => void): Promise<boolean> {
  const { editToken, styleID, mapID } = get();
  if (!editToken || !mapID) return false;
  const answer = await editing(() => backend.change(mapID, styleID, edit));
  if (!answer) return false;
  if (!answer.ok && refused) {
    // 142 A field that shows the phone's words itself keeps what is typed.
    refused(answer.said);
    return false;
  }
  if (!answer.ok) {
    notice(
      answer.status === 409 && /layers/i.test(answer.said)
        ? get().words.layerCap
        : answer.status === 412
          ? get().words.changeRefused
          : answer.said,
    );
    set({ editEpoch: get().editEpoch + 1 });
    // the phone no longer offers what was picked, so its list has moved on
    if (answer.status === 409 && edit.kind === "layerOptions") await rereadLayerOptions();
    return false;
  }
  const portable = answer.value;
  set({ portable });
  // 332 Shown at once; the phone's next listing carries its own word and wins.
  const { device } = get();
  if (device) set({ device: markChangedHere(device, mapID) });
  if (mapID) keepPictures(mapID, picturesOf(portable));
  await refreshDevice();
  const stands = (portable.styles ?? []).some((style) => style.id === get().styleID);
  pickStyle(stands ? get().styleID : (portable.selectedStyleID ?? null));
  if (get().switches) await loadSwitches();
  return true;
}

/** 377 An undone map is taken in as an edit's answer is, and every field and card read again. */
export async function takeUndone(mapID: string, portable: Portable) {
  if (get().mapID !== mapID) return;
  set({ portable, coverage: null });
  keepPictures(mapID, picturesOf(portable));
  const { device } = get();
  if (device) set({ device: markChangedHere(device, mapID) });
  await refreshDevice();
  const stands = (portable.styles ?? []).some((style) => style.id === get().styleID);
  pickStyle(stands ? get().styleID : (portable.selectedStyleID ?? null));
  if (get().switches) await loadSwitches();
  if (get().layerOptions) await rereadLayerOptions();
  set({ editEpoch: get().editEpoch + 1 });
}

/** 50 Availability and the Styles card's rows, read again after each change they may follow. */
export async function loadSwitches() {
  const { mapID } = get();
  if (!mapID) return;
  const answer = await editing(() => backend.switches(mapID), { quiet: true });
  if (answer?.ok && mapID === get().mapID) set({ switches: answer.value });
}

/** 50 Grouping mixed sources reorders the layers, so it asks first, as Edit map does. */
export function groupByOrigin(groups: boolean) {
  const { words, switches } = get();
  if (groups && switches?.groupingReorders && !confirm(`${words.groupAsk}\n\n${words.groupReorders}`)) {
    set({ editEpoch: get().editEpoch + 1 });
    return Promise.resolve(false);
  }
  return change({ kind: "groupByOrigin", groups });
}

/** 50 A style moved one place up or down the list, as the styles' page drags it. */
export function moveStyle(id: string, by: number) {
  const styles = (get().portable?.styles ?? []).map((style) => style.id);
  const from = styles.indexOf(id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= styles.length) return Promise.resolve(false);
  styles.splice(from, 1);
  styles.splice(to, 0, id);
  return change({ kind: "styleOrder", styles });
}

// MARK: - A new map

async function madeBy(asking: () => Promise<Answer<{ id: string }>>) {
  const made = told(await editing(asking));
  if (!made) return false;
  await refreshDevice();
  await pickMap(made.id, null);
  go({ screen: "map", map: made.id });
  return true;
}

export const makeMap = (name: string) => madeBy(() => backend.newMap(name));

/** 413 The built-in maps to add; none from a phone or a target that offers none. */
export async function builtInMaps(): Promise<BuiltInMap[]> {
  const ask = backend.builtInMaps;
  if (!ask || !get().builtInOffered || !get().editToken) return [];
  const answer = await editing(() => ask(), { quiet: true });
  return answer?.ok ? answer.value : [];
}

export async function addBuiltInMap(id: string) {
  const add = backend.addBuiltInMap;
  return add ? madeBy(() => add(id)) : false;
}

/** 52 The Maps list moved, sorted or folded; the phone answers with the list as it now stands. */
export async function shelve(shelving: Shelving): Promise<boolean> {
  if (!get().editToken) return false;
  const device = told(await editing(() => backend.shelve(shelving)));
  if (!device) return false;
  set({ device });
  return true;
}

export const importMap = (file: File) => madeBy(() => backend.importMap(file));

/** 50 Edit map's Duplicate: the copy opens, as a new map does. 148 A card's More names the map it copies. */
export const duplicateMap = (id?: string) => madeBy(() => backend.duplicateMap(id ?? get().mapID ?? ""));

/** 62 The Maps sheet's Delete, the name typed; the page goes back to the Maps list. */
export async function deleteMap(name: string, id?: string): Promise<boolean> {
  const { editToken, mapID } = get();
  const target = id ?? mapID;
  if (!editToken || !target) return false;
  const answer = await editing(() => backend.deleteMap(target, name));
  if (!answer) return false;
  if (!answer.ok) {
    notice(answer.said);
    return false;
  }
  if (target === mapID) {
    set({ mapID: null, styleID: null, portable: null, switches: null, layerOptions: null, coverage: null });
  }
  await refreshDevice();
  go({ screen: "maps" });
  return true;
}

export const exportMap = (id?: string) => saveFrom(() => backend.exportMap(id ?? get().mapID ?? ""));

/** 2997 The phone's servers as Share servers writes them, keys left on the phone. */
export const exportServers = () => saveFrom(() => backend.exportServers());

/** 27 One server alone, as its page's Sharing part exports it on the phone. */
export const exportServer = (id: string) => saveFrom(() => backend.exportServers(id));

/** 27 A server's page opens on Layers, as the phone's does. */
export function openServer(id: string | null) {
  if (id) {
    go({ screen: "servers", server: id, part: "layers" });
    showSide(true);
  } else {
    go({ screen: "servers" });
  }
}

/** 186 A server's own layer page, opened off its Layers as the phone's row opens it. */
export function openServerLayer(server: string, layer: ServerLayerKey | null) {
  go(layer ? { screen: "servers", server, part: "layers", layer } : { screen: "servers", server, part: "layers" });
}

/** 190 As the app's Read again: the layer's address asked with the phone's keys; a refusal is no reply. */
export async function readServerLayer(server: string, { layer, service }: ServerLayerKey): Promise<ServerPreviewRead> {
  const answer = await editing(() => backend.serverPreview(server, layer, service));
  return answer?.ok ? answer.value : { works: false, said: answer?.said ?? "" };
}

/** 190 One tile of the picture, drawn by the phone with its keys; null when it has none, undefined when it did not answer. */
export async function serverPreviewTile(
  server: string,
  { layer, service }: ServerLayerKey,
  tile: { z: number; x: number; y: number },
  take?: string,
): Promise<Blob | null | undefined> {
  const answer = await editing(() => backend.serverPreviewTile(server, layer, service, tile, take), { quiet: true });
  if (answer?.ok) return answer.value;
  return answer?.status === 404 ? null : undefined;
}

export async function loadServerLayer(
  server: string,
  { layer, service }: ServerLayerKey,
): Promise<ServerLayerPage | null> {
  return told(await editing(() => backend.serverLayer(server, layer, service)));
}

/** 294 The look the app's Edit layer shows for an API server's layer; null where the phone cannot give it. */
export async function loadServerLook(server: string, { layer, service }: ServerLayerKey): Promise<boolean> {
  const answer = await editing(() => backend.serverLook(server, layer, service), { quiet: true });
  if (!answer?.ok || !Array.isArray(answer.value.sections)) return false;
  set({ serverLook: { server, layer, service, look: answer.value } });
  return true;
}

export function closeServerLook() {
  set({ serverLook: null });
}

/** 294 One change of the look; a refusal is said and the look read again as the phone holds it. */
async function changeServerLook(fields: Record<string, string>): Promise<boolean> {
  const held = get().serverLook;
  if (!held) return false;
  const { server, layer, service, look } = held;
  const answer = await editing(() =>
    backend.changeServerLook(server, layer, service, { layer: look.layer, ...fields }),
  );
  if (!answer) return false;
  if (!answer.ok) {
    notice(answer.said);
    set({ editEpoch: get().editEpoch + 1 });
    return false;
  }
  if (get().serverLook?.server === server && get().serverLook?.layer === layer) {
    set({ serverLook: { server, layer, service, look: answer.value }, serverLookEpoch: get().serverLookEpoch + 1 });
  }
  return true;
}

export function showServerPart(part: ServerPart) {
  const { route } = get();
  if (route.screen === "servers" && route.server) go({ screen: "servers", server: route.server, part });
  else set({ serverPart: part });
}

/** The address, camera and all, copied for whoever it is sent to. */
export const shareAddress = () => copyText(location.href);

/** 59 Copied, and said so, as the page copies its own address. */
export async function copyText(text: string, said?: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // A phone's plain address is no secure context, so there is no clipboard API.
    const field = document.createElement("textarea");
    field.value = text;
    document.body.append(field);
    field.select();
    document.execCommand("copy");
    field.remove();
  }
  notice(said ?? get().words.linkCopied);
}

/** The map a click in a list opens; the address names it. */
export const openMap = (id: string) => go({ screen: "map", map: id });

/** The phone adds the servers it lacks and answers with them all. */
export async function importServers(file: File) {
  const servers = told(await editing(() => backend.importServers(file)));
  if (servers) set({ servers });
}

async function saveFrom(asking: () => Promise<Answer<Saved>>) {
  const answer = await editing(asking);
  if (!answer?.ok) return;
  const { blob, name } = answer.value;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function removeLayer(layer: StackLayer) {
  if (confirm(get().words.removeAsk.replace("{name}", layer.name)))
    void change({ kind: "removeLayer", layer: layer.id });
}

// MARK: - A layer's options

export async function loadLayerOptions() {
  const { mapID } = get();
  if (!mapID || busy.layerOptions === mapID) return;
  busy.layerOptions = mapID;
  // Offered once it answers.
  const answer = await editing(() => backend.layerOptions(mapID), { quiet: true });
  if (answer?.ok && get().mapID === mapID) set({ layerOptions: answer.value });
  busy.layerOptions = null;
}

export function toggleOrigin(key: string) {
  const originsOpen = new Set(get().originsOpen);
  if (!originsOpen.delete(key)) originsOpen.add(key);
  set({ originsOpen });
}

export function openOrigin(key: string) {
  if (!get().originsOpen.has(key)) toggleOrigin(key);
}

/** 366 A part takes the place of the one before, so Back leaves the layer in one step. */
export function showLayerPart(layer: string, part: LayerPart) {
  const { mapID } = get();
  if (mapID) go({ screen: "edit", map: mapID, tab: "layers", layer, part }, { replace: true });
}

/** 366 Opens a layer's settings at their address, or goes back to the list from them. */
export function toggleOptions(layer: string) {
  const { mapID } = get();
  if (!mapID) return;
  if (openLayerOf(get()) === layer.toUpperCase()) {
    showEditTab("layers");
    return;
  }
  go({ screen: "edit", map: mapID, tab: "layers", layer, part: "general" });
  // The row pressed is in view already.
  busy.arrival = null;
}

/** Read again with the last answer left on screen, so an open panel does not blink out. */
async function rereadLayerOptions() {
  const { mapID, layerOptions } = get();
  if (!mapID || !layerOptions) return;
  const asked = ++busy.optionsAsked;
  const answer = await editing(() => backend.layerOptions(mapID), { quiet: true });
  if (answer?.ok && get().mapID === mapID && asked === busy.optionsAsked) set({ layerOptions: answer.value });
}

/** 260 A layer's pictures; null where the phone keeps none or cannot be reached. */
export async function loadAssets(layerID: string): Promise<AssetListing | null> {
  const { mapID } = get();
  if (!mapID || !backend.assets) return null;
  const answer = await editing(() => backend.assets!(mapID, layerID), { quiet: true });
  return answer?.ok ? answer.value : null;
}

/** 260 One change to the pictures; a rename or delete reaches the layout, so that is read again. */
export async function changeAssets(
  layerID: string,
  ask: (mapID: string, layerID: string) => Promise<Answer<AssetListing>> | undefined,
): Promise<AssetListing | null> {
  const { mapID } = get();
  if (!mapID) return null;
  const answer = await editing(async () => (await ask(mapID, layerID)) ?? { ok: false, status: 404, said: "" });
  const listing = told(answer);
  if (listing) await rereadLayerOptions();
  return listing;
}

/** Every choice goes into each style, so the phone's list is read again. */
async function sendDrawn(fields: Record<string, string>) {
  // 294 an API server's layer look takes the same changes, kept on the server and not in a map
  if (get().serverLook) {
    await changeServerLook(fields);
    return;
  }
  if (await change({ kind: "layerOptions", fields })) await rereadLayerOptions();
}

/** 391 Counted until the phone has answered and been read again, for `useSentValue`. */
export async function setDrawn(fields: Record<string, string>) {
  const { optionAsks } = get();
  set({ optionAsks: { ...optionAsks, waiting: optionAsks.waiting + 1 } });
  try {
    await sendDrawn(fields);
  } finally {
    const { waiting, round } = get().optionAsks;
    set({ optionAsks: waiting > 1 ? { waiting: waiting - 1, round } : { waiting: 0, round: round + 1 } });
  }
}

/** 69 The signs' key, the phone picking the country under the view unless one is asked. */
export async function loadRoadSigns(ask: RoadSignsAsk): Promise<RoadSigns | null> {
  const { mapID } = get();
  if (!mapID) return null;
  const camera = mapControl()?.camera();
  const near = camera ? `${camera.lng.toFixed(4)},${camera.lat.toFixed(4)}` : undefined;
  const answer = await editing(() => backend.roadSigns(mapID, { near, ...ask }), { quiet: true });
  return answer?.ok ? answer.value : null;
}

/** 69 A picture the phone draws, a road sign among them. */
export const iconURL = (name: string) => backend.iconURL(name);

/** 60 Test on a layer's Network settings: the phone asks the address and says what came back. */
export async function testLayer(layerID: string): Promise<LayerTest | null> {
  const { mapID, serverLook } = get();
  // 302 an API server's layer look is asked on its server's page, where no map is open
  if (!mapID && !serverLook) return null;
  const answer = await editing(() =>
    serverLook
      ? backend.testServerLook(serverLook.server, serverLook.layer, serverLook.service)
      : backend.testLayer(mapID!, layerID),
  );
  if (!answer) return null;
  return answer.ok ? answer.value : { reachable: false, said: answer.said };
}

/** A refused layout change reads the layout again: the phone's may have moved on. */
async function sendLayout(fields: Record<string, string>) {
  // 302 the look's layout is kept on its server and read back whole, as a drawn option is
  if (get().serverLook) {
    await changeServerLook(fields);
    return;
  }
  await change({ kind: "layerDetails", fields });
  await rereadLayerOptions();
}

/** 375 Counted until the phone has answered and been read again, for `useSentCard`. */
export async function setLayout(fields: Record<string, string>) {
  const { layoutAsks } = get();
  set({ layoutAsks: { ...layoutAsks, waiting: layoutAsks.waiting + 1 } });
  try {
    await sendLayout(fields);
  } finally {
    const { waiting, round } = get().layoutAsks;
    set({ layoutAsks: waiting > 1 ? { waiting: waiting - 1, round } : { waiting: 0, round: round + 1 } });
  }
}

// MARK: - Add layer

/** 368 Read anew each time: a layer deleted since is offered again. */
export const toggleAddingPackages = () =>
  set({ addingPackages: !get().addingPackages, packages: null, otherLayers: null, copyTicks: new Set() });

export async function loadPackages() {
  const { mapID } = get();
  if (!mapID || busy.packages === mapID) return;
  busy.packages = mapID;
  const answer = await editing(() => backend.packages(mapID));
  busy.packages = null;
  if (!answer?.ok || get().mapID !== mapID) return;
  set({ packages: answer.value, packageTicks: new Set(answer.value.ticked) });
}

const avalancheTicks = () =>
  (get().packages?.avalanche?.continents?.items ?? []).filter((item) => item.isOn).map((item) => item.id);

/** 368 The phone ticks a continent and sums them up; one ask at a time, each from the last answer. */
export function askAvalanche(toggled?: string): Promise<void> {
  busy.avalancheAsks = busy.avalancheAsks.then(async () => {
    const { mapID, packages } = get();
    if (!mapID || !packages?.avalanche) return;
    const said = told(await editing(() => backend.packages(mapID, { ticked: avalancheTicks(), toggled })));
    if (said && get().packages === packages) set({ packages: { ...packages, avalanche: said.avalanche } });
  });
  return busy.avalancheAsks;
}

/** 368 Refused, the phone is asked what it offers now: another browser may have added the layer. */
export async function addAvalanche() {
  await busy.avalancheAsks;
  if (!get().packages?.avalanche) return;
  if (await change({ kind: "addAvalanche", continents: avalancheTicks() }))
    set({ addingPackages: false, packages: null });
  else await loadPackages();
}

/** 119 The other maps' layers, asked again each time Add layer opens on them. */
export async function loadOtherLayers() {
  const { mapID } = get();
  if (!mapID || busy.otherLayers === mapID) return;
  busy.otherLayers = mapID;
  const answer = await editing(() => backend.otherLayers(mapID));
  busy.otherLayers = null;
  if (!answer?.ok || get().mapID !== mapID) return;
  set({ otherLayers: answer.value, copyTicks: new Set() });
}

export function tickCopy(layer: string) {
  const copyTicks = new Set(get().copyTicks);
  if (!copyTicks.delete(layer)) copyTicks.add(layer);
  set({ copyTicks });
}

/** 119 The phone copies each ticked layer; the map comes back with them. */
export async function addCopies() {
  const layers = [...get().copyTicks];
  if (await addedBy((mapID) => backend.addCopies(mapID, layers))) set({ copyTicks: new Set(), otherLayers: null });
}

/** WED-004C: a refusal asks again what is offered, as a folder may be gone. */
export async function addSavedLayer(folders: string): Promise<void> {
  if (!(await addedBy((mapID) => backend.addSavedLayer(mapID, folders)))) await loadPackages();
}

let addingPlaces = false;

/** WED-005C: one ask at a time, as each makes a layer in iCloud. */
export async function addSharedPlaces(name: string, symbol: string, kinds: string[]): Promise<void> {
  if (addingPlaces) return;
  addingPlaces = true;
  try {
    await addedBy((mapID) => backend.addSharedPlaces(mapID, name, symbol, kinds));
  } finally {
    addingPlaces = false;
  }
}

/** The base map draws its parts, so ticking one unticks the other. */
export function tickPackage(row: PackageRow) {
  if (!row.overlay) return;
  const ticks = new Set(get().packageTicks);
  if (!ticks.delete(row.overlay)) {
    for (const other of row.exclusive ?? []) ticks.delete(other);
    ticks.add(row.overlay);
  }
  set({ packageTicks: ticks });
}

export async function addPackages(overlays: string[]) {
  set({ addingPackages: false, packages: null });
  if (!(await change({ kind: "addPackages", overlays }))) set({ addingPackages: true });
}

export async function loadServers() {
  if (busy.servers || !offers("servers")) return;
  busy.servers = true;
  const answer = await editing(() => backend.servers());
  busy.servers = false;
  if (answer?.ok) set({ servers: answer.value });
}

/** The kinds a browser may add; an API server needs the phone's own form. */
export const SERVER_KINDS = ["arcgis", "tilejson", "tiles", "wmts", "wms", "mapproxy", "api"] as const;

/** The phone reads the address first and answers with its servers, the new one among them. */
export async function addServer(
  kind: string,
  address: string,
  name: string,
  found?: { id: string; page: string },
): Promise<boolean> {
  const servers = told(await editing(() => backend.addServer(kind, address, name, found)));
  if (!servers) return false;
  set({ servers });
  return true;
}

/** 4684 The layer's address saved as a server, by its id; null once the phone's words for a refusal are shown. */
export async function sendLayerToServers(layerID: string): Promise<string | null> {
  const mapID = get().mapID;
  if (!mapID) return null;
  const sent = told(await editing(() => backend.sendLayerToServers(mapID, layerID)));
  if (!sent) return null;
  // The phone answers with the kept server alone; its list is asked as the Servers page asks it.
  await loadServers();
  return sent.server;
}

/** 189 From a website: the phone reads the page and the files it loads, nothing on it run. */
export async function findServers(page: string): Promise<FoundServers | null> {
  return told(await editing(() => backend.findServers(page)));
}

/** 183 The phone changes the server's General and answers with the servers as they now are. */
export async function editServer(id: string, change: ServerChange): Promise<boolean> {
  const servers = told(await editing(() => backend.editServer(id, change)));
  if (servers) set({ servers });
  return servers != null;
}

/** 183 As the phone's Duplicate: the copy opens on its General. */
export async function duplicateServer(id: string) {
  const servers = told(await editing(() => backend.duplicateServer(id)));
  if (!servers) return;
  set({ servers });
  if (servers.opened) go({ screen: "servers", server: servers.opened, part: "general" });
}

/** 183 The server goes; layers taken from it stay on their maps, as on the phone. */
export async function deleteServer(id: string) {
  const servers = told(await editing(() => backend.deleteServer(id)));
  if (!servers) return;
  set({ servers });
  openServer(null);
}

/** 187 As the server form's Save: the phone reads the address with these keys before keeping it. */
export async function saveServerForm(id: string, form: ServerForm): Promise<boolean> {
  const servers = told(await editing(() => backend.saveServerForm(id, form)));
  if (servers) set({ servers });
  return servers != null;
}

/** 188 As the phone's New layer: kept on the server, beside what it publishes. */
export async function addServerLayer(id: string, typed: ServerLayerTyped): Promise<boolean> {
  const servers = told(await editing(() => backend.addServerLayer(id, typed)));
  if (servers) set({ servers });
  return servers != null;
}

/** 188 Layers already taken from it stay on the maps that took them. */
export async function removeServerLayer(id: string, layer: string) {
  const servers = told(await editing(() => backend.removeServerLayer(id, layer)));
  if (servers) set({ servers });
}

export function tickServerRow(key: string, pick: ServerPick) {
  const serverPicks = new Map(get().serverPicks);
  if (!serverPicks.delete(key)) serverPicks.set(key, pick);
  set({ serverPicks });
}

/** Sends what adds layers; the phone answers with the map, and the adding is over. */
async function addedBy(
  asking: (mapID: string) => Promise<Answer<Portable>>,
  refused?: (said: string) => void,
): Promise<boolean> {
  const { mapID } = get();
  if (!mapID) return false;
  const answer = await editing(() => asking(mapID));
  if (answer && !answer.ok && refused) {
    refused(answer.said);
    return false;
  }
  const portable = told(answer);
  if (!portable) return false;
  set({ portable, addingPackages: false, packages: null, serviceRead: null });
  void rereadLayerOptions();
  await refreshDevice();
  pickStyle(get().styleID);
  return true;
}

/** 3002: the icon's picture or the map's preview, read on the phone; none takes it away. */
export async function setPicture(kind: "icon" | "preview", picture?: Blob | null) {
  const { mapID } = get();
  if (!mapID) return;
  const body = picture ? await picture.arrayBuffer() : new ArrayBuffer(0);
  if (await addedBy((id) => backend.setPicture(id, kind, body))) keepPictures(mapID, picturesOf(get().portable));
}

/** 65 A style's own picture, squared on the phone as its style page squares one; none takes it away. */
export async function setStylePicture(style: string, picture?: Blob | null) {
  const body = picture ? await picture.arrayBuffer() : new ArrayBuffer(0);
  await addedBy((id) => backend.setPicture(id, "styleIcon", body, style));
}

/** VWS-008C A view's preview picture, sized by the phone or the site; none takes it away. */
export async function setViewPicture(style: string, picture?: Blob | null) {
  const body = picture ? await picture.arrayBuffer() : new ArrayBuffer(0);
  await addedBy((id) => backend.setPicture(id, "viewPreview", body, style));
}

/** VWS-008C The view as the map draws it now; the view is put on the map first. */
export async function takeViewPicture(style: string) {
  if (get().styleID !== style) pickStyle(style);
  const shot = await mapControl()?.snapshot();
  if (shot) await setViewPicture(style, shot);
}

export async function takePreview() {
  const shot = await mapControl()?.snapshot();
  if (shot) await setPicture("preview", shot);
}

/** 3003: the phone reads the API and guesses its keys, or reads them as the page picked. */
export async function readAPI(address: string, reading?: APIReading | null, ask?: APIAsk): Promise<APIRead | null> {
  return told(await editing(() => backend.readAPI(address, reading, ask)));
}

export const addAPI = (address: string, reading: APIReading, name: string, ask?: APIAsk) =>
  addedBy((mapID) => backend.addAPI(mapID, address, reading, name, ask));

/** 407 The form that asked shows the phone's words itself, keeping what was typed. */
export const addOwnAvalanche = (
  address: string,
  asked: { areas: string; heights: string; name: string },
  refused: (said: string) => void,
) => addedBy((mapID) => backend.addOwnAvalanche(mapID, address, asked), refused);

/** 182 Opens a ticked layer's own page, or closes it back onto the servers. */
export function tuneServerRow(tuning: { server: Server; row: ServerRow } | null) {
  set({ serverTuning: tuning });
}

/** 182 Adds the tuned layer alone; the other ticks stay for the servers page. */
export async function addTunedServerLayer(tune: ServerTune) {
  const tuning = get().serverTuning;
  if (!tuning) return;
  const key = JSON.stringify(tuning.row.pick);
  if (!(await addedBy((mapID) => backend.addServerLayers(mapID, [{ ...tuning.row.pick, ...tune }])))) return;
  const serverPicks = new Map(get().serverPicks);
  serverPicks.delete(key);
  set({ serverPicks, serverTuning: null });
}

export async function addServerLayers() {
  const picks = [...get().serverPicks.values()];
  if (await addedBy((mapID) => backend.addServerLayers(mapID, picks))) set({ serverPicks: new Map() });
}

/** 406 A map's name nobody has yet, numbered as the phone numbers a copy. */
export function unusedName(base: string, taken: string[]): string {
  let name = base;
  for (let at = 2; taken.includes(name); at += 1) name = `${base} ${at}`;
  return name;
}

/** 406 Every layer of a server added to a map, or to a new one named and marked after it; how many joined. */
export async function addEveryServerLayer(
  server: Server,
  every: EveryLayer,
  target: string | null,
): Promise<{ map: string; count: number } | null> {
  const maps = get().device?.maps ?? [];
  let mapID = target;
  let name = maps.find((map) => map.id === target)?.name ?? "";
  if (!mapID) {
    name = unusedName(
      server.name,
      maps.map((map) => map.name),
    );
    const made = told(await editing(() => backend.newMap(name)));
    if (!made) return null;
    mapID = made.id;
    const { id } = made;
    if (server.symbol) await editing(() => backend.change(id, null, { kind: "symbol", symbol: server.symbol! }));
    if (server.iconTintHex)
      await editing(() => backend.change(id, null, { kind: "iconTint", tint: server.iconTintHex! }));
  }
  const id = mapID;
  const held = await backend.map(id).catch(() => null);
  const portable = told(await editing(() => backend.addEveryServerLayer(id, server.id, every)));
  if (portable && id === get().mapID) {
    set({ portable });
    void rereadLayerOptions();
  }
  await refreshDevice();
  if (!portable) return null;
  if (id === get().mapID) pickStyle(get().styleID);
  const had = new Set(held?.stack?.map((layer) => layer.id));
  return { map: name, count: (portable.stack ?? []).filter((layer) => !had.has(layer.id)).length };
}

/** The phone copies the file in as Add layer does, and draws it from there. */
/** The most a request to the phone may carry. */
export const FILE_LIMIT = 16 * 1024 * 1024;
export const FILE_KINDS = ".geojson,.json,.kml,.kmz,.gpx,.pmtiles,.mbtiles,.dxf";

export const isDXF = (file: File) => /\.dxf$/i.test(file.name);

export async function addFile(file: File, system?: string) {
  if (file.size > FILE_LIMIT) {
    notice(get().words.fileKinds);
    return false;
  }
  return addedBy((mapID) => backend.addFile(mapID, file, system));
}

/** 3409 The phone reads a DXF first and answers its Coordinates menu; the page then picks a system. */
export async function readDXF(file: File): Promise<DXFReading | null> {
  const { mapID } = get();
  if (!mapID) return null;
  if (file.size > FILE_LIMIT) {
    notice(get().words.fileKinds);
    return null;
  }
  return told(await editing(() => backend.readDXF(mapID, file)));
}

/** 338 Where the map looks, `[longitude, latitude]`, or nothing before it is drawn. */
const lookingAt = (): [number, number] | undefined => {
  const camera = mapControl()?.camera();
  return camera ? [camera.lng, camera.lat] : undefined;
};

/** The phone says what an address is; a service's layers are ticked first. */
export async function addTiles(template: string, tileSize?: number) {
  stopGP();
  const reading = told(await editing(() => backend.readAddress(template)));
  if (!reading) return;
  if (reading.kind === "layers") {
    set({ serviceRead: { address: template, reading: reading as ServiceRead["reading"], ticks: new Set() } });
    return;
  }
  // 412 to `read-address` a GPServer is an address like any other
  if (get().geoprocessing && backend.readGP && isGPAddress(template)) return readGP(template);
  await addedBy((mapID) => backend.addTiles(mapID, template, lookingAt(), tileSize));
}

export async function loadTileSizes() {
  if (backend.tileSizes) set({ tileSizes: await backend.tileSizes() });
}

/** 241 The WMS and WMTS rows read their address as the kind they name, then tick as Tile URL's. */
export async function readService(address: string, kind: ServiceKind) {
  set({ serviceRead: null });
  const reading = told(await editing(() => backend.readAddress(address, kind)));
  if (reading?.kind !== "layers") return;
  set({ serviceRead: { address, kind, reading: reading as ServiceRead["reading"], ticks: new Set() } });
}

/** 241 An archive read before it is fetched, so the page can offer the whole file or the view. */
export async function lookAddress(address: string): Promise<AddressLook | null> {
  return told(await editing(() => backend.lookAddress(address)));
}

/** 241 The phone fetches the file by its address and adds it as a picked file. */
export const addFileAddress = (address: string, wanted: AddressFileKind) =>
  addedBy((mapID) => backend.addFileAddress(mapID, address, wanted));

/** 241 A .pmtiles address drawn as it is, the tiles fetched as the map shows them. */
export const streamAddress = (address: string) => addedBy((mapID) => backend.addTiles(mapID, address));

export function tickServiceLayer(id: string) {
  const { serviceRead } = get();
  if (!serviceRead) return;
  const ticks = new Set(serviceRead.ticks);
  if (!ticks.delete(id)) ticks.add(id);
  set({ serviceRead: { ...serviceRead, ticks } });
}

export async function addServiceLayers() {
  const { serviceRead } = get();
  if (!serviceRead) return;
  await addedBy((mapID) =>
    backend.addServiceLayers(mapID, serviceRead.address, [...serviceRead.ticks], serviceRead.kind),
  );
}

// MARK: - Geoprocessing

/** 412 A run is asked about every 2 s, every 5 s after 20 s, and given up after 2 min. */
const GP_BEAT = 2000;
const GP_SLOW_BEAT = 5000;
const GP_SLOW_AFTER = 20_000;
const GP_PATIENCE = 120_000;
/** Unanswered asks in a row that end the wait. */
const GP_SILENCES = 3;

const isGPAddress = (address: string) => /\/GPServer(\/|$)/i.test(address.split(/[?#]/)[0]!.trim());

async function readGP(address: string) {
  const { mapID } = get();
  const asked = busy.gpAsked;
  const listing = told(await editing(() => backend.readGP!(address)));
  if (!listing || asked !== busy.gpAsked || get().mapID !== mapID) return;
  set({ gpRead: { address, listing, task: listing.picked ?? null, values: {}, running: false, failed: null } });
}

/** Stops the page asking; a run already started goes on in the phone. */
export function stopGP() {
  busy.gpAsked += 1;
  if (get().gpRead) set({ gpRead: null });
}

export function pickGPTask(task: string) {
  const { gpRead } = get();
  if (!gpRead || gpRead.running || gpRead.task === task) return;
  set({ gpRead: { ...gpRead, task, values: {}, failed: null } });
}

export function typeGP(name: string, value: string) {
  const { gpRead } = get();
  if (!gpRead || gpRead.running) return;
  set({ gpRead: { ...gpRead, values: { ...gpRead.values, [name]: value }, failed: null } });
}

export async function runGP() {
  const { gpRead: read, mapID } = get();
  const task = read?.listing.tasks.find((each) => each.name === read.task && !each.refusal);
  if (!read || !task || read.running || !mapID || !backend.runGP || !backend.gpJob) return;
  const asked = ++busy.gpAsked;
  const isWanted = () => asked === busy.gpAsked && get().mapID === mapID;
  const fail = (failed: string) => {
    const { gpRead } = get();
    if (isWanted() && gpRead) set({ gpRead: { ...gpRead, running: false, failed } });
  };
  set({ gpRead: { ...read, running: true, failed: null } });
  // the map's centre as it is at the press, as the phone takes it
  const point = task.pointNote ? lookingAt() : undefined;
  const started = await editing(() => backend.runGP!(mapID, read.address, task.name, read.values, point), {
    quiet: true,
  });
  if (!isWanted()) return;
  if (!started) return fail(get().words.gpLost);
  if (!started.ok) return fail(started.said);
  let silences = 0;
  for (let waited = 0; waited < GP_PATIENCE;) {
    const beat = waited < GP_SLOW_AFTER ? GP_BEAT : GP_SLOW_BEAT;
    await new Promise((resolve) => setTimeout(resolve, beat));
    waited += beat;
    if (!isWanted()) return;
    const answer = await editing(() => backend.gpJob!(mapID, started.value.job), { quiet: true });
    if (!isWanted()) return;
    if (!answer) {
      silences += 1;
      if (silences < GP_SILENCES) continue;
      return fail(get().words.gpLost);
    }
    silences = 0;
    if (!answer.ok) return fail(answer.said);
    if (answer.value.state === "failed") return fail(answer.value.said ?? "");
    if (answer.value.state === "done") {
      const added = await addedBy(async (id) => ({ ok: true, value: await backend.map(id) }));
      if (!added) return fail(get().words.gpLost);
      return stopGP();
    }
  }
  fail(get().words.gpSlow);
}

// MARK: - Coverage

export async function loadCoverage() {
  const { mapID, coveragePlaces } = get();
  if (!mapID || busy.coverage === mapID || !offers("coverage")) return;
  busy.coverage = mapID;
  const [summary, places] = await Promise.all([
    editing(() => backend.coverage(mapID)),
    coveragePlaces ? null : editing(() => backend.coveragePlaces()),
  ]);
  busy.coverage = null;
  if (!summary?.ok || (!coveragePlaces && !places?.ok) || mapID !== get().mapID) return;
  if (places?.ok) set({ coveragePlaces: places.value });
  set({ coverage: summary.value });
}

/** 295 The places a layer's coverage picks from, asked once and kept. */
export async function loadCoveragePlaces() {
  if (get().coveragePlaces || busy.places) return;
  busy.places = true;
  const answer = await editing(() => backend.coveragePlaces(), { quiet: true });
  busy.places = false;
  if (answer?.ok && !get().coveragePlaces) set({ coveragePlaces: answer.value });
}

export const toggleCoverageShown = () => set({ coverageShown: !get().coverageShown });
export const pickCoverageSide = (coverageSide: CoverageSideKey) => set({ coverageSide });
export const setCoverageQuery = (coverageQuery: string) => set({ coverageQuery });
export const setCoverageOpen = (id: string, isOpen: boolean) =>
  set({ coverageOpen: new Map(get().coverageOpen).set(id, isOpen) });

/** Queued, so a quick second pick is built on the first one's answer. */
export function editCoverage(changeSide: (places: CoverageSide) => void): Promise<void> {
  const side = get().coverageSide;
  const edit = busy.coverageEdits.then(async () => {
    const made: Coverage = edited(get().coverage?.coverage ?? {}, side, changeSide);
    if (await change({ kind: "coverage", coverage: made })) await loadCoverage();
  });
  busy.coverageEdits = edit.catch(() => {});
  return edit;
}

// MARK: - Opens at

export function pickStartKind(picked: string) {
  const startKind = BY_NAME.includes(picked) ? picked : null;
  set({ startKind, startFound: null });
  if (picked === "coordinates") takeMapCentre();
  else if (!startKind) void change({ kind: "start", start: { kind: picked } });
}

export async function lookForPlaces(kind: string, query: string) {
  const answer = await editing(() => backend.startPlaces(kind, query));
  if (answer?.ok) set({ startFound: answer.value });
}

export async function pickPlace(start: Start) {
  if (await change({ kind: "start", start })) set({ startKind: null });
}

/** As the phone's page does, the map's own camera now: the browser's view. */
export function takeMapCentre() {
  const camera = mapControl()?.camera();
  if (!camera) return;
  void change({
    kind: "startAt",
    lat: camera.lat.toFixed(5),
    lon: camera.lng.toFixed(5),
    zoom: (Math.round(camera.zoom * 10) / 10).toString(),
  });
}

// MARK: - Other languages

export function addLanguage(code: string) {
  set({ addedLanguages: new Set(get().addedLanguages).add(code) });
}

export async function removeLanguage(code: string, name?: string, note?: string) {
  const addedLanguages = new Set(get().addedLanguages);
  addedLanguages.delete(code);
  set({ addedLanguages });
  if (name) await change({ kind: "nameIn", language: code, name: "" });
  if (note) await change({ kind: "noteIn", language: code, note: "" });
}

// MARK: - Regions the phone lacks

/** 101 The map's regions, on the phone, on their way and offered; none from a target that has none. */
export async function loadRegionList() {
  const { mapID } = get();
  if (!mapID) return;
  try {
    const regionList = await backend.regions(mapID);
    if (mapID === get().mapID) set({ regionList });
  } catch {
    set({ regionList: {} });
  }
}

export async function downloadRegion(region: Region) {
  const { mapID } = get();
  if (!mapID) return;
  const answer = await editing(() => backend.downloadRegion(mapID, region.id));
  if (answer?.ok) {
    mapControl()?.readRegions();
    if (get().regionList) void loadRegionList();
  } else if (answer) notice(answer.said);
}

// MARK: - 67 Esri services

export async function loadEsri() {
  const { mapID } = get();
  if (!mapID) return;
  const answer = await editing(() => backend.esriServices(mapID), { quiet: true });
  if (answer?.ok && mapID === get().mapID) set({ esri: answer.value });
}

/** 376 A service's own facts; null once the phone's words for a silent service are shown. */
export async function loadEsriInfo(serviceID: string): Promise<EsriServiceInfo | null> {
  const { mapID } = get();
  if (!mapID || !backend.esriServiceInfo) return null;
  return told(await editing(() => backend.esriServiceInfo!(mapID, serviceID)));
}

export const openEsri = (esriOpen: string | null) => set({ esriOpen });

/** As the service's page: taking a layer off asks first, in its words. */
export async function changeEsri(serviceID: string, asked: EsriChange) {
  const { mapID, words, esri } = get();
  if (!mapID) return;
  if (asked.kind === "remove") {
    const name =
      esri?.services.find((one) => one.id === serviceID)?.layers.find((one) => one.id === asked.layer)?.name ?? "";
    if (!confirm(`${words.takeOffAsk.replace("{name}", name)}\n\n${words.comesOff.replace("{name}", name)}`)) {
      set({ editEpoch: get().editEpoch + 1 });
      return;
    }
  }
  const answer = await editing(() => backend.changeEsriService(mapID, serviceID, asked));
  const portable = told(answer);
  if (!portable) {
    set({ editEpoch: get().editEpoch + 1 });
    return;
  }
  set({ portable });
  if (asked.kind === "forget") set({ esriOpen: null });
  await refreshDevice();
  const stands = (portable.styles ?? []).some((style) => style.id === get().styleID);
  pickStyle(stands ? get().styleID : (portable.selectedStyleID ?? null));
  await loadEsri();
}

// MARK: - 57 Download tiles and what a layer has stored

/** How often a running download's progress is read again while the card is open. */
export const OFFLINE_EVERY = 3000;

/** The plan for the view now, or for what the page last asked, read again until nothing runs. */
export async function loadOffline(ask?: OfflineAsk) {
  const { mapID } = get();
  const asked = ask ?? get().offlineAsk ?? viewAsk(false);
  if (!mapID || !asked) return;
  const round = ++busy.offlineAsked;
  const answer = await editing(() => backend.offlinePlan(mapID, asked), { quiet: true });
  if (round !== busy.offlineAsked || mapID !== get().mapID) return;
  if (answer?.ok) set({ offline: answer.value, offlineAsk: asked });
  else if (answer && ask) notice(answer.said);
  followOffline();
}

function followOffline() {
  clearTimeout(busy.offline);
  if (get().offline?.isQueued) busy.offline = setTimeout(() => void loadOffline(), OFFLINE_EVERY);
}

export function stopOffline() {
  clearTimeout(busy.offline);
  busy.offlineAsked++;
}

function viewAsk(chosen: boolean): OfflineAsk | null {
  const box = mapControl()?.box();
  return box && box.length === 4 ? { box, chosen } : null;
}

export const openOffline = (offlineOpen: boolean) => set({ offlineOpen });

/** As the phone's area picker: what the browser frames now is the area. */
export function chooseOfflineArea() {
  const view = viewAsk(true);
  if (view) void loadOffline({ ...get().offlineAsk, ...view, outline: undefined });
}

export function setOfflineZoom(zoom: number) {
  const { offlineAsk, offline } = get();
  if (offlineAsk && offline) void loadOffline({ ...offlineAsk, box: offline.box, chosen: true, zoom });
}

export function tickOfflineLayer(id: string) {
  const { offlineAsk, offline } = get();
  if (!offlineAsk || !offline) return;
  const ticked = new Set(offline.rows.filter((row) => row.isIncluded).map((row) => row.id));
  if (!ticked.delete(id)) ticked.add(id);
  void loadOffline({ ...offlineAsk, box: offline.box, chosen: true, zoom: offline.zoom, layers: [...ticked] });
}

/** The screen's Download and Cancel, for what the plan last showed. */
export async function offlineDownload(action: "start" | "cancel") {
  const { mapID, offlineAsk, offline } = get();
  if (!mapID || !offlineAsk || !offline) return;
  const ask: OfflineAsk = {
    ...offlineAsk,
    box: offline.box,
    chosen: true,
    zoom: offline.zoom,
    layers: offline.rows.filter((row) => row.isIncluded).map((row) => row.id),
  };
  const answer = await editing(() => backend.offlineDownload(mapID, ask, action));
  const plan = told(answer);
  if (!plan || mapID !== get().mapID) return;
  busy.offlineAsked++;
  set({ offline: plan, offlineAsk: ask });
  followOffline();
}

/** Edit map's Delete, asked first in its words; the map is drawn again without what went. */
export async function discardStored(layerID: string) {
  const { mapID, offline } = get();
  const discard = offline?.rows.find((row) => row.id === layerID)?.discard;
  if (!mapID || !discard || !confirm(`${discard.ask}\n\n${discard.note}`)) return;
  const answer = await editing(() => backend.discardStored(mapID, layerID));
  if (!answer) return;
  if (!answer.ok) {
    notice(answer.said);
    return;
  }
  try {
    const portable = await backend.map(mapID);
    if (mapID === get().mapID) set({ portable });
  } catch {
    /* the plan below still says what went */
  }
  mapControl()?.draw();
  await loadOffline();
}
