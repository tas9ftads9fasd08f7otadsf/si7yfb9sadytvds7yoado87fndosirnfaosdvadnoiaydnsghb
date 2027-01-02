import type { AvalancheCardSpec } from "./avalanche";
/** `signedOut` is the site's: no Apple Account is signed in yet. */
export type Standing = "admitted" | "waiting" | "removed" | "signedOut" | "refused";
export type Box = [number, number, number, number];

export interface MinimumVersion {
  app?: string | null;
  browser?: string | null;
  /** 393 NakedEarth Maps' own; older phones neither send nor keep it. */
  nakedEarth?: string | null;
}

export interface SharedLayer {
  id: string;
  name: string;
  kind: string;
  symbol?: string;
  isLive?: boolean;
  /** 58 The source Edit map folds it under; older phones leave it out. */
  origin?: LayerOrigin;
  /** 141 What the phone holds of it, in bytes; older phones leave it out. */
  bytes?: number;
}

export interface LayerOrigin {
  key: string;
  title: string;
  symbol: string;
}

export interface SharedMap {
  id: string;
  name: string;
  symbol?: string;
  iconTintHex?: string | null;
  revision?: number;
  layers: SharedLayer[];
  minimumVersion?: MinimumVersion | null;
  /** 52 The folder it is in on the phone's Maps sheet. */
  stackID?: string | null;
  stackName?: string | null;
  /** 56 The folder's mark and ground as the phone's Maps sheet draws them. */
  stackSymbol?: string | null;
  stackIconTintHex?: string | null;
  /** 128 The style names and, in the same order, their ids; older phones send no ids. */
  styles?: string[];
  styleIDs?: string[];
  /** 128 The note cut to a card's line, whose it is, and how many others it is shared with. */
  note?: string | null;
  role?: MapRole;
  people?: number;
  isLocked?: boolean;
  offline?: MapOffline;
  /** What the map holds on the phone, and when the phone last wrote it, in Unix seconds. */
  bytes?: number;
  changedAt?: number;
  /** 142 The owner's own one-line label for the map; absent is none, and older phones send none. */
  category?: string;
  /** 332 Where a map taken from a repository came from (MRP plan, D7); absent for any other. */
  repository?: RepositoryOrigin;
}

export type RepositoryHost = "github" | "gitlab";

/** 332 The repository, branch and path a map was taken from, and whether it was edited since. */
export interface RepositoryOrigin {
  host: RepositoryHost;
  /** A self-hosted GitLab's address; absent for github.com and gitlab.com. */
  address?: string;
  /** `owner/name`, or a GitLab group path such as `group/sub/name`. */
  name: string;
  branch: string;
  path: string;
  changedHere: boolean;
  /** The file's page on the host, where the map's own `origin` names it. */
  url?: string;
}

export type MapRole = "own" | "edit" | "view";
export type MapOffline = "ready" | "partly" | "online" | "update";

export interface Device {
  name: string;
  appVersion?: string;
  sharesLocation?: boolean;
  /** 393 Its debug mode is on; older phones leave it out. */
  isDebugging?: boolean;
  maps: SharedMap[];
}

export interface PortableStyle {
  id: string;
  name: string;
  symbol?: string;
  iconTintHex?: string | null;
  notes?: string;
  nameTranslations?: Record<string, string>;
  /** 65 Worn in place of its symbol, base64. */
  iconPicture?: string | null;
  /** VWS-008C A 3:2 picture of the view, base64 JPEG or PNG. */
  previewPicture?: string | null;
  arrangement?: { hidden?: string[] };
}

export interface StackLayer {
  id: string;
  name: string;
  symbol?: string;
  tintHex?: string | null;
  /** 301 The ground of its icon's tile, and the icon's own colour on it. */
  iconTintHex?: string | null;
  iconInkHex?: string | null;
  opacity?: number;
  /** 217 A tile layer's contrast, -1…1; none is as its tiles come. */
  rasterContrast?: number | null;
  /** 217 Where it reads from, as the phone writes it: a tile layer's format among the rest. */
  source?: { url?: { format?: string } };
  isEnabled?: boolean;
}

export interface Start {
  kind: string;
  region?: string;
  country?: string;
  name?: string;
  latitude?: number;
  longitude?: number;
  zoom?: number;
  box?: { minLon: number; minLat: number; maxLon: number; maxLat: number };
}

export interface Portable {
  id: string;
  name: string;
  note?: string;
  /** 142 The owner's own label, as the phone cleaned it. */
  category?: string;
  /** 333 Where a repository map came from, read by `readOrigin`; absent for any other map, and on older phones. */
  origin?: unknown;
  symbol?: string;
  iconTintHex?: string | null;
  iconPicture?: string | null;
  previewPicture?: string | null;
  styles?: PortableStyle[];
  selectedStyleID?: string | null;
  stack?: StackLayer[];
  start?: Start | null;
  nameTranslations?: Record<string, string>;
  noteTranslations?: Record<string, string>;
  readerAppearance?: string;
  appearance?: string;
  staysLightInDarkMode?: boolean;
}

export interface Pictures {
  preview?: string | null;
  icon?: string | null;
  symbol?: string;
  tint?: string | null;
}

export interface Region {
  id: string;
  name: string;
  box: Box;
  /** 141 What the map's packages hold of it on the phone; a region still to download has none. */
  bytes?: number;
}

export interface RegionList {
  drawn?: Region[];
  downloadable?: Region[];
  downloading?: Region[];
}

export type CoverageSideKey = "include" | "exclude";

export interface CoverageSide {
  world?: boolean;
  continents?: string[];
  mountains?: boolean;
  countries?: string[];
  regions?: string[];
}

export interface Coverage extends CoverageSide {
  exclude?: CoverageSide;
}

export interface CoverageSummary {
  line: string;
  required?: string | null;
  warnings: string[];
  coverage?: Coverage;
}

export interface Place {
  id: string;
  name: string;
}

export interface CoverageRegion extends Place {
  country: string;
  isRange?: boolean;
  /** 307 A range's EAWS micro-region id, absent where the EAWS draws none. */
  eaws?: string | null;
}

export interface CoveragePlaces {
  continents: Place[];
  countries: Place[];
  regions: CoverageRegion[];
  mountains: string;
}

/** 136 A name and a description, in one language, as the Gallery's sheet writes them. */
export interface PublishText {
  title: string;
  body: string;
}

export interface PublishCategory {
  id: string;
  name: string;
  symbol: string;
}

/** 136 Why the phone refuses, or what the sheet still lacks, in the order its Send says them. */
export type PublishRefusal =
  | "noSuchMap"
  | "notYours"
  | "locked"
  | "builtIn"
  | "off"
  | "unsigned"
  | "notSignedIn"
  | "name"
  | "category"
  | "summary"
  | "coverage"
  | "changes"
  | "keysNote"
  | "manual"
  | "replaces"
  | "language"
  | "publicName"
  | "notConfirmed"
  | "busy"
  | "expired";

/** 136 `PeerWebPublish.Offer`: the sheet as the phone would open it, in the phone's language. */
export interface PublishOffer {
  refusal?: PublishRefusal | null;
  /** The phone's own language, whose text is the map's name and description. */
  language: string;
  isUpdate: boolean;
  texts: Record<string, PublishText>;
  categories: PublishCategory[];
  coverage?: Coverage | null;
  coverageLine: string;
  places: string[];
  leftOut: string[];
  keysNote: string;
  manualURL: string;
  hasPreview: boolean;
  publicName: string;
  needsPublicName: boolean;
}

/** 136 `PeerWebPublish.Request`: the sheet's fields, sent only once the phone's person says yes. */
export interface PublishRequest {
  texts: Record<string, PublishText>;
  category?: string;
  coverage?: Coverage;
  keysNote?: string;
  manualURL?: string;
  changes?: string;
  replaces?: boolean;
  publicName?: string;
}

export interface PublishStarted {
  ask: string;
  /** Shown here and on the phone, so its person says yes to the browser meant. */
  code: string;
  expiresIn: number;
}

export interface PublishAnswer {
  state: "waiting" | "sending" | "sent" | "refused" | "failed";
  refusal?: PublishRefusal | null;
  message?: string | null;
  submission?: string | null;
}

/** 135 A folder of the phone's saved places; `isSharedWithMe` is one another person shared. */
export interface SavedFolder {
  id: string;
  name: string;
  symbol: string;
  colour?: string;
  note?: string;
  isShared: boolean;
  isSharedWithMe: boolean;
  /** 308 What the phone lets the page do with the folder; an older app says nothing, which is read only. */
  canEdit?: boolean;
  canRename?: boolean;
  canDelete?: boolean;
}

export interface SavedBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** 135 One saved place, line or area; a line's or area's shape is read apart, by its id. */
export interface SavedRow {
  id: string;
  name: string;
  kind: "point" | "line" | "area";
  category?: string;
  /** The spot, or the middle of a shape. */
  latitude: number;
  longitude: number;
  bounds?: SavedBounds;
  folderID?: string;
  note?: string;
  symbol?: string;
  ink?: string;
  mapName?: string;
  layerName?: string;
  /** ISO 8601. */
  savedAt: string;
  /** False where only part of a long line or large area was kept. */
  isComplete: boolean;
}

export interface SavedListing {
  folders: SavedFolder[];
  features: SavedRow[];
  total: number;
  /** 308 Set by a phone that takes the page's edits; the page makes no edit control without it. */
  canEdit?: boolean;
  /** 318 Set by a phone that exports, imports files and saves copies for the page. */
  files?: boolean;
}

/** 308 A change to one place: a field left out stays, an empty one empties it. */
export interface SavedChange {
  name?: string;
  note?: string;
  category?: string;
  symbol?: string;
  ink?: string;
}

/** 318 Saved's export formats, as the app's Export as offers them. */
export type SavedFormat = "kmz" | "kml" | "gpx" | "geojson";

/** 318 What an import of a file goes into: a new folder, Unfiled or one of the person's folders. */
export interface SavedImportAsk {
  file: File;
  into: "new" | "unfiled" | string;
  folderName?: string;
  keepFolders?: boolean;
}

/** 318 What the phone's import sheet would show for a file, in the phone's words. */
export interface SavedImportPreview {
  title: string;
  summary: string;
  importable: number;
  skipped: number;
  skippedNote?: string;
  fileFolders: string[];
  keepFolders?: string;
}

/** 308 What an edit changed on the phone, which the page merges into the listing it holds. */
export interface SavedChanged {
  features: SavedRow[];
  deletedFeatures: string[];
  folders: SavedFolder[];
  deletedFolders: string[];
  /** How many places the phone holds after the edit. */
  total: number;
}

/** 135 One saved feature as GeoJSON, its row the properties. */
export interface SavedShape {
  type: "Feature";
  id?: string;
  geometry: { type: string; coordinates: unknown };
  properties: SavedRow;
}

export interface FoundPlace {
  start: Start;
  title: string;
  detail?: string | null;
  /** 129 Set for a place of the phone's search, which opens in the place panel with these tags. */
  kind?: string | null;
  properties?: Record<string, string>;
}

/** 129 One answer of `GET …/search` (`PeerWebSearch.Place`): the map's own feature, with a `layer`, or an indexed place. */
export interface PhonePlace {
  title: string;
  detail?: string | null;
  kind?: string | null;
  layer?: string | null;
  layerID?: string | null;
  lat: number;
  lon: number;
  /** West, south, east, north. */
  box?: number[] | null;
  properties: Record<string, string>;
}

export interface OptionChoice {
  id: string;
  title: string;
  detail?: string;
}

export interface OptionSection {
  kind:
    | "kinds"
    | "switch"
    | "choice"
    | "colour"
    | "railVariants"
    | "text"
    | "connection"
    | "slider"
    | "zooms"
    | "countries"
    | "values"
    | "details"
    | "headers"
    | "probe"
    | "symbols"
    | "signKey"
    | "links"
    | "valueColours"
    | "ticks"
    | "coverage";
  title?: string;
  /** 168: the part of a point layer's look it belongs to. */
  aspect?: "colour" | "mark" | "text" | "shown" | "stacking" | "linesAndAreas";
  /** 251: the Edit layer tab it stands on; its name, kind and order the page draws itself. Older phones send none. */
  part?: "general" | "styling" | "data";
  footnote?: string;
  layerScoped?: boolean;
  family?: string;
  items?: {
    id: string;
    title: string;
    light: string;
    dark: string;
    isOn: boolean;
    detail?: string;
    isLocked?: boolean;
  }[];
  key?: string;
  label?: string;
  isOn?: boolean;
  /** 408 A `switch`'s second line, and whether the phone lets it move; older ones send neither. */
  detail?: string;
  isLocked?: boolean;
  value?: string | null;
  options?: OptionChoice[];
  palette?: string[];
  automatic?: string;
  styles?: { id: string; name: string; variant: string }[];
  /** A slider's or zooms' least, most and step. */
  range?: number[];
  ends?: string[];
  layout?: DetailsLayout;
  /** 70: the keys a `text` section's template may name. */
  keys?: string[];
}

/** 81: a title in other languages by `.lproj` code; the phone leaves the field out when it has none. */
export type Translated = Record<string, string>;

/** 29: a layer's Details layout as the phone lists it, each block named by its handle. */
export interface DetailsLayout {
  sections: { title?: string | null; titleTranslations?: Translated; name: string; blocks: LayoutBlock[] }[];
  used: number;
  limit: number;
  /** The app's parts not placed yet, which go in one place each. */
  parts: LayoutBlock[];
  keys: string[];
  offers: OptionChoice[];
  words: Record<string, string>;
  /** 55: the header, the action buttons (none until added) and the choices they offer. */
  header?: { title?: string | null; symbol?: string | null; layerSymbol: string; titleTranslations?: Translated };
  actions?: LayoutActions | null;
  /** 114: each shape and whether a tap on it opens the sheet; none from an older phone. */
  taps?: { kind: string; name: string; isOn: boolean }[];
  symbols?: string[];
  /** 80: the icon picker's groups for a row's mark; none from a phone that cannot set it. */
  symbolGroups?: { title: string; symbols: string[] }[];
  choices?: Record<string, OptionChoice[]>;
  /** 81: the phone takes titles in other languages; an older phone sends no flag. */
  takesTranslations?: boolean;
  /** 79: the layer's points the preview may fill; absent from a phone that sends none. */
  samples?: LayoutSample[];
  /** The phone's words for a layer with no point to show yet. */
  sampleNote?: string;
  /** 234 The weather card Add content adds, only where the points carry weather. */
  weather?: WeatherCardSpec | null;
  /** AVB-010C The bulletin card Add content adds, only on a bulletin layer. */
  avalanche?: AvalancheCardSpec | null;
  /** 260 The phone takes rules on every block and button; an older phone sends no flag. */
  takesRules?: boolean;
  /** 260 The layer's pictures; only a phone that keeps them sends the list, which shows Picture's sources. */
  assets?: LayerAsset[];
  /** 288 Copy to the map's other layers from the same source; absent where there are none or from an older phone. */
  copy?: LayoutCopy | null;
  /** 309 Reset to the layer's defaults, asked twice as the app asks; absent from an older phone. */
  reset?: LayoutReset | null;
}

/** 309 `details=reset` puts back the sheet the layer shows with no layout of its own; each line is the phone's. */
export interface LayoutReset {
  button: string;
  confirm: string;
  note: string;
}

/** 288 `details=copy` lays the others out like this layer; each line is the phone's, in its language. */
export interface LayoutCopy {
  siblings: number;
  button: string;
  confirm: string;
  done: string;
  note: string;
}

/** 288 A place card as the core's `DetailPlaceCard` writes it, sent back whole; a part with no key is left out. */
export interface PlaceCardSpec {
  pictureKey?: string | null;
  kindKey?: string | null;
  cuisineKey?: string | null;
  hoursKey?: string | null;
  ratingKey?: string | null;
  reviewsKey?: string | null;
  priceKey?: string | null;
  highlightsKey?: string | null;
  addressKey?: string | null;
  closesSoonMinutes?: number | null;
}

/** 260 A rule's operator as the format spells it; a newer one is kept and reads false. */
export type RuleOp = "is" | "isNot" | "contains" | "startsWith" | "greaterThan" | "lessThan" | "hasValue" | "isEmpty";

/** 260 One condition on a point's keys, as `detailRule` is written. */
export interface ShowRule {
  key: string;
  op: RuleOp | string;
  value?: string;
}

/** 260 When a block or button shows, as `detailShowWhen` is written; absent means always. */
export interface ShowWhen {
  mode: "show" | "hide";
  match?: "all" | "any";
  rules: ShowRule[];
}

/** 260 A picture a layer carries: a file it holds or a link, as `layerAsset` is written. */
export interface LayerAsset {
  name: string;
  file?: string;
  sha256?: string;
  bytes?: number;
  width?: number;
  height?: number;
  url?: string;
  offline?: boolean;
}

/** 260 What the phone says of a layer's pictures: the entries and what it takes. */
export interface AssetListing {
  assets: LayerAsset[];
  /** Bytes a file may have and bytes a layer's files may have together. */
  limits: { file: number; layer: number };
  accepts: string[];
  /** 314 The words of Import a set from a link; a phone that sends none takes no set. */
  sets?: { title: string; address: string; note: string; fetching: string; commit: string };
}

/** 260 Where an image block's picture comes from, exactly one of the three. */
export interface DetailPicture {
  asset?: string;
  byValue?: { key: string; map: Record<string, string>; otherwise?: string };
  fromData?: { otherwise?: string };
}

/** 234 One value of a weather card: its quantity, its key and the unit the key is in. */
export interface WeatherValue {
  quantity: string;
  key: string;
  unit?: string | null;
}

/** 234 A weather card as the core's `DetailWeatherCard` writes it, sent back whole. */
export interface WeatherCardSpec {
  values: WeatherValue[];
  timeKey?: string | null;
  oldAfterMinutes?: number | null;
  charts?: string | null;
}

/** 234 A filled weather card as `PeerWebWeatherCard` words it; a label's `%@` is the time. */
export interface DetailsWeather {
  measured?: string | null;
  isOld: boolean;
  tiles: {
    kind: string;
    title: string;
    lead: boolean;
    lines: {
      quantity: string;
      label?: string | null;
      value: number;
      unit: string;
      doubtful: boolean;
      /** 345 As the phone writes it, in its units; the site's core sends none. */
      text?: string | null;
    }[];
  }[];
  labels: { measured: string; old: string };
}

/** 79: a point's tags and the phone's caption for it, as the app's editor words it. */
export interface LayoutSample {
  caption: string;
  properties: Record<string, string>;
}

/** 55: the placed buttons in the sheet's order, then the app's own left off. */
export interface LayoutActions {
  items: { id: string; name: string; note: string; isOn: boolean; button?: LayoutButton }[];
  labels: string;
  highlightsFirst: boolean;
}

export interface LayoutButton {
  id: string;
  label: string;
  symbol?: string | null;
  look: string;
  action: string;
  template?: string | null;
  subject?: string | null;
  body?: string | null;
  hides: boolean;
  /** 342 A request button's recipe as map JSON; none from a phone that cannot change one. */
  recipe?: string | null;
  labelTranslations?: Translated;
  /** 260 */
  showWhen?: ShowWhen | null;
}

/** 55: a block's own settings, only those of its kind. */
export interface BlockSettings {
  icon?: boolean;
  hides?: boolean;
  look?: string;
  icons?: boolean;
  hidesEmpty?: boolean;
  rows?: { index: number; title: string; value: string; symbol?: string; titleTranslations?: Translated }[];
  button?: LayoutButton;
  card?: Record<string, string>;
  live?: number | null;
  /** 234 A weather card whole. */
  weather?: WeatherCardSpec | null;
  /** AVB-010C A bulletin card whole. */
  avalanche?: AvalancheCardSpec | null;
  /** 288 A place card whole. */
  place?: PlaceCardSpec | null;
  /** 260 An image block's picture source; its `look` is `icon` or `wide`. */
  picture?: DetailPicture | null;
  /** 283 An Info rows block's link, "" for the point itself, and its rows before Show all. */
  link?: string;
  shownRows?: number;
  /** 309 An app part's keys as rows, which `details=partRows` turns the part into. */
  partKeys?: { index: number; title: string; value: string; symbol?: string }[];
}

export interface LayoutBlock {
  handle: string;
  kind: string;
  name: string;
  part?: string;
  value?: string;
  heading?: string;
  headingTranslations?: Translated;
  style?: string;
  counts: boolean;
  settings?: BlockSettings | null;
  /** 260 */
  showWhen?: ShowWhen | null;
}

/** 21: a layer's Details layout, filled and worded by the phone. */
export interface DetailsSheet {
  title?: string | null;
  sections: { title?: string | null; blocks: DetailsBlock[] }[];
  /** What the layout read, which the card's tag list leaves out. */
  keys: string[];
  /** 130 The phone's LIVE pill, for a layer that answers live; none from a phone before 3493. */
  live?: DetailsLive | null;
}

/** 130 `ageSeconds` is since the layer last answered, nil if it never has; the page counts it on from asking. */
export interface DetailsLive {
  isLive: boolean;
  ageSeconds?: number | null;
  windowSeconds: number;
  label: string;
  notLiveLabel: string;
}

/** 130 A vehicle's running state, every part worded by the phone; `tone` is `good`, `late` or `veryLate`. */
export interface DetailsConnection {
  delay?: { minutes: number; sentence: string; short: string; tone: string } | null;
  station?: string | null;
  route?: string | null;
  operatorLine?: string | null;
  planned?: string | null;
  actual?: string | null;
  updated?: string | null;
  note?: string | null;
  labels: { delay: string; planned: string; actual: string; updated: string; note: string };
}

/** `rows`, `text`, `link`, `image` or `allTags`; a kind this page does not know is skipped. */
export interface DetailsBlock {
  kind: string;
  /** 240 An `app` block's part; its rows are the example, `standIn` where the sample had nothing. */
  part?: string | null;
  rows?: { title: string; value: string; standIn?: boolean | null }[] | null;
  title?: string | null;
  text?: string | null;
  warning?: boolean | null;
  /** 130 A connection card whole; `rows` still holds what a phone from before 3493 sends alone. */
  connection?: DetailsConnection | null;
  /** 234 A `weather` block's card, filled by the core. */
  weather?: DetailsWeather | null;
  /** 345 What to ask the station's charts for, under the card; absent where the app draws none. */
  charts?: StationChartsOffer | null;
}

/** 345 The layer and the station the phone finds again by itself: never an address. */
export interface StationChartsOffer {
  layer: string;
  station: string;
}

/** 345 One quantity over a span: only the buckets that hold a reading, by number from the start. */
export interface StationChartLine {
  quantity: string;
  title: string;
  unit: string;
  digits: number;
  at: number[];
  values: number[];
}

export interface StationChart {
  kind: string;
  title: string;
  low?: number | null;
  high?: number | null;
  domain: number[];
  unit: string;
  digits: number;
  lines: StationChartLine[];
  /** Precipitation's sum up to each bucket of its line. */
  running?: number[] | null;
}

/** 345 `station-charts` as the core's `PeerWebStationCharts` answers it; `start` in seconds since 1970. */
export interface StationCharts {
  /** `charts`, or `pictures` where the service publishes no series. */
  kind: string;
  span?: string | null;
  spans: string[];
  start?: number | null;
  end?: number | null;
  width?: number | null;
  charts: StationChart[];
  labels: { season: string; loadSeason: string; pictures: string };
}

/** What the layers' servers said of a tap on empty ground, top layer's first. */
export interface IdentifyListing {
  answers: { layer: string; properties: Record<string, string>; details?: DetailsSheet | null }[];
}

/** The keys Add layer's API page reads; the rest of the phone's reading travels as it is. */
export interface APIReading {
  itemsPath: string;
  spelling: string;
  latitudeKey: string;
  longitudeKey: string;
  positionKey: string;
  nameKey?: string | null;
  positionOrder?: string | null;
  colourKey?: string | null;
  imageKey?: string | null;
  shownKeys?: string[];
  /** 171 Only the points where every rule holds are drawn. */
  filter?: APIPointRule[] | null;
  refreshSeconds?: number | null;
  detailRows?: APIDetailRow[] | null;
  cookies?: CookiePreflight | null;
  /** 234 The answer is read as a weather station network (the core's `StationReading`). */
  stations?: { shown: string; [other: string]: unknown } | null;
  [other: string]: unknown;
}

/** 3409: a DXF as `PeerWebDXF` reads it: the phone's systems and the one it found. */
export interface DXFReading {
  fileName: string;
  system: string | null;
  systems: { value: string; title: string }[];
  said: string;
  features: number;
}

/** 3397: a page asked for cookies before the address, as `CookiePreflight` is written. */
export interface CookiePreflight {
  isOn: boolean;
  page: string;
  seconds: number;
}

/** 3397: a row of the sheet's Details card, as `APIDetailRow` is written. */
export interface APIDetailRow {
  id: string;
  title: string;
  symbol: string;
  value: string;
  isCoordinates?: boolean | null;
  isHidden?: boolean | null;
}

/** 171: one condition of a reading's filter, as `APIPointRule` is written. */
export interface APIPointRule {
  key: string;
  op: "is" | "isNot" | "contains" | "notEmpty";
  value?: string | null;
}

export interface APIChoice {
  value: string;
  title: string;
  detail?: string | null;
}

/** 3003: what the phone read of an API, and the reading it would add. */
export interface APIRead {
  reading: APIReading | null;
  paths: string[];
  keys: string[];
  points: number;
  name: string;
  said: string;
  samples?: Record<string, string>;
  /** 171 What the address answered, for the Points page; a phone from before sends none. */
  answer?: unknown;
  keepsCookie?: boolean;
  choices?: { spellings: APIChoice[]; orders: APIChoice[]; refresh: APIChoice[]; cookieAges: APIChoice[] };
  /** 296 The tapped point's Details layout over the steps sent, for a phone that lays one out before adding. */
  layout?: OptionSection;
  /** 407 Sent for bulletins, in the phone's words, by a phone that makes a layer of one's own of them. */
  ownAvalanche?: { areas: string; heights: string; note: string; add: string };
}

/** 3397: how the phone asks beyond the reading: its cookie page, a typed cookie, the colour. */
export interface APIAsk {
  cookies?: CookiePreflight | null;
  cookie?: string;
  tint?: string | null;
  /** 296 The Details layout's steps, each a `details` change as Edit layer sends one; the phone replays them. */
  ops?: Record<string, string>[];
}

/** 60: what the phone's Test or Read said about a layer's address. */
export interface LayerTest {
  reachable: boolean;
  said: string;
}

/** 69: one country's traffic signs, as the phone's Traffic signs key lists them. */
export interface RoadSigns {
  country: string | null;
  countryName: string;
  countries: OptionChoice[];
  signs: { id: string; title: string }[];
}

/** 69: what the key asks: a country picked, the search typed and the view's centre. */
export interface RoadSignsAsk {
  country?: string;
  q?: string;
  near?: string;
}

/** 172: a part of a server layer's look that changed since this layer took it. */
export interface ServerLookPart {
  id: string;
  title: string;
  /** What changed, in the phone's words. */
  changed?: string;
  /** The part was edited here too, so taking the server's loses that edit. */
  changedHere?: boolean;
}

/** 172: the phone's say that a layer's server has a look it has not answered; absent when it has. */
export interface ServerLookAsk {
  server: string;
  version: number;
  parts: ServerLookPart[];
}

export interface LayerOptions {
  layers: { id: string; sections: OptionSection[]; serverLook?: ServerLookAsk }[];
}

export interface PackageRow {
  name: string;
  detail?: string;
  note?: string;
  symbol?: string;
  overlay?: string | null;
  isDrawn?: boolean;
  isSubPackage?: boolean;
  exclusive?: string[];
}

/** 368 The built-in Avalanche bulletin, as `PeerWebPackages.Avalanche` gives it. */
export interface AvalancheOffer {
  name: string;
  symbol: string;
  detail: string;
  footnote: string;
  /** The continents to tick; none until the phone was asked to read them. */
  continents?: OptionSection | null;
}

/** 368 The continents ticked now and the one just clicked, for the phone to tick and sum up. */
export interface AvalancheAsk {
  ticked: string[];
  toggled?: string;
}

export interface Packages {
  rows: PackageRow[];
  ticked: string[];
  /** 368 None from an older phone or the site, nor where the map draws the layer. */
  avalanche?: AvalancheOffer | null;
  /** WED-004C: none from an older phone or the site, nor where the map draws them. */
  savedLayer?: SavedLayerOffer | null;
  /** WED-005C: none from an older phone or the site, nor where shared layers are off. */
  sharedPlaces?: SharedPlacesOffer | null;
}

/** The phone's words for its layer of saved places; `folders` opens with Everything. */
export interface SavedLayerOffer {
  name: string;
  detail: string;
  symbol: string;
  foldersTitle: string;
  footnote: string;
  folders: { id: string; title: string; symbol: string }[];
}

export interface SharedPlacesOffer {
  symbol: string;
  kinds: { id: string; title: string; symbol: string }[];
}

/** 119 One layer of another map; `blocked` says why it cannot be ticked. */
export interface OtherLayer {
  layer: string;
  title: string;
  subtitle: string;
  symbol: string;
  blocked?: string | null;
}

export interface OtherMap {
  map: string;
  name: string;
  symbol: string;
  iconTintHex?: string | null;
  rows: OtherLayer[];
}

export interface OtherLayers {
  groups: OtherMap[];
}

/** 326 A key a copied map came without; the phone names it, never says what it holds. */
export interface MissingKey {
  id: string;
  host: string;
  name: string;
  place: "header" | "query";
  label: string;
}

/** 326 `GET`/`POST /maps/<id>/keys`: what is still missing, and the author's note and manual. */
export interface MapKeys {
  keys: MissingKey[];
  note?: string | null;
  manual?: string | null;
}

/** 325 One holder as the phone's credits sheet lists them; links are web addresses only. */
export interface MapCredit {
  heading: string;
  work?: string | null;
  license?: string | null;
  licenseURL?: string | null;
  sourceURL?: string | null;
  changes?: string | null;
}

export interface LayerCredits {
  layer: string;
  name: string;
  credits: MapCredit[];
}

/** 325 `GET /maps/<id>/credits`: everyone the map draws from, then layer by layer. */
export interface MapCredits {
  contributors: MapCredit[];
  layers: LayerCredits[];
}

export interface ServerPick {
  layer: string;
  [key: string]: unknown;
}

/** 182 What the layer page sets before adding; an older phone ignores it. */
export interface ServerTune {
  name?: string;
  symbol?: string;
  tintHex?: string;
  allowsOffline?: boolean;
  take?: string;
}

/** 182 One way an Esri layer can be taken, the phone's own pick first. */
export interface TakeOffer {
  id: string;
  title: string;
  explains: string;
}

export interface ServerRow {
  kind: "layer" | "note" | string;
  title: string;
  subtitle?: string;
  depth: number;
  pick: ServerPick;
  takes?: TakeOffer[];
  /** 188 An API layer's own address; an older phone sends none. */
  endpoint?: string;
  /** 188 Typed in on the server's page, so it can be removed there. */
  byHand?: boolean;
}

export interface ServerFact {
  name: string;
  value: string;
}

export interface Server {
  id: string;
  name: string;
  line: string;
  rows: ServerRow[];
  /** 27: what the phone's server page shows under General; an older phone sends none. */
  address?: string;
  kind?: string;
  symbol?: string;
  iconTintHex?: string | null;
  facts?: ServerFact[];
  allowsOffline?: boolean;
  /** 188 Whether New layer is offered: every server but a directory. */
  takesLayers?: boolean;
  /** 188 The kind's own name (`arcgis`, `api`…), which says what New layer asks for. */
  kindID?: string;
  /** 187 The header names it is asked with, and whether the phone's keychain holds a value. */
  headers?: { name: string; isSet: boolean }[];
  referrer?: string | null;
  /** 187 The page asked for cookies first, as the server form's login rows set it. */
  login?: CookiePreflight | null;
  /** 406 Whose data its layers say they draw; none where credits are not included. */
  credit?: ServerCredit | null;
  /** 406 What the credits' fields start with where none is kept, off the server's own line. */
  offeredCredit?: ServerCredit | null;
  /** 406 Whether iCloud carries it, `device` where it carries no servers; absent on the site and older phones. */
  iCloud?: "on" | "off" | "device";
  /** 406 The ways to add every layer at once, the best first; absent where not offered. */
  every?: EveryLayer[];
}

/** 406 A server's credit as `maps.json` names its fields. */
export interface ServerCredit {
  holder: string;
  work?: string | null;
  license?: string | null;
  license_url?: string | null;
  source_url?: string | null;
  changes?: string | null;
  /** False for a source credited without its ©. */
  copyright?: boolean | null;
}

/** 406 The layers one way takes, by their ids; no way off Esri. */
export interface EveryLayer {
  take?: { id: string; title: string; explains: string } | null;
  layers: string[];
}

/** 189 From a website: a service the page uses that can be saved as a server; header values stay on the phone. */
export interface FoundServer {
  id: string;
  title: string;
  kind: string;
  kindTitle: string;
  host: string;
  symbol: string;
  address: string;
  headerNames: string[];
}

export interface FoundServers {
  page: string;
  found: FoundServer[];
}

/** 190 Read again's row, and where the layer's picture opens when the phone can draw one. */
export interface ServerPreviewRead {
  works: boolean;
  said: string;
  picture?: { z: number; x: number; y: number; minZoom: number; maxZoom: number } | null;
}

/** 186 A server's own layer page as the phone's shows it; an API layer's wears the scope. */
export interface ServerLayerPage {
  name: string;
  serverName: string;
  scope?: { pill: string; banner: string } | null;
  address?: string | null;
  look: { part: string; title: string; detail?: string | null }[];
  versionNote?: string | null;
  maps: {
    id: string;
    name: string;
    state: "upToDate" | "notAnswered" | "keptOwn" | string;
    stateTitle: string;
    line: string;
  }[];
  zooms?: string | null;
  covers?: string | null;
  footnote: string;
}

/** 294 An API server's layer look as Edit layer lists it: the card's facts and the options of the one layer. */
export interface ServerLook {
  layer: string;
  name: string;
  kind: string;
  symbol?: string | null;
  tintHex?: string | null;
  sections: OptionSection[];
}

/** 187 The server form's address part as sent; a header without a value keeps the phone's. */
export interface ServerForm {
  kind: string;
  address: string;
  referrer: string;
  headers: { name: string; value?: string }[];
  login: CookiePreflight | null;
}

/** 188 A layer typed in on a server's page: an Esri layer's number, else its address. */
export interface ServerLayerTyped {
  name: string;
  address?: string;
  number?: number;
}

export interface ServerList {
  servers: Server[];
  /** 183 The copy a duplicate made, opened as the phone opens it. */
  opened?: string;
  /** 187 How long a login's cookies are kept, as the phone offers it. */
  cookieAges?: APIChoice[];
}

/** 183 A server's name, mark and background as its General changes them; "" tint is Auto. */
export interface ServerChange {
  name?: string;
  symbol?: string;
  tintHex?: string;
  /** 406 A blank holder takes the credit away. */
  credit?: ServerCredit;
  carried?: boolean;
}

export interface AddressReading {
  kind: string;
  title?: string;
  footnote?: string;
  rows: { id: string; title: string; subtitle?: string; refusal?: string }[];
}

export interface ServiceRead {
  address: string;
  reading: AddressReading;
  ticks: Set<string>;
  /** 241 The row that read it: WMS or WMTS by kind, or none for Tile URL's own sorting. */
  kind?: ServiceKind;
}

export type ServiceKind = "wms" | "wmts";

/** 241 A file Add layer takes by its address: a GeoJSON, or a PMTiles or MBTiles archive. */
export type AddressFileKind = "geojson" | "archive";

/** 241 What the phone read of an archive's address: its kind, its size, and whether it streams. */
export interface AddressLook {
  kind: string | null;
  bytes: number | null;
  streams: boolean;
}

/** 137 How far the site's first read has come: the engine's bytes, the zones, and what they held. */
export interface Loading {
  engine?: { done: number; total: number | null };
  zones?: { done: number; total: number };
  records: number;
  files: number;
}

export interface SessionAnswer {
  standing: Standing;
  edits?: boolean;
  device?: string;
  viewers?: number | null;
  /** 78 The site's editor: signed in to iCloud is the permission, so no password is traded. */
  token?: string;
  /** The phone lets a browser load tiles from their source. */
  direct?: boolean;
  /** 411 What `add-tiles` takes as `tileSize`; an older phone names none. */
  tileSizes?: number[];
  /** 412 The phone answers `read-gp` and `run-gp`; an older one says nothing. */
  geoprocessing?: boolean;
  /** 413 The phone answers `built-in-maps`; one from before says nothing, so none is asked. */
  builtInMaps?: boolean;
  /** 185 The site's sign-in window closed or went silent without Apple's answer. */
  signInUnanswered?: boolean;
}

/** 413 A map that comes with the app, its words the phone's own, as `PeerWebBuiltInMap` writes it. */
export interface BuiltInMap {
  id: string;
  name: string;
  summary: string;
  symbol: string;
}

/** 50 What Edit map's Availability and Styles rows read, as `PeerWebMapSwitches.Switches` writes it. */
export interface MapSwitches {
  picker: boolean;
  carPlay: boolean;
  legend: boolean;
  world: boolean;
  /** AJ_X: absent from an older phone; offered where the coverage bounds something. */
  keepInside?: boolean;
  keepInsideOffered?: boolean;
  /** 336 Whether holding the map opens that spot; older phones leave it out. */
  droppedPoint?: boolean;
  legendEverywhere: boolean;
  worldEverywhere: boolean;
  hasNothingToDraw: boolean;
  ownsSettings: boolean;
  groupsByOrigin: boolean;
  groupingOffered: boolean;
  groupingReorders: boolean;
  stylesDisagree: boolean;
  differsFromDefault: boolean;
  layersWithoutStyle: number;
  removedStyles: number;
  /** 53 The styles edited away from what was published; older phones leave it out. */
  editedStyles?: string[];
  /** 62 Who loses the map deleted, as the Maps sheet asks; absent where it offers no Delete. */
  deletion?: "onlyYou" | "everyone" | "yourList";
  /** 118 Edit map's lock, asked of the phone's person; absent from older phones. */
  lock?: LockOffer;
  /** 408 Edit map's iCloud row, in the phone's words; absent where it has no iCloud. */
  iCloud?: CloudRow;
}

/** 408 `PeerWebMapSwitches.CloudRow`: a switch where `isOn` is given, else a line. */
export interface CloudRow {
  title: string;
  detail: string;
  value?: string;
  isOn?: boolean;
}

/** 118 `PeerWebLock.Offer`: the row's state, and the phone's own lines under it. */
export interface LockOffer {
  isOn: boolean;
  mayChange: boolean;
  /** Apple's name for how the phone asks; none is the passcode. */
  brand?: string | null;
  note: string;
  sharedNote?: string | null;
}

/** 112 A region package the style would draw from and this browser does not hold; the core names it. */
export interface RegionNeed {
  region: string;
  piece: string;
}

/** 112 One region's packages as the Edit map card and the map's note list them. */
export interface RegionRow {
  region: string;
  name: string;
  /** What to fetch to see the map: pieces not held, and held ones the catalog has a newer build of. */
  fetch: { piece: string; bytes: number; update: boolean }[];
  held: { piece: string; bytes: number }[];
}

/** 59 A role on a shared map, as `MapShareRole` names it. */
export type ShareRole = "owner" | "admin" | "editor" | "reader";

/** 59 One person on the share, as `PeerWebPeople.Person` writes them. */
export interface SharePerson {
  id: string;
  name: string;
  role: ShareRole;
  line: string;
  hasAccepted: boolean;
  isYou: boolean;
  mayChangeRole: boolean;
  mayRemove: boolean;
}

/** 59 Edit map's People card, as `PeerWebPeople.Roster` writes it. */
export interface SharePeople {
  isShared: boolean;
  role: ShareRole;
  mayInvite: boolean;
  invitesDirectly: boolean;
  people: SharePerson[];
  tally: string;
  link?: string | null;
  linkRole?: ShareRole | null;
  mayChangeLink: boolean;
  heldBy?: string | null;
  caveat: string;
  /** 68 A folder's maps in its share, and those shared alone that stay out. */
  folderLine?: string | null;
  /** 68 Maps put in the folder since it was shared, which Share moves in. */
  addsMore?: boolean | null;
  /** 108 The site only reads a share; the card offers no change and says they are made in the app. */
  readOnly?: boolean;
}

/** 323 One change of a shared map, as `PeerWebHistory.Row` writes it; `at` is seconds since 1970. */
export interface ChangeRow {
  id: string;
  at: number;
  author?: string | null;
  lines: string[];
  canRestore: boolean;
}

/** 323 A shared map's Changes history; the card hides itself unless `isShown`. */
export interface ChangesHistory {
  isShown: boolean;
  rows: ChangeRow[];
}

/** 57 What the page asks Download tiles for: its view, or the view chosen on the map. */
export interface OfflineAsk {
  box: number[];
  chosen: boolean;
  zoom?: number;
  layers?: string[];
  /** 374 The area drawn on the map, longitude first; the box is only its extent. */
  outline?: [number, number][];
}

/** 57 One layer of Download tiles, as `PeerWebOffline.Row` writes it. */
export interface OfflineRow {
  id: string;
  name: string;
  isDownloadable: boolean;
  isIncluded: boolean;
  detail: string;
  bytes: number;
  stored: number;
  storedLine?: string | null;
  job?: string | null;
  fraction?: number | null;
  /** Edit map's question, offered only where the phone would delete. */
  discard?: { ask: string; note: string } | null;
}

/** 57 Download tiles for the whole map, counted by the phone, as `PeerWebOffline.Plan` writes it. */
export interface OfflinePlan {
  area: string;
  box: number[];
  minZoom: number;
  maxZoom: number;
  zoom: number;
  zoomLabel: string;
  limits: string;
  rows: OfflineRow[];
  toFetch: string;
  held: string;
  free: string;
  total: string;
  exceedsSpace: boolean;
  isQueued: boolean;
  cancel?: string | null;
  /** 374 Absent from an older phone, which would store the whole box round a drawn area. */
  tracesArea?: boolean;
}

/** 67 One layer an Esri service publishes, as `PeerWebEsriServices.Layer` writes it. */
export interface EsriLayer {
  id: number;
  name: string;
  symbol: string;
  subtitle: string;
  /** The map's layer drawing it, when the map holds it. */
  layer?: string | null;
  refusal?: string | null;
}

/** 67 A service Edit map lists, with its page's rows. */
export interface EsriService {
  id: string;
  name: string;
  subtitle: string;
  detail: string;
  url: string;
  take: string;
  readAgain: string;
  footnote: string;
  /** The style drawing this service alone, when the map has one. */
  style?: string | null;
  layers: EsriLayer[];
}

export interface EsriListing {
  services: EsriService[];
  /** 376 Absent from the site and an older phone, which read no service's facts. */
  readsInfo?: boolean | null;
}

/** 376 A service's own account of itself, as `PeerWebEsriServices.Info` writes it. */
export interface EsriServiceInfo {
  name: string;
  headline: string;
  facts: { title: string; text: string }[];
}

/** 67 One thing a service's page does, as `PeerWebEsriServices.asked` reads it. */
export type EsriChange = { kind: "add" | "remove"; layer: number } | { kind: "read" } | { kind: "forget" };

/** 412 `read-gp`: a GPServer's tasks and what each asks for, in the phone's words. */
export interface GPInput {
  name: string;
  title: string;
  kind: "text" | "toggle";
  required: boolean;
  value: string;
  placeholder: string;
  choices: string[];
}

export interface GPTask {
  name: string;
  title: string;
  line: string;
  summary: string;
  /** Why the task cannot be run. */
  refusal?: string;
  /** Present where the task takes a point. */
  pointNote?: string;
  inputs: GPInput[];
}

export interface GPListing {
  name: string;
  headline: string;
  footnote: string;
  title: string;
  running: string;
  /** The only task that can run. */
  picked?: string;
  tasks: GPTask[];
}

/** 412 How a started run stands. */
export interface GPJob {
  state: "running" | "done" | "failed";
  said?: string;
  layer?: string;
}

export interface GPRead {
  address: string;
  listing: GPListing;
  task: string | null;
  /** What was typed or ticked; the rest is the task's own default. */
  values: Record<string, string>;
  running: boolean;
  failed: string | null;
}
