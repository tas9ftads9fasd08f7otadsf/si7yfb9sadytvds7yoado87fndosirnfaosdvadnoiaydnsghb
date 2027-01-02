// A stand-in for a sharing phone, so the page is tested in a browser on any machine.
// It serves the page's build and answers as the app's `PeerRouter` does, with the guest
// rules of `PeerWebGuestBook`; `/__test/*` is the phone's side, for the specs to press.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { PAGE_SEGMENTS } from "../src/lib/segments.ts";
import { stationChartsAnswer, stationProperties, stationSheet } from "./station-phone.mjs";
import { readRealMap, realStyle, serveReal } from "./real-map.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.join(HERE, "..", "out");
const FILES_PREFIX = "/web/app/";
const PORT = Number(process.env.PORT || 8765);
const GONE_AFTER = 20000;
const EDIT_KEY = "7Q4K29";
const COOKIE = "riki-guest";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json",
};
// One transparent pixel: a symbol the page lays on as a mask.
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

/** 367: a tile of `PeerWebServerPreviewShapes`: an area, a line and a dot in the server's colour. */
const SHAPES = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" stroke="#1A73E8" \
stroke-linecap="round" stroke-linejoin="round"><g fill="#1A73E8" fill-opacity="0.28" fill-rule="evenodd" \
stroke-width="6"><path d="M96 80L330 60L350 250L120 290Z"/></g><g fill="none" stroke-width="8">\
<path d="M0 400L180 350L512 400"/></g><g fill="#1A73E8" stroke="none"><circle cx="420" cy="180" r="18"/></g></svg>`;

// 93 With REAL_MAP=1 the Riki Maps map comes first, over the regions scripts/real-region.mjs downloaded.
const REAL_ROOT = path.join(HERE, "real");
const realMaps = () => (process.env.REAL_MAP ? [readRealMap(path.join(HERE, "fixtures", "riki-maps.mapson"))] : []);

function freshMaps() {
  const layer = (id, name, kind, symbol) => ({ id, name, kind, symbol, isEnabled: true });
  return [
    {
      id: "6F1E2A10-0000-4000-8000-000000000001",
      name: "High Tatras",
      symbol: "mountain.2",
      iconTintHex: "#3a7d44",
      revision: 1,
      note: "Summer trails",
      category: "Hiking",
      sendsNewFields: true,
      offlineState: "ready",
      bytes: 1_200_000_000,
      changedAt: 1_700_000_000,
      minimumVersion: { app: "0.18.0", browser: "0.30.0", nakedEarth: "0.2.0" },
      drawsRelief: true,
      layers: [
        {
          ...layer("6F1E2A10-0000-4000-8000-0000000000A1", "Trails", "Vector tiles", "figure.hiking"),
          bytes: 263_000_000,
          credits: [
            {
              heading: "© OpenStreetMap contributors",
              work: "OpenStreetMap",
              license: "ODbL 1.0",
              licenseURL: "https://opendatacommons.org/licenses/odbl/1-0/",
              sourceURL: "https://www.openstreetmap.org",
              changes: "Trails drawn from the extract",
            },
          ],
        },
        {
          ...layer("6F1E2A10-0000-4000-8000-0000000000A2", "Huts", "Points", "house"),
          credits: [
            { heading: "ÚGKK SR", copyright: false },
            {
              heading: "© OpenStreetMap contributors",
              work: "OpenStreetMap",
              license: "ODbL 1.0",
              changes: "Trails drawn from the extract",
            },
          ],
        },
      ],
      styles: [
        { id: "6F1E2A10-0000-4000-8000-0000000000B1", name: "Summer", arrangement: { hidden: [] } },
        {
          id: "6F1E2A10-0000-4000-8000-0000000000B2",
          name: "Winter",
          arrangement: { hidden: ["6F1E2A10-0000-4000-8000-0000000000A2"] },
        },
      ],
      nameTranslations: { sk: "Vysoké Tatry" },
      stylesDisagree: true,
      differsFromDefault: true,
      removedStyles: 1,
      mixedSources: true,
    },
    {
      id: "6F1E2A10-0000-4000-8000-000000000002",
      name: "Bratislava",
      symbol: "building.2",
      iconTintHex: null,
      revision: 3,
      // 333 taken from a repository at revision 3; an edit raises the revision, which flags it as the phone's flag does.
      origin: {
        host: "github",
        repository: "nakedearth-maps/mapsons",
        branch: "master",
        path: "app-rikimaps/bratislava.mapson",
        blobSHA: "5f3c0de",
        takenRevision: 3,
        url: "https://github.com/nakedearth-maps/mapsons/blob/master/app-rikimaps/bratislava.mapson",
      },
      note: "",
      layers: [layer("6F1E2A10-0000-4000-8000-0000000000C1", "Streets", "Vector tiles", "road.lanes")],
      access: {
        note: "Ask the author for a key",
        manual: "https://manual.example/bratislava",
        missing: [
          {
            id: "header tiles.example X-Api-Key",
            host: "tiles.example",
            name: "X-Api-Key",
            place: "header",
            label: "Header X-Api-Key for tiles.example",
          },
          {
            id: "query maps.example key",
            host: "maps.example",
            name: "key",
            place: "query",
            label: "Address key key for maps.example",
          },
        ],
      },
      styles: [{ id: "6F1E2A10-0000-4000-8000-0000000000D1", name: "Day", arrangement: { hidden: [] } }],
      editedStyles: ["6F1E2A10-0000-4000-8000-0000000000D1"],
    },
  ];
}

let phone = {
  name: "Riki's iPad",
  asksFirst: false,
  guests: new Map(),
  removedAddresses: new Set(),
  maps: [...realMaps(), ...freshMaps()],
  served: true,
  liveAsks: [],
  regions: freshRegions(),
  location: null,
  tokens: new Set(),
  pairs: new Map(),
  placeAsks: [],
  addedServers: [],
  importedServers: [],
  serverEdits: new Map(),
  goneServers: new Set(),
  identified: [],
  answersServers: false,
  pictureKinds: [],
  dxfAdds: [],
  detailsAsked: [],
  assetCalls: [],
  laysOutDetails: false,
  trainDelay: 3,
  liveWindow: 120,
  liveAnsweredAt: null,
  rowsOnly: false,
  station: null,
  stationAsks: [],
  searchAsks: [],
  searchMissing: false,
  apiAdds: [],
  keptCookie: "",
  languages: ["de", "sk"],
  droppedSymbols: new Set(),
  listsRowIcons: true,
  takesTranslations: true,
  offlineAsks: [],
  discarded: [],
  esriAsks: [],
  keyEntries: [],
  serverLookAnswers: [],
  serverLooks: new Map(),
  serverLookSaves: [],
  serverLookTests: [],
  serverLookDetailsAsked: [],
  apiAnswerEdits: [],
  continentEdits: [],
  withoutOwnAvalanche: false,
  ownAvalancheAdds: [],
  avalancheAddressEdits: [],
  savedFolderEdits: [],
  continentsUnread: false,
  avalancheOffer: {},
  offersSavedLayer: false,
  offersSharedPlaces: false,
  avalancheAsks: [],
  legendEverywhere: true,
  ownsSettings: true,
  shares: freshShares(),
  folderShares: {},
};

// 59: the High Tatras shared with Rita, who joined; Bratislava with nobody yet.
function freshShares() {
  return {
    "6F1E2A10-0000-4000-8000-000000000001": {
      role: "owner",
      linkRole: null,
      link: "https://www.icloud.com/share/0mockTatras",
      people: [
        { id: "you", name: "Riki (you)", role: "owner", hasAccepted: true, isYou: true },
        { id: "rita", name: "Rita", role: "reader", hasAccepted: true, isYou: false },
      ],
    },
  };
}

const ROLE_DETAIL = {
  owner: "Owner",
  admin: "Edits the map, and says who else may",
  editor: "Edits the map",
  reader: "Sees the map as it is",
};

// 59: as `PeerWebPeople.roster` writes the share, with what this phone's role may do.
function roster(id) {
  const share = phone.shares[id];
  const role = share?.role ?? "owner";
  const owns = role === "owner";
  const people = (share?.people ?? []).map((person) => ({
    ...person,
    line: person.hasAccepted ? ROLE_DETAIL[person.role] : "Invited · hasn’t joined yet",
    mayChangeRole: (owns || role === "admin") && person.role !== "owner" && !person.isYou,
    mayRemove: owns && person.role !== "owner",
  }));
  const others = people.filter((person) => person.role !== "owner");
  return {
    isShared: share != null,
    role,
    mayInvite: owns || role === "admin",
    invitesDirectly: owns,
    people,
    tally: others.length ? `${others.filter((person) => person.hasAccepted).length} joined` : "",
    link: owns ? (share?.link ?? null) : null,
    linkRole: share?.linkRole ?? null,
    mayChangeLink: owns && share != null,
    heldBy: null,
    caveat: "Admin is a role this app keeps, not a lock iCloud enforces.",
  };
}

// 59: as `PeerWebPeople.refusal` and `PeerWebSharing` carry out one ask; null when refused.
function askPeople(id, query) {
  const OFFERED = ["reader", "editor", "admin"];
  const role = phone.shares[id]?.role ?? "owner";
  const owns = role === "owner";
  const made = () =>
    (phone.shares[id] ??= {
      role: "owner",
      linkRole: null,
      link: `https://www.icloud.com/share/0mock${id.slice(-4)}`,
      people: [{ id: "you", name: "Riki (you)", role: "owner", hasAccepted: true, isYou: true }],
    });
  const person = (wanted) => phone.shares[id]?.people.find((each) => each.id === wanted);
  if (query.get("share") === "1") return owns ? made() : null;
  if (query.has("invite")) {
    const address = (query.get("invite") || "").trim().toLowerCase();
    const asked = query.get("role") || "reader";
    if (!(owns || role === "admin") || !address.includes("@") || !OFFERED.includes(asked)) return null;
    made().people.push({ id: `invited-${address}`, name: address, role: asked, hasAccepted: false, isYou: false });
    return true;
  }
  if (query.has("person")) {
    const found = person(query.get("person"));
    if (!found || found.role === "owner" || !OFFERED.includes(query.get("role")) || !(owns || role === "admin"))
      return null;
    found.role = query.get("role");
    return true;
  }
  if (query.has("remove")) {
    const found = person(query.get("remove"));
    if (!owns || !found || found.role === "owner") return null;
    phone.shares[id].people = phone.shares[id].people.filter((each) => each !== found);
    return true;
  }
  if (query.has("link") && owns && phone.shares[id]) {
    const link = query.get("link");
    if (link !== "none" && !OFFERED.includes(link)) return null;
    phone.shares[id].linkRole = link === "none" ? null : link;
    return true;
  }
  return null;
}

// 68: as `PeerWebFolderSharing.roster`: no removal or link choice, and what travels in the share.
function folderRoster(id) {
  const share = phone.folderShares[id];
  const inside = phone.maps.filter((each) => each.stackID === id);
  const carried = inside.filter((each) => share?.carried.includes(each.id)).length;
  const saved = phone.shares;
  phone.shares = { [id]: share };
  const made = roster(id);
  phone.shares = saved;
  const owns = made.role === "owner";
  return {
    ...made,
    isShared: share != null,
    mayInvite: owns,
    mayChangeLink: false,
    linkRole: null,
    people: made.people.map((person) => ({ ...person, mayRemove: false })),
    folderLine: share
      ? `${carried} of ${inside.length} maps travel in this share`
      : `${inside.length} maps would travel in this share`,
    addsMore: owns && share != null && carried < inside.length,
  };
}

// 68: as `PeerWebFolderSharing.carryOut`: the folder's maps move in, then the share is made or used.
function askFolderPeople(id, query) {
  const share = phone.folderShares[id];
  const owns = (share?.role ?? "owner") === "owner";
  const inside = phone.maps.filter((each) => each.stackID === id).map((each) => each.id);
  const made = () => {
    phone.folderShares[id] ??= {
      role: "owner",
      linkRole: null,
      link: `https://www.icloud.com/share/0folder${id.slice(-4)}`,
      people: [{ id: "you", name: "Riki (you)", role: "owner", hasAccepted: true, isYou: true }],
      carried: [],
    };
    phone.folderShares[id].carried = inside;
    return phone.folderShares[id];
  };
  if (query.has("remove") || query.has("link")) return null;
  if (query.get("share") === "1") return owns ? made() : null;
  if (query.has("invite")) {
    const address = (query.get("invite") || "").trim().toLowerCase();
    if (!owns || !address.includes("@")) return null;
    made().people.push({
      id: `invited-${address}`,
      name: address,
      role: query.get("role") || "reader",
      hasAccepted: false,
      isYou: false,
    });
    return true;
  }
  if (query.has("person")) {
    const found = share?.people.find((each) => each.id === query.get("person"));
    if (!found || found.role === "owner") return null;
    found.role = query.get("role");
    return true;
  }
  return null;
}

// 2802: the High Tatras on the phone, Prešov's region not yet.
function freshRegions() {
  return {
    drawn: [{ id: "vysoke-tatry-vychod", name: "Vysoké Tatry", box: [19.9, 49.09, 20.32, 49.32], bytes: 412_000_000 }],
    downloadable: [{ id: "presovsky", name: "Prešovský kraj", box: [20.4, 48.6, 22.6, 49.6] }],
    downloading: [],
  };
}

const BUILT_IN_MAPS = [
  {
    id: "5A1D0001-0000-4000-A000-000000000001",
    name: "Riki Maps",
    summary: "Riki's own cartography, from the regions you download",
    symbol: "map",
  },
];

function reset() {
  phone = {
    name: "Riki's iPad",
    asksFirst: false,
    guests: new Map(),
    removedAddresses: new Set(),
    maps: [...realMaps(), ...freshMaps()],
    served: true,
    liveAsks: [],
    regions: freshRegions(),
    location: null,
    debugging: false,
    tokens: new Set(),
    pairs: new Map(),
    placeAsks: [],
    addedServers: [],
    importedServers: [],
    serverEdits: new Map(),
    goneServers: new Set(),
    identified: [],
    answersServers: false,
    pictureKinds: [],
    dxfAdds: [],
    detailsAsked: [],
    assetCalls: [],
    laysOutDetails: false,
    trainDelay: 3,
    liveWindow: 120,
    liveAnsweredAt: null,
    rowsOnly: false,
    station: null,
    stationAsks: [],
    searchAsks: [],
    searchMissing: false,
    apiAdds: [],
    keptCookie: "",
    languages: ["de", "sk"],
    droppedSymbols: new Set(),
    listsRowIcons: true,
    takesTranslations: true,
    offlineAsks: [],
    discarded: [],
    esriAsks: [],
    keyEntries: [],
    serverLookAnswers: [],
    serverLooks: new Map(),
    serverLookSaves: [],
    serverLookTests: [],
    serverLookDetailsAsked: [],
    apiAnswerEdits: [],
    continentEdits: [],
    withoutOwnAvalanche: false,
    ownAvalancheAdds: [],
    avalancheAddressEdits: [],
    savedFolderEdits: [],
    continentsUnread: false,
    avalancheOffer: {},
    offersSavedLayer: false,
    offersSharedPlaces: false,
    avalancheAsks: [],
    legendEverywhere: true,
    ownsSettings: true,
    shares: freshShares(),
    folderShares: {},
  };
}

// MARK: - The guest book, as `PeerWebGuestBook` keeps it

function tokenOf(request) {
  for (const pair of (request.headers.cookie || "").split(";")) {
    const [name, value] = pair.split("=").map((part) => part?.trim());
    if (name === COOKIE && value) return value;
  }
  return null;
}

function addressOf(request) {
  return (request.headers["x-test-address"] || request.socket.remoteAddress || "?").replace(/^::ffff:/, "");
}

function arrive(request) {
  const token = tokenOf(request);
  const known = token && phone.guests.get(token);
  if (known) {
    known.lastSeen = Date.now();
    return { guest: known, isNew: false };
  }
  const address = addressOf(request);
  const id = token && /^[0-9a-f]{32}$/.test(token) ? token : randomUUID().replaceAll("-", "");
  const standing = phone.removedAddresses.has(address) ? "removed" : phone.asksFirst ? "waiting" : "admitted";
  const guest = {
    id,
    address,
    agent: request.headers["user-agent"] || "",
    standing,
    since: Date.now(),
    lastSeen: Date.now(),
  };
  phone.guests.set(id, guest);
  return { guest, isNew: id !== token };
}

function present() {
  return [...phone.guests.values()]
    .filter((guest) => guest.standing !== "removed" && Date.now() - guest.lastSeen < GONE_AFTER)
    .sort((a, b) => a.since - b.since);
}

function viewers() {
  return present().filter((guest) => guest.standing === "admitted").length;
}

function isBrowser(request) {
  return (request.headers["user-agent"] || "").startsWith("Mozilla/") || Boolean(request.headers["sec-fetch-mode"]);
}

function refuses(request) {
  const token = tokenOf(request);
  if (!token && !isBrowser(request)) return false;
  return phone.guests.get(token)?.standing !== "admitted";
}

// Item 2019: a password, typed with any case or gaps, as `PeerServerChoices.typed` reads it.
const typed = (key) => (key || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
// 2944: the password is traded once for a token; edits carry the token as a bearer.
const opensEditing = (request) => typed(request.headers["x-riki-edit"]) === EDIT_KEY;
const bearsToken = (request) => phone.tokens.has((request.headers.authorization || "").replace(/^Bearer /, ""));

// 136: Publish to the gallery as `PeerWebPublishRoute` answers: the offer, a request weighed in the sheet's order,
// one ask at a time waiting on the phone's person, and the answer it gives after a few polls.
const PUBLISH_CATEGORIES = [
  { id: "hiking", name: "Hiking", symbol: "figure.hiking" },
  { id: "city", name: "City", symbol: "building.2" },
  { id: "nature", name: "Nature", symbol: "leaf" },
];
const PUBLISH_MESSAGES = {
  noSuchMap: "No such map",
  notYours: "This map is shared with this phone to look at, not to change",
  locked: "This map is locked on the phone",
  builtIn: "A map the app ships is not published",
  off: "Publishing is switched off in this app",
  unsigned: "It came from a file the app did not sign, so it can't go to the gallery",
  notSignedIn: "Not signed in to iCloud. Sign in in the Settings app.",
  name: "Add a name",
  category: "Choose a category",
  summary: "Say what it shows",
  coverage: "Choose where it covers",
  changes: "Say what changed",
  keysNote: "Say how to get the keys",
  manual: "Fix the web address",
  replaces: "Agree that the gallery's map takes this one's place",
  language: "The app has no such language",
  publicName: "Give the name shown beside what you publish",
  notConfirmed: "The phone's person did not publish it",
  busy: "Too many publications wait on the phone",
  expired: "The phone was not answered in time; ask again",
};
const PUBLISH_STATUS = { noSuchMap: 404, notYours: 403, locked: 403, notConfirmed: 403, busy: 429 };
const publishState = () =>
  (phone.publishing ??= {
    leftOut: false,
    signedIn: true,
    update: false,
    needsName: false,
    noCoverage: false,
    answer: "sent",
    polls: 2,
    asks: new Map(),
    requests: [],
    sent: [],
  });

const publishRefused = (response, refusal) =>
  send(
    response,
    PUBLISH_STATUS[refusal] ?? 409,
    JSON.stringify({ refusal, message: PUBLISH_MESSAGES[refusal] }),
    "application/json",
  );

// What stops the map going out whatever the page wrote, as `PeerWebPublish.refusal(of: standing)` weighs it.
function publishStops(each) {
  const state = publishState();
  if (each.locked) return "locked";
  if (!phone.ownsSettings) return "notYours";
  if (each.builtIn) return "builtIn";
  return state.signedIn ? null : "notSignedIn";
}

function publishOffer(each) {
  const state = publishState();
  const texts = { en: { title: each.name, body: each.note ?? "" } };
  for (const [code, title] of Object.entries(each.nameTranslations ?? {})) texts[code] = { title, body: "" };
  return {
    refusal: publishStops(each),
    language: "en",
    isUpdate: state.update,
    texts,
    categories: PUBLISH_CATEGORIES,
    coverage: state.noCoverage ? null : { countries: ["SK", "PL"] },
    coverageLine: state.noCoverage
      ? "The whole world, countries or regions where its tiles and features are."
      : "Slovakia, Poland",
    places: state.noCoverage ? [] : ["Slovakia", "Poland"],
    leftOut: state.leftOut ? ["Mapy.cz key"] : [],
    keysNote: "",
    manualURL: "",
    hasPreview: Boolean(each.previewPicture),
    publicName: state.needsName ? "" : "Riki",
    needsPublicName: state.needsName,
  };
}

// The first thing the sheet's Send says is missing, then the agreement and the public name, as the phone orders them.
function publishMissing(each, body) {
  const state = publishState();
  const main = body.texts?.en;
  if (!Object.keys(body.texts ?? {}).every((code) => code === "en" || ["sk", "de", "cs", "pl"].includes(code)))
    return "language";
  if (!main?.title?.trim()) return "name";
  if (!PUBLISH_CATEGORIES.some((one) => one.id === body.category)) return "category";
  if (!main.body?.trim()) return "summary";
  if (!body.coverage || !(body.coverage.countries?.length || body.coverage.world)) return "coverage";
  if (state.update && !body.changes?.trim()) return "changes";
  if (state.leftOut && !body.keysNote?.trim()) return "keysNote";
  const manual = (body.manualURL ?? "").trim();
  if (manual && !/^https?:\/\/[^ ]+$/.test(manual)) return "manual";
  if (!state.update && body.replaces !== true) return "replaces";
  if (state.needsName && !(body.publicName ?? "").trim()) return "publicName";
  return null;
}

// How the phone's person has answered after `polls` polls: yes, no, an error, or never.
function publishPolled(ask) {
  const state = publishState();
  if (ask.answer.state === "waiting") {
    ask.polled += 1;
    if (state.answer !== "wait" && ask.polled > state.polls) {
      ask.answer =
        state.answer === "refused"
          ? { state: "refused", refusal: "notConfirmed", message: PUBLISH_MESSAGES.notConfirmed }
          : state.answer === "failed"
            ? { state: "failed", message: "iCloud could not be reached" }
            : { state: "sent", submission: `Submission-${state.sent.length + 1}` };
      if (ask.answer.state === "sent") state.sent.push(ask.request);
    }
  }
  return ask.answer;
}
// 135: the phone's saved places as `PeerWebSaved` lists them, newest first; Spring has no mark of its own.
const SAVED_FOLDERS = [
  {
    id: "5A1E0000-0000-4000-8000-000000000001",
    name: "Tatras",
    symbol: "mountain.2",
    colour: "#336699",
    isShared: false,
    isSharedWithMe: false,
  },
  {
    id: "5A1E0000-0000-4000-8000-000000000002",
    name: "Hikes of Rita",
    symbol: "figure.hiking",
    isShared: true,
    isSharedWithMe: true,
  },
];
const SAVED_ROWS = [
  {
    id: "5A1E1000-0000-4000-8000-000000000001",
    name: "Chata pri Zelenom plese",
    kind: "point",
    category: "Shelter",
    latitude: 49.2,
    longitude: 20.2,
    folderID: SAVED_FOLDERS[0].id,
    note: "Water at the back door",
    symbol: "house.fill",
    ink: "#B5651D",
    mapName: "High Tatras",
    layerName: "Huts",
    savedAt: "2026-05-04T08:30:00Z",
    isComplete: true,
  },
  {
    id: "5A1E1000-0000-4000-8000-000000000002",
    name: "Tatranska magistrala",
    kind: "line",
    category: "Trail",
    latitude: 49.15,
    longitude: 20.1,
    bounds: { south: 49.1, west: 20.0, north: 49.2, east: 20.2 },
    folderID: SAVED_FOLDERS[1].id,
    symbol: "figure.hiking",
    ink: "#2E8B57",
    mapName: "High Tatras",
    layerName: "Trails",
    savedAt: "2026-04-02T08:30:00Z",
    isComplete: false,
  },
  {
    id: "5A1E1000-0000-4000-8000-000000000003",
    name: "Strbske pleso",
    kind: "area",
    category: "Lake",
    latitude: 49.12,
    longitude: 20.06,
    bounds: { south: 49.11, west: 20.05, north: 49.13, east: 20.07 },
    note: "Swim in summer",
    symbol: "drop.fill",
    ink: "#1E90FF",
    savedAt: "2026-03-03T08:30:00Z",
    isComplete: true,
  },
  {
    id: "5A1E1000-0000-4000-8000-000000000004",
    name: "Spring",
    kind: "point",
    latitude: 49.0,
    longitude: 20.0,
    savedAt: "2026-02-01T08:30:00Z",
    isComplete: true,
  },
];

// 135: the whole shape a row leaves out, as GeoJSON; a point is its spot.
function savedShape(row) {
  const { south, west, north, east } = row.bounds ?? {};
  const geometry =
    row.kind === "line"
      ? {
          type: "LineString",
          coordinates: [
            [west, south],
            [(west + east) / 2, north],
            [east, south],
          ],
        }
      : row.kind === "area"
        ? {
            type: "Polygon",
            coordinates: [
              [
                [west, south],
                [east, south],
                [east, north],
                [west, north],
                [west, south],
              ],
            ],
          }
        : { type: "Point", coordinates: [row.longitude, row.latitude] };
  return { type: "Feature", id: row.id, geometry, properties: row };
}

// 308: what the phone's edits left, copied from the rows above once per reset; `editable` is a phone that takes edits.
const savedState = () =>
  (phone.saved ??= {
    empty: false,
    gone: false,
    total: null,
    editable: false,
    rows: structuredClone(SAVED_ROWS),
    folders: structuredClone(SAVED_FOLDERS),
    requests: [],
  });

// 308: as `PeerWebSaved` words a folder's powers: Rita's is someone else's and read only.
const savedFolderTold = (folder) => {
  const canEdit = !folder.isSharedWithMe;
  return { ...folder, canEdit, canRename: canEdit, canDelete: canEdit && !folder.isShared };
};

const SAVED_MARKS = {
  kind: "symbols",
  title: "Icon",
  key: "pointIcon",
  options: [
    { id: "house.fill", title: "house.fill", detail: "Places" },
    { id: "drop.fill", title: "drop.fill", detail: "Places" },
    { id: "figure.hiking", title: "figure.hiking", detail: "Sport" },
    { id: "star.fill", title: "star.fill", detail: "Sport" },
  ],
  palette: ["star.fill", "house.fill"],
};

const savedChanged = (state, more = {}) => ({
  features: [],
  deletedFeatures: [],
  folders: [],
  deletedFolders: [],
  ...more,
  total: state.rows.length,
});

// 318: Export as `PeerWebSavedExport` answers: the file of the format, named by its folder, place or "Saved".
function savedExport(response, state, url) {
  const format = url.searchParams.get("format") || "kmz";
  state.requests.push({ path: "export", query: url.search });
  const folder = state.folders.find((each) => each.id === url.searchParams.get("folder"));
  const name = folder?.name ?? "Saved";
  return send(response, 200, `<${format}/>`, "application/octet-stream", {
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${name}.${format}`)}`,
    "Cache-Control": "no-store",
  });
}

// 318: Import as `PeerWebSavedEdit` reads a file: a `.gpx` holds Lake and Ridge, anything else nothing.
async function savedImport(request, response, state, url) {
  const query = url.searchParams;
  state.requests.push({ path: "import", query: url.search });
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  state.requests.at(-1).bytes = Buffer.concat(chunks).length;
  const file = query.get("file") || "";
  if (!file.endsWith(".gpx")) {
    return send(response, 422, "Nothing in this file could be read as places, lines or areas.");
  }
  const stem = file.replace(/\.[^.]*$/, "");
  const into = query.get("into") || "new";
  const target = into === "new" ? undefined : state.folders.find((each) => each.id === into);
  const skipped = into === "unfiled" ? 0 : 1;
  if (query.get("preview") === "1") {
    return json(response, {
      title: `Import \u201C${stem}\u201D`,
      summary: "1 points \u00B7 1 lines",
      importable: 2 - skipped,
      skipped,
      ...(skipped ? { skippedNote: `${skipped} already saved, skipped` } : {}),
      fileFolders: [],
    });
  }
  const made = target
    ? null
    : into === "unfiled"
      ? null
      : {
          id: "5A1E0000-0000-4000-8000-0000000000F9",
          name: query.get("folderName") || stem,
          symbol: "folder",
          isShared: false,
          isSharedWithMe: false,
        };
  if (made) state.folders.push(made);
  const folderID = made?.id ?? target?.id;
  const rows = ["Ridge", ...(skipped ? [] : ["Lake"])].map((name, index) => ({
    id: `5A1E2000-0000-4000-8000-00000000000${index}`,
    name,
    kind: name === "Ridge" ? "line" : "point",
    latitude: 49.1,
    longitude: 20.1,
    ...(folderID ? { folderID } : {}),
    savedAt: "2026-07-01T08:30:00Z",
    isComplete: true,
  }));
  state.rows.unshift(...rows);
  return json(response, savedChanged(state, { features: rows, folders: made ? [savedFolderTold(made)] : [] }));
}

// 308: the Saved tab's edits as `PeerWebSavedEdit` takes them; the rules themselves are the core's own.
async function savedEdit(request, response, state, rest) {
  state.requests.push({ path: rest.join("/"), query: new URL(request.url, "http://x").search });
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  let body = {};
  try {
    body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
  } catch {
    return send(response, 400, "Send a JSON object");
  }
  state.requests.at(-1).body = body;
  const folder = (id) => state.folders.find((each) => each.id === id);
  const editableIn = (row) => !row.folderID || savedFolderTold(folder(row.folderID)).canEdit;
  const told = (value) => json(response, value, { "Cache-Control": "no-store" });
  if (rest.length === 2 && rest[1] === "copy") {
    // 318: Save a copy, as `PeerWebSavedEdit` plans it: a new place of the person's, its look kept
    const source = state.rows.find((each) => each.id === rest[0]);
    if (!source) return send(response, 404, "No such saved place");
    const copy = { ...source, id: "5A1E3000-0000-4000-8000-000000000001", savedAt: "2026-07-02T08:30:00Z" };
    if (body.folder) copy.folderID = body.folder;
    else delete copy.folderID;
    state.rows.unshift(copy);
    return told(savedChanged(state, { features: [copy] }));
  }
  if (state.failing) return send(response, 500, "The phone could not save that");
  if (rest[0] === "move" || rest[0] === "delete") {
    const found = state.rows.filter((row) => body.ids?.includes(row.id));
    if (!found.length) return send(response, 404, "No such saved place");
    if (!found.every(editableIn)) return send(response, 403, "This folder is read only on this phone");
    if (rest[0] === "delete") {
      state.rows = state.rows.filter((row) => !found.includes(row));
      return told(savedChanged(state, { deletedFeatures: found.map((row) => row.id) }));
    }
    if (body.folder && !folder(body.folder)) return send(response, 404, "No such folder");
    if (body.folder && !savedFolderTold(folder(body.folder)).canEdit) {
      return send(response, 403, "This folder is read only on this phone");
    }
    for (const row of found) row.folderID = body.folder ?? undefined;
    return told(savedChanged(state, { features: found }));
  }
  if (rest[0] === "folders") {
    if (rest.length === 1) {
      if (!String(body.name ?? "").trim()) return send(response, 400, "A name cannot be empty");
      const made = {
        id: `5A1E0000-0000-4000-8000-0000000000${10 + state.folders.length}`,
        name: body.name.trim(),
        symbol: "folder",
        isShared: false,
        isSharedWithMe: false,
      };
      state.folders.push(made);
      return told(savedChanged(state, { folders: [savedFolderTold(made)] }));
    }
    const found = folder(rest[1]);
    if (!found) return send(response, 404, "No such folder");
    if (!savedFolderTold(found).canRename) return send(response, 403, "This folder is read only on this phone");
    if (rest[2] === "delete") {
      const keep = new URL(request.url, "http://x").searchParams.get("features");
      if (keep !== "keep" && keep !== "delete") return send(response, 400, "Say features=keep or features=delete");
      if (!savedFolderTold(found).canDelete) return send(response, 409, "Stop sharing this folder on the phone first");
      const inside = state.rows.filter((row) => row.folderID === found.id);
      state.folders = state.folders.filter((each) => each !== found);
      if (keep === "delete") state.rows = state.rows.filter((row) => !inside.includes(row));
      else for (const row of inside) row.folderID = undefined;
      return told(
        savedChanged(state, {
          deletedFolders: [found.id],
          ...(keep === "delete" ? { deletedFeatures: inside.map((row) => row.id) } : { features: inside }),
        }),
      );
    }
    found.name = String(body.name ?? "").trim() || found.name;
    return told(savedChanged(state, { folders: [savedFolderTold(found)] }));
  }
  const row = state.rows.find((each) => each.id === rest[0]);
  if (!row) return send(response, 404, "No such saved place");
  if (!editableIn(row)) return send(response, 403, "This folder is read only on this phone");
  if (typeof body.name === "string" && !body.name.trim()) return send(response, 400, "A name cannot be empty");
  for (const key of ["name", "note", "category", "symbol", "ink"]) {
    if (!(key in body)) continue;
    const text = body[key] == null ? "" : String(body[key]).trim();
    if (text) row[key] = key === "ink" ? text.toUpperCase() : text;
    else delete row[key];
  }
  return told(savedChanged(state, { features: [row] }));
}

// MARK: - Answers

function send(response, status, body, type = "text/plain; charset=utf-8", headers = {}) {
  response.writeHead(status, { "Content-Type": type, ...headers });
  response.end(body);
}

const json = (response, value, headers = {}) =>
  send(response, 200, JSON.stringify(value), "application/json", { "Cache-Control": "no-store", ...headers });

const gpJobs = new Map();
const GP_LISTING = {
  name: "Tools",
  headline: "GPServer · 2 tasks",
  footnote: "Pick one task.",
  title: "Tasks",
  running: "Running…",
  picked: "Reach",
  tasks: [
    {
      name: "Reach",
      title: "Reach",
      line: "1 settings · runs in the background",
      summary: "",
      pointNote: "It works from one point: the map's centre when you add it.",
      inputs: [
        {
          name: "far",
          title: "Distance",
          kind: "text",
          required: true,
          value: "500",
          placeholder: "Required",
          choices: [],
        },
      ],
    },
    {
      name: "Report",
      title: "Report",
      line: "It produces GPString, which is not a map.",
      summary: "",
      refusal: "It produces GPString, which is not a map.",
      inputs: [],
    },
  ],
};

const FOLDER_SYMBOLS = ["square.stack", "folder", "tray.full"];

function shelve(asked) {
  const byID = new Map(phone.maps.map((each) => [each.id, each]));
  const folderOf = (id) => phone.maps.filter((each) => each.stackID === id);
  if (asked.has("order")) {
    const order = asked.get("order").split(",");
    if (!order.every((id) => byID.has(id))) return false;
    const queue = order.map((id) => byID.get(id));
    phone.maps = phone.maps.map((each) => (order.includes(each.id) ? queue.shift() : each));
  } else if (asked.has("sort")) {
    const down = asked.get("sort") === "nameDescending";
    phone.maps.sort((one, other) => one.name.localeCompare(other.name) * (down ? -1 : 1));
  } else if (asked.has("folder")) {
    const stackID = randomUUID().toUpperCase();
    for (const id of asked.get("maps").split(","))
      Object.assign(byID.get(id), { stackID, stackName: asked.get("folder") });
  } else if (asked.has("leave")) {
    Object.assign(byID.get(asked.get("leave")), { stackID: undefined, stackName: undefined });
  } else if (asked.has("map")) {
    const name = folderOf(asked.get("stack"))[0]?.stackName;
    Object.assign(byID.get(asked.get("map")), { stackID: asked.get("stack"), stackName: name });
  } else if (asked.has("name")) {
    for (const each of folderOf(asked.get("stack"))) each.stackName = asked.get("name");
  } else if (asked.has("symbol") || asked.has("iconTint")) {
    // 56: as `PeerWebShelf` dresses a folder: an offered mark, a colour or blank for automatic.
    const members = folderOf(asked.get("stack"));
    const symbol = asked.get("symbol");
    const tint = (asked.get("iconTint") ?? "").toUpperCase();
    if (!members.length) return false;
    if (symbol !== null && !FOLDER_SYMBOLS.includes(symbol)) return false;
    if (symbol === null && tint && !/^#[0-9A-F]{6}$/.test(tint)) return false;
    for (const each of members) {
      if (symbol !== null) each.stackSymbol = symbol;
      else each.stackIconTintHex = tint || undefined;
    }
  } else {
    return false;
  }
  return true;
}

function catalog() {
  return {
    deviceID: "mock",
    name: phone.name,
    model: "iPad",
    version: 1,
    appVersion: "0.20.0",
    sharesLocation: phone.location ? true : undefined,
    isDebugging: phone.debugging ? true : undefined,
    maps: phone.maps.map((each) => ({
      id: each.id,
      name: each.name,
      symbol: each.symbol,
      category: each.category,
      repository: listedOrigin(each),
      iconTintHex: each.iconTintHex,
      revision: each.revision,
      minimumVersion: each.minimumVersion,
      stackID: each.stackID,
      stackName: each.stackName,
      stackSymbol: each.stackID ? (each.stackSymbol ?? "square.stack") : undefined,
      stackIconTintHex: each.stackID ? each.stackIconTintHex : undefined,
      layers: each.layers.map(({ id, name, kind, symbol, isLive, bytes }) => ({
        id,
        name,
        kind,
        symbol,
        isLive,
        // 141: as `PeerWebSizes` counts what the phone holds since 3491; an older phone sends none.
        bytes: phone.noSizes ? undefined : bytes,
        // 58: as `MapDefinition.origin(of:)` falls back to a layer's kind.
        origin: { key: `kind:${kind}`, title: kind, symbol },
      })),
      ...newFields(each),
    })),
  };
}

// 128: as `PeerSharedMap` carries them since 3490; a map without `sendsNewFields` answers as an older phone.
function newFields(each) {
  if (!each.sendsNewFields) return {};
  const share = phone.shares[each.id];
  const others = (share?.people ?? []).filter((person) => person.role !== "owner").length;
  return {
    styles: each.styles.map((style) => style.name),
    styleIDs: each.styles.map((style) => style.id),
    note: each.note || undefined,
    role: each.role ?? (share?.role === "reader" ? "view" : share?.role === "editor" ? "edit" : "own"),
    people: each.people ?? others,
    isLocked: each.isLocked ?? each.locked === true,
    offline: each.offlineState,
    bytes: each.bytes,
    changedAt: each.changedAt,
  };
}

// 371 The phone tells a taken map's repository in its listing too, from the same record as the map's `origin`.
function listedOrigin(each) {
  const { origin, repository: listed } = each;
  if (listed) return { ...listed, changedHere: listed.changedHere || each.revision > 1 };
  if (!origin) return undefined;
  const { host, repository, branch, path } = origin;
  return { host, name: repository, branch, path, changedHere: each.revision > origin.takenRevision };
}

// 332: two maps taken from repositories, as the phone lists them: github.com, and a self-hosted GitLab edited here.
function repositoryMaps() {
  const made = (number, name, repository) => ({
    id: `6F1E2A10-0000-4000-8000-00000000F1${number}`,
    name,
    symbol: "map",
    iconTintHex: null,
    revision: 1,
    note: "",
    repository,
    layers: [],
    styles: [{ id: `6F1E2A10-0000-4000-8000-00000000E1${number}00`, name: "Day", arrangement: { hidden: [] } }],
  });
  return [
    made(1, "Tatras from GitHub", {
      host: "github",
      name: "hikers/tatras",
      branch: "main",
      path: "maps/tatras.mapson",
      changedHere: false,
    }),
    made(2, "Rail from GitLab", {
      host: "gitlab",
      address: "https://git.example.org",
      name: "transit/rail",
      branch: "release 2",
      path: "maps/rail.mapson",
      changedHere: true,
    }),
  ];
}

// 148: W17's sample maps (web-redesign.md §1.2), each pill kind once: the sharing, offline, size and version lines.
function sampleMaps() {
  const at = (daysAgo, month, day) => {
    const when = new Date();
    if (daysAgo != null) when.setDate(when.getDate() - daysAgo);
    // last year's, or the day is still to come for most of the year
    else when.setFullYear(when.getFullYear() - 1, month, day);
    when.setHours(12, 0, 0, 0);
    return Math.floor(when.getTime() / 1000);
  };
  const made = (number, name, layers, styles, more) => ({
    id: `6F1E2A10-0000-4000-8000-00000000F0${number}`,
    name,
    symbol: "map",
    iconTintHex: null,
    revision: 1,
    note: "",
    sendsNewFields: true,
    layers: Array.from({ length: layers }, (_, place) => ({
      id: `6F1E2A10-0000-4000-8000-00000000F${number}${place.toString(16).padStart(2, "0")}`,
      name: `${name} ${place + 1}`,
      kind: "Vector tiles",
      symbol: "map",
      isEnabled: true,
    })),
    styles: Array.from({ length: styles }, (_, place) => ({
      id: `6F1E2A10-0000-4000-8000-00000000E${number}${place.toString(16).padStart(2, "0")}`,
      name: ["Day", "Night", "Print", "Relief"][place],
      arrangement: { hidden: [] },
    })),
    ...more,
  });
  return [
    made(1, "Doprava", 7, 3, {
      symbol: "tram",
      iconTintHex: "#3a7d44",
      note: "Trains, trams and buses",
      role: "own",
      people: 3,
      offlineState: "ready",
      bytes: 1_200_000_000,
      changedAt: at(0),
      category: "Transit",
    }),
    made(2, "Riki Maps", 12, 4, {
      symbol: "map.fill",
      role: "own",
      people: 0,
      offlineState: "ready",
      bytes: 854_000_000,
      changedAt: at(1),
      category: "Reference",
    }),
    made(3, "Historická 2", 5, 2, {
      symbol: "clock",
      note: "Old maps of the region",
      role: "view",
      people: 0,
      offlineState: "online",
      changedAt: at(null, 9, 3),
      minimumVersion: { app: "0.18.0" },
    }),
    made(4, "Trains in Slovakia", 3, 1, {
      symbol: "tram.fill",
      role: "own",
      people: 0,
      offlineState: "partly",
      bytes: 96_000_000,
      changedAt: at(null, 8, 28),
    }),
    made(5, "Fitness", 8, 1, {
      symbol: "figure.run",
      role: "edit",
      people: 2,
      offlineState: "update",
      bytes: 182_000_000,
      changedAt: at(null, 8, 12),
    }),
  ];
}

// 2957: as `PeerWebCoverage` answers: the places to pick, and a map's choices said in a line.
const COVERAGE_PLACES = {
  continents: [
    { id: "europe", name: "Europe" },
    { id: "asia", name: "Asia" },
  ],
  countries: [
    { id: "AT", name: "Austria" },
    { id: "CZ", name: "Czechia" },
    { id: "SK", name: "Slovakia" },
  ],
  regions: [
    { id: "presovsky", name: "Prešovský kraj", country: "SK", isRange: false },
    { id: "kosicky", name: "Košický kraj", country: "SK", isRange: false },
    { id: "vysoke-tatry-vychod", name: "Vysoké Tatry", country: "SK", isRange: true, eaws: "SK-01" },
  ],
  mountains: "Mountains",
};

// 2959, 2953: Add layer's Riki packages, as `PeerWebPackages` lists them, on one level: two parts,
// contours not on the phone, a package that draws nothing, and Mountains.
const PACKAGES = [
  {
    overlay: "landscape",
    name: "Landscape",
    symbol: "leaf",
    detail: "Land cover, parks and peaks",
    exclusive: ["cartography"],
  },
  {
    overlay: "roads",
    name: "Roads",
    symbol: "road.lanes",
    detail: "Roads and their names",
    exclusive: ["cartography"],
  },
  {
    overlay: "contours",
    name: "Contours",
    symbol: "point.topleft.down.curvedto.point.bottomright.up",
    detail: "Contour lines",
    note: "Not downloaded yet — download it from Edit map",
    exclusive: [],
  },
  {
    overlay: null,
    name: "Navigation",
    symbol: "arrow.triangle.turn.up.right.diamond",
    detail: "The routing network — costed on this device",
  },
  { overlay: "mountains", name: "Mountains", symbol: "mountain.2", detail: "Every range", exclusive: [] },
];

function packages(each) {
  const drawn = new Set(each.layers.map((layer) => layer.overlay).filter(Boolean));
  return {
    rows: PACKAGES.map((row) => ({
      isSubPackage: false,
      note: null,
      exclusive: [],
      ...row,
      isDrawn: drawn.has(row.overlay),
      ...(drawn.has(row.overlay) ? { note: "Already in this map" } : {}),
    })),
    ticked: drawn.size ? [] : ["landscape", "roads"],
  };
}

// 2960: Edit layer's panels, as `PeerWebLayerOptions` lists them, read off every style.
const SKI_KINDS = [
  ["downhill", "Downhill pistes"],
  ["lift", "Lifts"],
];
const RAIL_VARIANTS = [
  ["standard", "Every railway", "Every line"],
  ["maxSpeed", "Maximum speed", "By speed"],
];

// 2962: Edit layer's look, as `PeerWebLayerOptions+Look` lists it.
const LAYER_LOOKS = [
  "appearance",
  "tint",
  "routeIcons",
  "labelLanguage",
  "zooms",
  "countries",
  "symbol",
  "iconTint",
  "iconInk",
];

// 301: as `PeerWebLayerOptions.generalSections` lists a layer's icon, its ground and its colour.
const LAYER_SYMBOLS = ["map", "globe.americas.fill", "mountain.2", "figure.hiking", "flame", "tree"];
const LAYER_SYMBOL_GROUPS = { Transport: ["bus.fill", "tram.fill", "bicycle"], Places: ["mappin", "house.fill"] };
const ICON_TINTS = ["#FF3B30", "#34C759", "#0A84FF"];
const offersSymbol = (layer, name) =>
  name === layer.symbol || LAYER_SYMBOLS.includes(name) || Object.values(LAYER_SYMBOL_GROUPS).flat().includes(name);

function generalSections(layer) {
  const options = Object.entries(LAYER_SYMBOL_GROUPS).flatMap(([detail, names]) =>
    names.map((id) => ({ id, title: id, detail })),
  );
  return [
    {
      kind: "symbols",
      title: "Icon",
      footnote: "",
      key: "symbol",
      layerScoped: true,
      value: layer.symbol || null,
      options,
      palette: LAYER_SYMBOLS,
      part: "general",
    },
    {
      kind: "colour",
      title: "Icon background",
      footnote: "",
      key: "iconTint",
      layerScoped: true,
      value: layer.iconTintHex || null,
      automatic: "#5B8DEF",
      palette: ICON_TINTS,
      part: "general",
    },
    {
      kind: "colour",
      title: "Icon colour",
      footnote: "",
      key: "iconInk",
      layerScoped: true,
      value: layer.iconInkHex || null,
      automatic: "#000000",
      palette: ["#FFFFFF", "#FFCC00"],
      part: "general",
    },
  ];
}

// 273: Shown at zooms, as `PeerWebLayerOptions.shownZooms` lists it for a tile layer.
// 280 LMK-004C: Shown in, as `PeerWebLayerOptions.shownIn` lists it, a few countries of its list.
const SHOWN_IN_COUNTRIES = [
  { id: "AT", title: "Austria", detail: "🇦🇹" },
  { id: "DE", title: "Germany", detail: "🇩🇪" },
  { id: "CH", title: "Switzerland", detail: "🇨🇭" },
];

function shownInSection(layer) {
  return {
    kind: "countries",
    title: "Shown in",
    footnote: "Drawn only inside these countries; empty draws it everywhere",
    key: "countries",
    options: SHOWN_IN_COUNTRIES,
    layerScoped: true,
    value: (layer.shownIn || []).join(","),
  };
}

// 280 LMK-004C: as `PeerWebEdit.shownIn` reads it: codes it knows, sorted, empty for everywhere.
function shownInOf(value) {
  const codes = [
    ...new Set(
      value
        .split(",")
        .map((code) => code.trim().toUpperCase())
        .filter(Boolean),
    ),
  ];
  if (codes.some((code) => !SHOWN_IN_COUNTRIES.some((each) => each.id === code))) return null;
  return codes.length ? codes.sort() : undefined;
}

function zoomsSection(layer) {
  return {
    kind: "zooms",
    title: "Shown at zooms",
    footnote: "Outside this range the layer is not drawn",
    key: "zooms",
    layerScoped: true,
    value: layer.shownZooms || "0-22",
    range: [0, 22, 1],
    ends: ["Smallest zoom", "Biggest zoom"],
  };
}

function lookSections(layer) {
  return [
    {
      kind: "choice",
      title: "Appearance",
      footnote: "Follows the map: light or dark as it is.",
      key: "appearance",
      layerScoped: true,
      value: layer.appearance || "automatic",
      options: [
        ["automatic", "Like the map"],
        ["light", "Light"],
        ["dark", "Dark"],
      ].map(([id, title]) => ({ id, title, detail: "" })),
    },
    {
      kind: "colour",
      title: "Colour",
      footnote: "",
      key: "tint",
      layerScoped: true,
      value: layer.tintHex || null,
      automatic: "#5B8DEF",
      palette: ["#E5533D", "#2E9E5B"],
    },
    {
      kind: "switch",
      title: "",
      footnote: "Waymarks, one-way arrows and road shields",
      key: "routeIcons",
      label: "Icons along its roads and paths",
      isOn: layer.hidesRouteIcons !== true,
      layerScoped: true,
    },
    {
      kind: "choice",
      title: "Labels",
      footnote: "A place with no name in the chosen language shows its local name.",
      key: "labelLanguage",
      layerScoped: true,
      value: layer.labelLanguage || "",
      options: [
        ["", "The app's language"],
        ["local", "Local names"],
        ["sk", "Slovak"],
      ].map(([id, title]) => ({ id, title, detail: "" })),
    },
  ];
}

// 2998: Edit layer's feature styling, as `PeerWebLayerOptions+Features` lists it for a drawn file.
const FEATURE_SWITCHES = ["distinctColours", "grouping"];
// 391: Map content's marker question, what to draw, and an area's fill and border.
const CONTENT_KEYS = ["hidesMarks", "mapContent", "fillOpacity", "borderColour", "borderNone", "borderDash"];
const FEATURE_KEYS = [
  ...FEATURE_SWITCHES,
  "lineWidth",
  "valueShown",
  "allValuesShown",
  "valueTint",
  "pointLabel",
  "pointInnerText",
  "colourMode",
  "colourKey",
  "stacking",
  ...CONTENT_KEYS,
];
const API_KEYS = ["line", "status", "colour"];
// 293: what the Buses answer carried for each key, commonest first, as the phone reads its kept answer.
const API_VALUES = { line: ["12", "7"], status: ["late", "on time", "early"], colour: ["red"] };

// 293: a colour per value the answer carried, then those coloured though not answered, then (empty).
function answeredValues(layer) {
  const tints = layer.valueTints || {};
  const answered = API_VALUES[layer.tintKey] || [];
  const extra = Object.keys(tints)
    .filter((one) => one && tints[one] && !answered.includes(one))
    .sort();
  return {
    kind: "valueColours",
    title: "Colours by value",
    footnote: "(empty) colours a feature without the value.",
    label: "Add a value",
    layerScoped: true,
    palette: ["#E5533D", "#2E9E5B"],
    items: [...answered, ...extra, ""].map((value) => ({
      id: value,
      title: value || "(empty)",
      light: tints[value] || "",
      dark: tints[value] || "",
      isOn: Boolean(tints[value]),
    })),
  };
}

// 295: an API layer's Asks again, Where it asks and Last answer, as `PeerWebLayerOptions+APIAnswer` lists them.
const API_ANSWER_KEYS = ["refresh", "layerCoverage", "keepsAnswer"];
const API_RATES = [
  ["0", "On the move"],
  ["10", "10 sec"],
  ["60", "1 min"],
  ["86400", "1 day"],
];

// 343: the built-in avalanche layer's continents, as `PeerWebLayerOptions+Avalanche` lists them and
// `AvalancheIndex.toggled` ticks them: none chosen is every one, and the last one stays.
const CONTINENTS = [
  ["europe", "Europe", 4],
  ["asia", "Asia", 1],
  ["north-america", "North America", 2],
];
const CONTINENTS_OFFLINE = "The continents could not be read. Try again when online.";
const readsContinent = (layer, id) => !layer.continents?.length || layer.continents.includes(id);

function continentSections(layer) {
  if (!layer.avalanche) return [];
  const offered = phone.continentsUnread ? [] : CONTINENTS;
  const read = offered.filter(([id]) => readsContinent(layer, id));
  const size = read.reduce((sum, [, , megabytes]) => sum + megabytes, 0);
  return [
    {
      kind: "ticks",
      title: "Continents",
      footnote: offered.length ? `${read.map(([, name]) => name).join(", ")} · ${size} MB` : CONTINENTS_OFFLINE,
      key: "avalancheContinent",
      layerScoped: true,
      items: offered.map(([id, title]) => ({ id, title, light: "", dark: "", isOn: readsContinent(layer, id) })),
    },
  ];
}

function tickContinent(layer, query) {
  const id = query.get("avalancheContinent");
  const ticked = query.get("ticked");
  if (ticked !== "1" && ticked !== "0") return [400, ""];
  if (!layer?.avalanche) return [409, "This map cannot draw that layer beside what it draws"];
  if (phone.continentsUnread) return [409, CONTINENTS_OFFLINE];
  if (!CONTINENTS.some(([each]) => each === id)) return [409, "Edit layer offers no such setting for this layer"];
  phone.continentEdits.push(Object.fromEntries(query));
  if (readsContinent(layer, id) === (ticked === "1")) return null;
  const next = CONTINENTS.map(([each]) => each).filter((each) =>
    each === id ? ticked === "1" : readsContinent(layer, each),
  );
  if (next.length) layer.continents = next;
  return null;
}

// 387: the folders a Saved layer draws, as `PeerWebLayerOptions+Saved` lists and `SavedLayerChoice` ticks
// them: `savedIDs` null is Everything, those made later too.
const UNFILED = "00000000-0000-0000-0000-000000000000";
const SAVED_CHOICES = [
  ["F0000000-0000-4000-8000-000000000001", "Huts"],
  ["F0000000-0000-4000-8000-000000000002", "Lakes"],
  [UNFILED, "Unfiled"],
];
// `savedFoldersGone` is a phone where Huts was deleted since the page listed it.
const keptFolders = () => SAVED_CHOICES.slice(phone.savedFoldersGone ? 1 : 0);
const drawsFolder = (layer, id) => layer.savedIDs === null || layer.savedIDs.includes(id);

function savedFolderSections(layer) {
  const row = (id, title, isOn) => ({ id, title, light: "", dark: "", isOn });
  return [
    {
      kind: "ticks",
      title: "Folders",
      footnote: "Each place, line and area keeps the look it was saved with.",
      key: "savedFolder",
      layerScoped: true,
      items: [
        row("everything", "Everything", layer.savedIDs === null),
        ...keptFolders().map(([id, title]) => row(id, title, drawsFolder(layer, id))),
      ],
    },
  ];
}

function tickSavedFolder(layer, query) {
  const id = query.get("savedFolder");
  const isOn = query.get("ticked") === "1";
  if (layer?.savedIDs === undefined) return [409, "This map cannot draw that layer beside what it draws"];
  const every = keptFolders().map(([each]) => each);
  if (id !== "everything" && !every.includes(id)) {
    return [409, "Edit layer offers no such setting for this layer"];
  }
  phone.savedFolderEdits.push(Object.fromEntries(query));
  if (id === "everything") {
    if (isOn) layer.savedIDs = null;
    else if (layer.savedIDs === null) layer.savedIDs = [];
  } else if (drawsFolder(layer, id) !== isOn) {
    layer.savedIDs = every.filter((each) => (each === id ? isOn : drawsFolder(layer, each)));
  }
  return null;
}

// 368: Add layer's built-in avalanche layer, as `PeerPackages+Avalanche` gives it on a phone in Slovakia:
// `avalanche` asks for the continents, `avalancheContinent` ticks one, and the last one stays.
const isContinent = (key) => CONTINENTS.some(([id]) => id === key);
const drawsAvalanche = (each) => each.layers.some((layer) => layer.avalanche);

function offeredContinents(query, unread) {
  const chosen = query.get("avalanche")?.split(",").filter(Boolean) ?? [];
  const toggled = query.get("avalancheContinent");
  if (unread)
    return { kind: "ticks", title: "Continents", key: "avalancheContinent", items: [], footnote: CONTINENTS_OFFLINE };
  if (![...chosen, ...(toggled ? [toggled] : [])].every(isContinent)) return null;
  const before = chosen.length ? chosen : ["europe"];
  const after = CONTINENTS.map(([id]) => id).filter((id) => before.includes(id) !== (id === toggled));
  const left = CONTINENTS.filter(([id]) => (after.length ? after : before).includes(id));
  const megabytes = left.reduce((sum, [, , size]) => sum + size, 0);
  return {
    kind: "ticks",
    title: "Continents",
    key: "avalancheContinent",
    items: CONTINENTS.map(([id, title]) => ({
      id,
      title,
      light: "",
      dark: "",
      isOn: left.some(([one]) => one === id),
    })),
    footnote: `${left.map(([, name]) => name).join(", ")} · ${megabytes} MB`,
  };
}

const drawsSaved = (each) => each.layers.some((layer) => layer.savedIDs !== undefined);

// WED-004C: as `PeerWebSavedLayer.offer`, only once a test switches it on.
function withSaved(each, listing) {
  if (!phone.offersSavedLayer || drawsSaved(each)) return listing;
  const folders = [
    ["everything", "Everything", "star"],
    ...keptFolders().map(([id, title]) => [id, title, id === UNFILED ? "tray" : "folder"]),
  ].map(([id, title, symbol]) => ({ id, title, symbol }));
  const savedLayer = {
    name: "Saved",
    detail: "Everything you saved with ☆, in its own look",
    symbol: "star",
    foldersTitle: "Folders",
    footnote: "Each place, line and area keeps the look it was saved with.",
    folders,
  };
  return { ...listing, savedLayer };
}

// WED-005C: as `PeerWebSharedPlaces.offer`, only once a test switches it on.
function withShared(listing) {
  if (!phone.offersSharedPlaces) return listing;
  const kinds = [
    ["point", "Points", "mappin"],
    ["line", "Lines", "point.topleft.down.to.point.bottomright.curvepath"],
    ["area", "Areas", "square.dashed"],
  ].map(([id, title, symbol]) => ({ id, title, symbol }));
  return { ...listing, sharedPlaces: { symbol: "map", kinds } };
}

/** The packages with the layer beside them; null for a continent the index lacks. */
function packagesAnswer(each, query) {
  const { older, unread, held } = phone.avalancheOffer;
  if (older || drawsAvalanche(each)) return withShared(withSaved(each, packages(each)));
  const asks = query.has("avalanche");
  const continents = asks || (held && !unread) ? offeredContinents(query, unread) : undefined;
  if (continents === null) return null;
  if (asks) phone.avalancheAsks.push(Object.fromEntries(query));
  return {
    ...withShared(withSaved(each, packages(each))),
    avalanche: {
      name: "Avalanche bulletin",
      symbol: "snowflake",
      detail: "The day's avalanche danger by region, its bulletin in each language it is written in",
      footnote:
        "Every service of the ticked continents, gathered every evening. " +
        "A region's card shows its bulletin in each language it is written in.",
      continents,
    },
  };
}

function addAvalanche(each, written) {
  const keys = written.split(",").filter(Boolean);
  if (drawsAvalanche(each)) return "This map draws the avalanche bulletin already";
  if (keys.length && phone.avalancheOffer.unread) return CONTINENTS_OFFLINE;
  if (!keys.every(isContinent)) return "No avalanche bulletins are gathered for that continent";
  each.layers.push({
    id: randomUUID().toUpperCase(),
    name: "Avalanche bulletin",
    kind: "API",
    symbol: "snowflake",
    isEnabled: true,
    drawn: true,
    apiPoints: true,
    avalanche: true,
    keepsAnswer: true,
    continents: keys,
  });
  return null;
}

function coverageWords(coverage) {
  const named = [
    coverage?.world ? "Whole world" : null,
    coverage?.mountains ? "Every mountain range" : null,
    ...(coverage?.countries || []),
    ...(coverage?.regions || []),
  ];
  const taken = named.filter(Boolean).join(", ");
  const left = [...(coverage?.exclude?.countries || []), ...(coverage?.exclude?.regions || [])].join(", ");
  return (taken || (coverage ? "Whole world" : "Not limited")) + (left ? " · except " + left : "");
}

function apiAnswerSections(layer) {
  return [
    ...continentSections(layer),
    ...avalancheAddressSections(layer),
    {
      kind: "choice",
      title: "Asks again",
      footnote: "",
      key: "refresh",
      layerScoped: true,
      value: String(layer.refreshSeconds || 0),
      options: API_RATES.map(([id, title]) => ({ id, title, detail: "" })),
    },
    {
      kind: "coverage",
      title: "Where it asks",
      footnote: "The map asks this API only where its coverage lies.",
      key: "layerCoverage",
      label: coverageWords(layer.coverage),
      layerScoped: true,
      value: layer.coverage ? JSON.stringify(layer.coverage) : "",
    },
    {
      kind: "switch",
      title: "Last answer",
      footnote: "Drawn at once and offline; asked again as Refresh says",
      key: "keepsAnswer",
      label: "Keep its last answer",
      isOn: layer.keepsAnswer === true,
      layerScoped: true,
    },
  ];
}

function editApiAnswer(layer, query, key) {
  const value = query.get(key);
  if (key === "keepsAnswer") layer.keepsAnswer = value === "1";
  else if (key === "refresh") {
    if (!API_RATES.some(([id]) => id === value)) return false;
    layer.refreshSeconds = Number(value) || undefined;
  } else {
    const made = value && value !== "null" ? JSON.parse(value) : null;
    layer.coverage = made && Object.keys(made).length ? made : undefined;
  }
  return true;
}

// 70: an API layer's Colour and Text rows, as `PeerWebLayerOptions+Features` lists them.
function apiPointSections(layer) {
  const mode = layer.colourKey ? "fromKey" : layer.tintKey ? "byValue" : "fixed";
  const colour = {
    kind: "colour",
    title: mode === "byValue" ? "Otherwise" : "",
    footnote: "",
    key: "tint",
    layerScoped: true,
    value: layer.tintHex || layer.tint || null,
    automatic: "#0A84FF",
    palette: ["#E5533D", "#2E9E5B"],
  };
  const keyed = (title, held) => ({
    kind: "text",
    title,
    footnote: "",
    key: "colourKey",
    layerScoped: true,
    value: `{${held}}`,
    keys: API_KEYS,
  });
  const found = [
    {
      kind: "choice",
      title: "Colour",
      footnote: "",
      key: "colourMode",
      layerScoped: true,
      value: mode,
      options: [
        ["fixed", "Static"],
        ["fromKey", "From key"],
        ["byValue", "By value"],
      ].map(([id, title]) => ({ id, title, detail: "" })),
    },
    ...(mode === "fixed"
      ? [colour]
      : mode === "fromKey"
        ? [keyed("Colour key", layer.colourKey)]
        : [keyed("Value key", layer.tintKey), colour, answeredValues(layer)]),
  ].map((one) => ({ ...one, aspect: "colour" }));
  return [
    ...found,
    ...markSections(layer),
    crowdingSection(layer),
    {
      kind: "text",
      title: "Text above points",
      footnote: "A {key} becomes that feature's value.",
      key: "pointLabel",
      aspect: "text",
      layerScoped: true,
      value: layer.pointLabel || "",
      keys: API_KEYS,
    },
    {
      kind: "text",
      title: "Text inside points",
      footnote: "Written in white on the dot.",
      key: "pointInnerText",
      aspect: "text",
      layerScoped: true,
      value: layer.pointInnerText || "",
      keys: API_KEYS,
    },
    // 168: only an API layer stacks points that fall together.
    {
      kind: "switch",
      title: "",
      footnote: "Points that fall together become one",
      key: "stacking",
      aspect: "stacking",
      label: "Stack close points",
      isOn: layer.stacking === true,
      layerScoped: true,
    },
    ...apiAnswerSections(layer),
  ];
}

// 347: an API layer's place and what it leaves out until then, as `PeerWebLayerOptions.placeSections`.
const PLACE_KEYS = ["coordinates", "latitudeKey", "longitudeKey", "positionKey", "positionOrder"];
const isPlaced = ({ coordinates, latitudeKey, longitudeKey, positionKey }) =>
  Boolean(coordinates === "position" ? positionKey : latitudeKey && longitudeKey);

function placeSections(layer) {
  const { place } = layer;
  const placed = isPlaced(place);
  const choice = (key, title, options, footnote = "") => ({
    kind: "choice",
    title,
    footnote,
    key,
    layerScoped: true,
    value: place[key],
    options: options.map(([id, named]) => ({ id, title: named, detail: "" })),
  });
  const field = (key, title) => ({
    kind: "text",
    title,
    footnote: "",
    key,
    layerScoped: true,
    value: place[key],
    keys: ["lat", "lon", "latLng", "name"],
  });
  const spellings = [
    ["decimal", "Decimal degrees"],
    ["degreesMinutesSeconds", "Degrees, minutes, seconds"],
    ["position", "One key, both numbers"],
  ];
  const orders = [
    ["", "Automatic"],
    ["latitudeFirst", "Latitude first"],
    ["longitudeFirst", "Longitude first"],
  ];
  const note = "Pick the keys a point's latitude and longitude come from. Its look follows.";
  return [
    choice("coordinates", "Coordinates", spellings, placed ? "" : note),
    ...(place.coordinates === "position"
      ? [field("positionKey", "One key, both numbers"), ...(placed ? [choice("positionOrder", "Order", orders)] : [])]
      : [field("latitudeKey", "Latitude"), field("longitudeKey", "Longitude")]),
  ].map((one) => ({ ...one, part: placed ? "data" : "styling" }));
}

function editPlace(layer, query, key) {
  if (!layer?.place || !placeSections(layer).some((one) => one.key === key)) return false;
  const value = query.get(key);
  layer.place[key] = key.endsWith("Key") ? (bare(value) ?? "") : value;
  if (key === "positionKey") {
    const name = layer.place.positionKey.split(".").at(-1).toLowerCase();
    layer.place.positionOrder = /^lat/.test(name) ? "latitudeFirst" : /^(lng|lon)/.test(name) ? "longitudeFirst" : "";
  }
  return true;
}

const bare = (written) => (written || "").trim().replace(/^\{/, "").replace(/\}$/, "").trim() || undefined;
const DRAWN_VALUES = ["Hiking", "Skiing"];

// 391: as `PeerWebLayerOptions.shapeBorder`: the fill, then the border unless there is none.
function borderSections(layer) {
  const none = layer.borderHex === "";
  const found = [
    {
      kind: "slider",
      title: "Fill",
      footnote: "",
      key: "fillOpacity",
      layerScoped: true,
      value: String(layer.fillOpacity ?? 0.18),
      range: [0, 1, 0.05],
      ends: ["Clear", "Solid"],
    },
    {
      kind: "switch",
      title: "Border",
      footnote: "Automatic borders in the fill's colour; None leaves the areas unbordered.",
      key: "borderNone",
      label: "None",
      isOn: none,
      layerScoped: true,
    },
  ];
  if (!none) {
    found.push(
      {
        kind: "colour",
        title: "",
        footnote: "",
        key: "borderColour",
        layerScoped: true,
        value: layer.borderHex || null,
        automatic: "#0A84FF",
        palette: ["#E5533D", "#2E9E5B"],
      },
      {
        kind: "choice",
        title: "Border line",
        footnote: "",
        key: "borderDash",
        layerScoped: true,
        value: layer.borderDash || "solid",
        options: ["solid", "dashed", "dotted"].map((id) => ({
          id,
          title: id[0].toUpperCase() + id.slice(1),
          detail: "",
        })),
      },
    );
  }
  return found.map((one) => ({ ...one, aspect: "linesAndAreas" }));
}

// 391: the app's Map content questions, on no tab, and the tabs a choice leaves (`FeatureStyleAspect.offered`).
function withContent(layer, base) {
  if (!layer.drawn || layer.layout || (layer.place && !isPlaced(layer.place))) return base;
  const hidden = layer.hidesMarks === true;
  const choices = layer.apiPoints ? ["designed", "layersOwn"] : ["shape", "layersOwn"];
  const chosen = hidden ? "none" : layer.ownMarker ? "layersOwn" : choices[0];
  const asked = [
    {
      kind: "choice",
      title: "Show a marker on the map?",
      footnote: hidden ? "Nothing is drawn for the features; their text can still show." : "",
      key: "hidesMarks",
      layerScoped: true,
      value: hidden ? "1" : "0",
      options: [
        { id: "0", title: "Yes, show", detail: "" },
        { id: "1", title: "No marker", detail: "" },
      ],
    },
    ...(hidden
      ? []
      : [
          {
            kind: "choice",
            title: "What to draw",
            footnote: "",
            key: "mapContent",
            layerScoped: true,
            value: chosen,
            options: choices.map((id) => ({
              id,
              title: id === "layersOwn" ? "The layer’s own marker" : id,
              detail: "",
            })),
          },
        ]),
  ];
  const kept =
    chosen === "none"
      ? ["text", "shown"]
      : chosen === "layersOwn"
        ? ["mark", "text", "shown", "stacking"]
        : ["colour", "mark", "text", "shown", "stacking", "linesAndAreas"];
  return [...asked, ...base.filter((one) => !one.aspect || kept.includes(one.aspect))];
}

function featureSections(layer) {
  const shown = layer.shownValues || DRAWN_VALUES;
  const every = shown.length === DRAWN_VALUES.length;
  return [
    {
      kind: "slider",
      title: "Line width",
      footnote: "",
      key: "lineWidth",
      layerScoped: true,
      aspect: "linesAndAreas",
      value: String(layer.lineWidthScale || 1),
      range: [0.5, 5, 0.25],
      ends: ["Hairline", "Bold"],
    },
    ...borderSections(layer),
    {
      kind: "colour",
      title: "",
      footnote: "",
      key: "tint",
      layerScoped: true,
      aspect: "colour",
      value: layer.tintHex || null,
      automatic: "#0A84FF",
      palette: ["#E5533D", "#2E9E5B"],
    },
    {
      kind: "switch",
      title: "",
      footnote: "Tell overlapping features apart",
      key: "distinctColours",
      aspect: "colour",
      label: "Distinct colours per feature",
      isOn: layer.distinctColours === true,
      layerScoped: true,
    },
    {
      kind: "values",
      title: "Colour by Kind",
      footnote: "",
      key: "valueShown",
      layerScoped: true,
      aspect: "colour",
      label: every ? "None" : "All",
      value: every ? "0" : "1",
      palette: ["#E5533D", "#2E9E5B"],
      items: DRAWN_VALUES.map((value) => ({
        id: value,
        title: value,
        light: layer.valueTints?.[value] || "",
        dark: layer.valueTints?.[value] || "",
        isOn: shown.includes(value),
      })),
    },
    {
      kind: "switch",
      title: "Grouping",
      footnote: "A tap gathers every part sharing that name.",
      key: "grouping",
      aspect: "colour",
      label: "Group features by name",
      isOn: layer.grouping === true,
      layerScoped: true,
    },
  ];
}

// 283 LNK-009C: Linked layers and a value key, as `PeerWebLayerOptions+Links` lists them.
const LINK_FIELDS = ["layer", "name", "key", "otherKey", "match", "several", "sortKey", "sortOrder"];
const LINKED_KEYS = { Districts: ["code", "name"], Results: ["district_code", "winner", "turnout"] };

function linkSections(layer, each) {
  const others = each.layers.filter((one) => one.id !== layer.id && one.linkable);
  const links = layer.links || [];
  const keys = [...LINKED_KEYS[layer.name]];
  for (const link of links) {
    const other = others.find((one) => one.id === link.layerID);
    for (const key of LINKED_KEYS[other?.name] || []) keys.push(`@${link.name}.${key}`);
  }
  const fieldSections = links.flatMap((link) =>
    LINK_FIELDS.map((field) => ({
      kind: ["layer", "match", "several", "sortOrder"].includes(field) ? "choice" : "text",
      title: field === "layer" ? link.title || "Results" : field,
      footnote: "",
      key: `link:${link.id}:${field}`,
      layerScoped: true,
      value: field === "layer" ? link.layerID : link[field] || "",
      ...(field === "layer" ? { options: others.map((one) => ({ id: one.id, title: one.name })) } : {}),
      ...(field === "match" ? { options: ["exact", "ignoringCase", "number"].map((id) => ({ id, title: id })) } : {}),
      ...(["key", "otherKey", "sortKey"].includes(field) ? { keys: [] } : {}),
    })),
  );
  const tints = layer.valueTints || {};
  return [
    {
      kind: "text",
      title: "Value key",
      footnote: "",
      key: "tintKey",
      layerScoped: true,
      aspect: "colour",
      value: layer.tintKey ? `{${layer.tintKey}}` : "",
      keys,
    },
    ...(layer.tintKey
      ? [
          {
            kind: "valueColours",
            title: "Colours by value",
            footnote: "(empty) colours a feature without the value.",
            label: "Add a value",
            layerScoped: true,
            aspect: "colour",
            palette: ["#2E8B47", "#2F6FE4"],
            items: [
              ...Object.keys(tints)
                .filter((one) => one && tints[one])
                .sort(),
              "",
            ].map((value) => ({
              id: value,
              title: value || "(empty)",
              light: tints[value] || "",
              dark: tints[value] || "",
              isOn: Boolean(tints[value]),
            })),
          },
        ]
      : []),
    ...(others.length || links.length
      ? [
          {
            kind: "links",
            title: "Linked layers",
            footnote: "Its keys read as @name.key.",
            label: "Add a linked layer",
            layerScoped: true,
            options: others.map((one) => ({ id: one.id, title: one.name })),
            items: links.map((link) => ({
              id: link.id,
              title: link.title || others.find((one) => one.id === link.layerID)?.name || "Missing layer",
              light: "",
              dark: "",
              isOn: others.some((one) => one.id === link.layerID),
              detail: `@${link.name} · ${link.key} = ${link.otherKey}`,
            })),
          },
        ]
      : []),
    ...fieldSections,
  ];
}

const isLinkEdit = (query) =>
  query.has("layer") &&
  (query.has("addLink") ||
    query.has("removeLink") ||
    query.has("tintKey") ||
    [...query.keys()].some((key) => key.startsWith("link:")));

// The link edits `PeerWebEdit.LayerLinks` makes; false for one it refuses.
function editLinks(layer, each, query) {
  const links = [...(layer.links || [])];
  if (query.has("tintKey")) {
    layer.tintKey = bare(query.get("tintKey")) || undefined;
    return true;
  }
  if (query.has("addLink")) {
    const other = each.layers.find((one) => one.id === query.get("addLink") && one.id !== layer.id);
    if (!other) return false;
    const name = other.name.toLowerCase();
    links.push({
      id: `L${links.length + 1}-0000-4000-8000-000000000000`,
      name,
      layerID: other.id,
      key: LINKED_KEYS[layer.name][0],
      otherKey: LINKED_KEYS[other.name][0],
    });
  } else if (query.has("removeLink")) {
    const at = links.findIndex((one) => one.id === query.get("removeLink"));
    if (at < 0) return false;
    links.splice(at, 1);
  } else {
    const [key, value] = [...query.entries()].find(([one]) => one.startsWith("link:"));
    const [, id, field] = key.split(":");
    const link = links.find((one) => one.id === id);
    if (!link || !LINK_FIELDS.includes(field)) return false;
    if (field === "name" && !/^[a-z][a-z0-9_]{0,31}$/.test(value.trim())) return false;
    link[field === "layer" ? "layerID" : field] = ["key", "otherKey", "sortKey"].includes(field)
      ? bare(value)
      : value.trim();
  }
  layer.links = links.length ? links : undefined;
  return true;
}

function editFeatures(layer, query, key) {
  const value = query.get(key);
  if (key === "pointLabel" || key === "pointInnerText") layer[key] = value.trim() || undefined;
  if (key === "colourMode") {
    const held = layer.colourKey || layer.tintKey || (value === "fromKey" ? "colour" : "line");
    layer.colourKey = value === "fromKey" ? held : undefined;
    layer.tintKey = value === "byValue" ? held : undefined;
  }
  if (key === "colourKey") {
    if (layer.tintKey) layer.tintKey = bare(value);
    else layer.colourKey = bare(value);
  }
  if (FEATURE_SWITCHES.includes(key)) layer[key] = value === "1";
  if (key === "stacking") layer.stacking = layer.picksStacking ? value : value === "1";
  if (key === "crowding") layer.crowding = value;
  if (key === "hidesMarks") layer.hidesMarks = value === "1";
  if (key === "mapContent") {
    layer.hidesMarks = value === "none";
    layer.ownMarker = value === "layersOwn";
  }
  if (key === "fillOpacity") layer.fillOpacity = value.trim() ? Math.min(1, Math.max(0, Number(value))) : undefined;
  if (key === "borderColour") layer.borderHex = value.trim().toUpperCase() || undefined;
  if (key === "borderNone") layer.borderHex = value === "1" ? "" : undefined;
  if (key === "borderDash") layer.borderDash = value === "solid" ? undefined : value;
  if (key === "lineWidth") layer.lineWidthScale = Number(value);
  if (key === "valueTint") layer.valueTints = { ...layer.valueTints, [value]: query.get("ink") || undefined };
  const shown = new Set(layer.shownValues || DRAWN_VALUES);
  if (key === "valueShown") {
    if (query.get("valueOn") === "1") shown.add(value);
    else shown.delete(value);
  }
  if (key === "allValuesShown") {
    shown.clear();
    if (value === "1") DRAWN_VALUES.forEach((one) => shown.add(one));
  }
  const kept = DRAWN_VALUES.filter((one) => shown.has(one));
  layer.shownValues = kept.length === DRAWN_VALUES.length ? undefined : kept;
}

// 64: Edit layer's Mark rows, as `PeerWebLayerMarks` lists them for a layer whose points the app draws.
const MARK_KEYS = [
  "pointMark",
  "pointIcon",
  "pointSize",
  "circlePadding",
  "pointIconColour",
  "pointHeading",
  "pointAsset",
];
const MARK_ICONS = [
  ["mappin", "Places"],
  ["house.fill", "Places"],
  ["tent", "Outdoors"],
  ["tree", "Outdoors"],
];

const markOf = (layer) => (!layer.pointIcon ? "dot" : layer.pointIconAlone ? "alone" : "circled");

// 291: everything, a sample or groups where features crowd, as the phone's core offers.
function crowdingSection(layer) {
  return {
    kind: "choice",
    title: "Where features crowd",
    footnote: "",
    key: "crowding",
    aspect: "shown",
    layerScoped: true,
    value: layer.crowding || "grouped",
    options: [
      ["everything", "Everything"],
      ["sample", "A sample"],
      ["grouped", "Grouped"],
    ].map(([id, title]) => ({ id, title, detail: "" })),
  };
}

// 251 TestFlight AIKo, 291: a GeoJSON file groups its points on On the map.
function fileStacking(layer) {
  return [crowdingSection(layer)];
}

function markSections(layer) {
  if (layer.hidesMarks) return [];
  if (layer.ownMarker) {
    return [
      {
        kind: "text",
        title: "Asset name",
        footnote: "The layer's assets: ",
        key: "pointAsset",
        layerScoped: true,
        value: "{icon}",
        keys: ["icon"],
      },
      {
        kind: "slider",
        title: "Point size",
        footnote: "",
        key: "pointSize",
        layerScoped: true,
        value: String(layer.pointSizeScale || 1),
        range: [0.5, 4, 0.25],
        ends: ["Dot", "Large"],
      },
    ].map((one) => ({ ...one, aspect: "mark" }));
  }
  const kind = markOf(layer);
  const found = [
    {
      kind: "choice",
      title: "Mark",
      footnote: "",
      key: "pointMark",
      layerScoped: true,
      value: kind,
      options: [
        ["dot", "Dot"],
        ["circled", "Icon in circle"],
        ["alone", "Icon alone"],
      ].map(([id, title]) => ({ id, title, detail: "" })),
    },
  ];
  if (kind !== "dot") {
    found.push({
      kind: "symbols",
      title: "Icon",
      footnote: "",
      key: "pointIcon",
      layerScoped: true,
      value: layer.pointIcon,
      palette: ["mappin", "tent"],
      options: MARK_ICONS.map(([id, detail]) => ({ id, title: id, detail })),
    });
  }
  found.push({
    kind: "slider",
    title: "Point size",
    footnote: "",
    key: "pointSize",
    layerScoped: true,
    value: String(layer.pointSizeScale || 1),
    range: [0.5, 4, 0.25],
    ends: ["Dot", "Large"],
  });
  if (kind !== "alone") {
    found.push({
      kind: "slider",
      title: "Circle padding",
      footnote: "",
      key: "circlePadding",
      layerScoped: true,
      value: String(layer.pointCirclePadding || 0),
      range: [-4, 12, 1],
      ends: ["Tight", "Roomy"],
    });
  }
  if (kind === "circled") {
    found.push({
      kind: "colour",
      title: "Icon colour",
      footnote: "",
      key: "pointIconColour",
      layerScoped: true,
      value: layer.pointIconColourHex || null,
      automatic: "#FFFFFF",
      palette: ["#E5533D", "#2E9E5B"],
    });
  }
  // 293: the app's Direction arrow row, the key each point's arrow turns by.
  found.push({
    kind: "text",
    title: "Direction arrow",
    footnote: "An arrow on each point turns to the {key}'s angle — 0 north, 90 east.",
    key: "pointHeading",
    layerScoped: true,
    value: layer.pointHeadingKey ? `{${layer.pointHeadingKey}}` : "",
    keys: layer.apiPoints ? API_KEYS : ["bearing"],
  });
  return found.map((one) => ({ ...one, aspect: "mark" }));
}

/** As `PeerWebLayerMarks.Marking.make`: false where the mark has no such row. */
function editMarks(layer, query, key) {
  const value = query.get(key);
  const kind = markOf(layer);
  if (key === "pointMark") {
    if (!["dot", "circled", "alone"].includes(value)) return false;
    layer.pointIcon = value === "dot" ? undefined : layer.pointIcon || "mappin";
    layer.pointIconAlone = value === "alone";
  } else if (key === "pointIcon") {
    if (kind === "dot" || !MARK_ICONS.some(([id]) => id === value)) return false;
    layer.pointIcon = value;
  } else if (key === "pointHeading") {
    if (value.length > 512) return false;
    layer.pointHeadingKey = bare(value) || undefined;
  } else if (key === "pointAsset") {
    if (!layer.ownMarker || value.length > 512) return false;
    layer.pointAsset = value;
  } else if (key === "pointSize") {
    layer.pointSizeScale = Number(value);
  } else if (key === "circlePadding") {
    if (kind === "alone") return false;
    layer.pointCirclePadding = Math.round(Number(value));
  } else {
    if (kind !== "circled") return false;
    layer.pointIconColourHex = value.toUpperCase() || undefined;
  }
  if (layer.pointIconAlone) layer.pointCirclePadding = undefined;
  if (markOf(layer) !== "circled") layer.pointIconColourHex = undefined;
  return true;
}

// 2999: Edit layer's Connection, as `PeerWebLayerOptions+Network` lists it for a tile layer.
const NETWORK_KEYS = [
  "connectionOverride",
  "offlineDownload",
  "connection",
  "address",
  "header",
  "removeHeader",
  "proxy",
];
const GROUPS = [
  ["layerTiles", "Map tiles", "Tiles as you pan"],
  ["layerRefresh", "Refreshing", "Live answers"],
];

// 60: Network settings' address, Test, headers and proxy, as `PeerWebLayerKeys` lists them; values stay here.
function keySections(layer) {
  const keys = layer.keys || {};
  return [
    {
      kind: "text",
      title: "URL",
      footnote: "The URL needs {z}, {x} and {y}.",
      key: "address",
      layerScoped: true,
      value: layer.address || "https://tiles.example/{z}/{x}/{y}.png",
    },
    { kind: "probe", title: "", footnote: "", key: "test", label: "Test", layerScoped: true },
    {
      kind: "headers",
      title: "Headers",
      footnote: "Values stay on the phone's keychain.",
      key: "header",
      label: "Add header",
      layerScoped: true,
      options: [{ id: "X-API-Key", title: "X-API-Key", detail: "A key" }],
      items: Object.keys(keys).map((name) => ({
        id: name,
        title: name,
        light: "",
        dark: "",
        isOn: keys[name] !== "",
        detail: keys[name] !== "" ? "Saved on this device" : "Not set on this device",
      })),
    },
    {
      kind: "text",
      title: "Proxy",
      footnote: "Straight to the address",
      key: "proxy",
      layerScoped: true,
      value: layer.proxy || "",
    },
  ];
}

function editKeys(layer, query, key) {
  const value = query.get(key);
  if (key === "address") {
    if (!/\{z\}/.test(value) || !/\{x\}/.test(value) || !/\{y\}/.test(value)) return "Missing {x}, {y}";
    layer.address = value.trim();
  }
  if (key === "header") layer.keys = { ...layer.keys, [value]: query.get("headerValue") ?? layer.keys?.[value] ?? "" };
  if (key === "removeHeader") {
    layer.keys = { ...layer.keys };
    delete layer.keys[value];
  }
  if (key === "proxy") layer.proxy = value.trim();
  return null;
}

function networkSections(layer) {
  const blocked = layer.blocked || [];
  const over = layer.overrides === true;
  return [
    ...keySections(layer),
    {
      kind: "switch",
      title: "Connection",
      footnote: over
        ? "On this map, these switches override Settings."
        : "The switches apply to this layer on this map only.",
      key: "connectionOverride",
      label: "Override Settings",
      isOn: over,
      layerScoped: true,
    },
    ...[
      ["wifi", "Wi-Fi"],
      ["cellular", "Mobile data"],
    ].map(([family, title]) => ({
      kind: "connection",
      title,
      footnote: "",
      family,
      layerScoped: true,
      items: GROUPS.map(([id, name, detail]) => {
        const locked = family === "cellular" && id === "layerRefresh" && !over;
        return {
          id,
          title: name,
          light: "",
          dark: "",
          isOn: !locked && !blocked.includes(family + "." + id),
          detail: locked ? "Off in Settings for Mobile data" : detail,
          isLocked: locked,
        };
      }),
    })),
    {
      kind: "switch",
      title: "Offline",
      footnote: "Check the source's terms first",
      key: "offlineDownload",
      label: "Allow offline download",
      isOn: layer.allowsOffline !== false,
      layerScoped: true,
    },
  ];
}

function editNetwork(layer, query, key) {
  if (key === "connectionOverride") {
    layer.overrides = query.get(key) === "1";
    if (!layer.overrides) layer.blocked = [];
  }
  if (key === "offlineDownload") layer.allowsOffline = query.get(key) === "1";
  if (key === "connection") {
    const named = query.get("connection") + "." + query.get("group");
    const blocked = new Set(layer.blocked || []);
    if (query.get("allowed") === "1") blocked.delete(named);
    else blocked.add(named);
    layer.blocked = [...blocked];
  }
}

// 3000: Edit layer's Questions, as `PeerWebLayerOptions+Questions` lists them for an Esri layer.
const QUESTION_KEYS = ["answersFromServer", "identifyRequest"];

function questionSections(layer) {
  return [
    {
      kind: "switch",
      title: "Questions",
      footnote: "Ask the service what is there",
      key: "answersFromServer",
      label: "Answer taps from the server",
      isOn: layer.answersFromServer !== false,
      layerScoped: true,
    },
    {
      kind: "text",
      title: "Identify request",
      footnote: "Asked when the map is tapped.",
      key: "identifyRequest",
      layerScoped: true,
      value: layer.identifyRequest || "",
    },
  ];
}

// 3409: `CoordinateSystem.allCases`, titled as the phone titles them.
const DXF_SYSTEMS = [
  { value: "wgs84", title: "WGS 84" },
  { value: "sjtsk", title: "S-JTSK (Křovák)" },
  { value: "utm33", title: "UTM 33N" },
  { value: "utm34", title: "UTM 34N" },
  { value: "webMercator", title: "Web Mercator" },
];

// 3397: the form's choices, titled as `PeerWebAPI.Choices` titles them.
const API_CHOICES = {
  spellings: [
    { value: "decimal", title: "Decimal degrees" },
    { value: "degreesMinutesSeconds", title: "Degrees, minutes, seconds" },
    { value: "position", title: "One key, both numbers" },
  ],
  orders: [
    { value: "latitudeFirst", title: "Latitude first" },
    { value: "longitudeFirst", title: "Longitude first" },
  ],
  refresh: [
    { value: "0", title: "On the move" },
    { value: "10", title: "10 sec" },
    { value: "30", title: "30 sec" },
    { value: "60", title: "1 min" },
    { value: "300", title: "5 min" },
  ],
  cookieAges: [
    { value: "0", title: "As they say" },
    { value: "60", title: "1 min" },
    { value: "300", title: "5 min" },
  ],
};

// 3003: an API answering two vehicles, as `PeerWebAPI` reads one; 3397 a cookie is kept, never answered.
const BUS_ANSWER = {
  vehicles: [
    { lat: 48.15, lon: 17.11, line: "N33" },
    { lat: 48.16, lon: 17.12, line: "N34" },
  ],
  stops: [],
};

// 171: a trimmed coffee trip, whose answer nests its lists three ways; the phone sends the answer for the Points page.
const COFFEE_ANSWER = {
  cafes: [
    {
      id: 1,
      name: "Espresso Embassy",
      latLng: "47.49, 19.05",
      city: { id: 3, name: "Budapest" },
      tags: ["roaster", "wifi"],
      note: "",
    },
    {
      id: 2,
      name: "Café Nové",
      latLng: "48.14, 17.10",
      city: { id: 4, name: "Bratislava" },
      tags: ["wifi"],
      note: "closed on Sundays",
    },
    { id: 3, name: "Kávovar", latLng: "48.71, 21.26", city: { id: 5, name: "Košice" }, tags: [] },
  ],
  cities: [
    { id: 3, name: "Budapest", lat: 47.49, lon: 19.04 },
    { id: 4, name: "Bratislava", lat: 48.14, lon: 17.1 },
  ],
  giveaways: [],
};

function dotted(item, key) {
  let here = item;
  for (const step of key.split(".").filter(Boolean))
    here = here === null || typeof here !== "object" ? undefined : here[step];
  return here;
}

function asText(value) {
  if (Array.isArray(value)) return value.map(asText).join(", ");
  return value === undefined || value === null || typeof value === "object" ? "" : String(value);
}

const loosely = (text) => text.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// 171: as `APIPointRule.holds`: every rule must hold, a missing key reads as an empty one.
function passes(item, rules) {
  return (rules || []).every((rule) => {
    if (!rule.key?.trim()) return true;
    const found = dotted(item, rule.key.trim());
    if (rule.op === "notEmpty") {
      return Array.isArray(found)
        ? found.length > 0
        : found !== null && typeof found === "object"
          ? true
          : asText(found).trim() !== "";
    }
    const have = loosely(asText(found));
    const wanted = loosely(rule.value || "");
    if (rule.op === "is") return have === wanted;
    if (rule.op === "isNot") return have !== wanted;
    return wanted === "" || have.includes(wanted);
  });
}

function scalarKeys(item, depth = 3, prefix = "") {
  if (depth <= 0 || item === null || typeof item !== "object" || Array.isArray(item)) return [];
  return Object.keys(item)
    .sort()
    .flatMap((key) => {
      const part = item[key];
      const path = prefix ? `${prefix}.${key}` : key;
      return part === null || typeof part !== "object" ? [path] : scalarKeys(part, depth - 1, path);
    });
}

function coffeeRead(query, cookie) {
  const reading = query.has("reading")
    ? JSON.parse(query.get("reading"))
    : {
        itemsPath: "cities",
        spelling: "decimal",
        latitudeKey: "lat",
        longitudeKey: "lon",
        positionKey: "",
        nameKey: "name",
        shownKeys: [],
      };
  reading.cookies = undefined;
  const items = COFFEE_ANSWER[reading.itemsPath] || [];
  const keys = [...new Set(items.flatMap((item) => scalarKeys(item)))].sort();
  const samples = Object.fromEntries(
    keys.map((key) => [
      key,
      asText(
        dotted(
          items.find((item) => asText(dotted(item, key))),
          key,
        ),
      ),
    ]),
  );
  const placed = (item) =>
    reading.spelling === "position"
      ? /^-?\d+(\.\d+)?, ?-?\d+(\.\d+)?$/.test(asText(dotted(item, reading.positionKey)))
      : typeof dotted(item, reading.latitudeKey) === "number" && typeof dotted(item, reading.longitudeKey) === "number";
  const points = items.filter((item) => placed(item) && passes(item, reading.filter)).length;
  return {
    reading,
    paths: ["cafes", "cities"],
    keys,
    points,
    name: "coffee.example",
    said: `Answered · ${points} points`,
    samples,
    answer: COFFEE_ANSWER,
    keepsCookie: Boolean(cookie || phone.keptCookie),
    choices: API_CHOICES,
  };
}

// 407: CAAML bulletins as an address answers them, and `PeerWebAPI.OwnAvalanche`'s words.
const BULLETINS = {
  bulletins: [{ bulletinID: "b1", regions: [{ regionID: "AT-07-12" }], dangerRatings: [{ mainValue: "moderate" }] }],
};
const OWN_AVALANCHE = {
  areas: "Areas, GeoJSON",
  heights: "Split heights, GeoJSON",
  note:
    "A layer of your own reads this address and the areas its bulletins rate. " +
    "Split heights are optional: they show the lower and the upper warning.",
  add: "Add as its own layer",
};

function bulletinRead(host) {
  return {
    reading: { itemsPath: "bulletins", spelling: "decimal", latitudeKey: "", longitudeKey: "", positionKey: "" },
    paths: ["bulletins"],
    keys: ["bulletinID", "regions", "dangerRatings"],
    points: 0,
    name: host,
    said: "Answered · 0 points",
    answer: BULLETINS,
    choices: API_CHOICES,
    ...(phone.withoutOwnAvalanche ? {} : { ownAvalanche: OWN_AVALANCHE }),
  };
}

// As `AvalancheReading.ownLayer`: what keeps the three addresses from being a layer, or null.
function avalancheProblem(address, areas, heights) {
  if (!address) return "An avalanche layer needs at least one CAAML bulletin.";
  if (!areas) return "Each avalanche bulletin needs the areas it rates, as GeoJSON.";
  return [address, areas, heights].filter(Boolean).every(isWebLink)
    ? null
    : "Only web links starting with http or https can be read.";
}

function isWebLink(written) {
  const url = URL.parse(written.replaceAll("{file}", "file"));
  return Boolean(url && /^https?:$/.test(url.protocol) && url.host);
}

function addOwnAvalanche(each, query) {
  const [address, areas, heights, name] = ["address", "areas", "heights", "name"].map((key) =>
    (query.get(key) || "").trim(),
  );
  const problem = avalancheProblem(address, areas, heights);
  if (problem) return problem;
  phone.ownAvalancheAdds.push(Object.fromEntries(query));
  each.layers.push({
    id: randomUUID().toUpperCase(),
    name: name || URL.parse(address).host,
    kind: "API",
    symbol: "snowflake",
    isEnabled: true,
    drawn: true,
    apiPoints: true,
    avalancheSources: [{ caaml: address, areas, heights }],
  });
  each.revision += 1;
  return null;
}

// As `PeerWebLayerOptions.avalancheAddressSections`: a field an address, the first naming the bulletin.
function avalancheAddressSections(layer) {
  return (layer.avalancheSources || []).flatMap((source, index) =>
    [
      ["avalancheAreas", "Areas, GeoJSON", source.areas],
      ["avalancheHeights", "Split heights, GeoJSON", source.heights],
    ].map(([key, title, value], place) => ({
      kind: "text",
      title,
      footnote: place ? "" : source.caaml,
      key: key + index,
      layerScoped: true,
      value: value || "",
      part: "data",
    })),
  );
}

const AVALANCHE_ADDRESS = /^avalanche(Areas|Heights)(\d+)$/;

// As `PeerWebEdit.LayerNetwork.avalancheAddress`: one address written, blank heights taken away.
function editAvalancheAddress(layer, key, written) {
  const [, field, index] = AVALANCHE_ADDRESS.exec(key);
  if (written.length > 2048) return [400, ""];
  if (!layer) return [404, "This change does not fit the map"];
  if (!layer.avalancheSources) return [409, "This map cannot draw that layer beside what it draws"];
  const source = layer.avalancheSources[Number(index)];
  if (!source) return [409, "Edit layer offers no such setting for this layer"];
  const value = written.trim();
  if (!value && field === "Areas") return [409, "Each avalanche bulletin needs the areas it rates, as GeoJSON."];
  if (value && !isWebLink(value)) return [409, "Only web links starting with http or https can be read."];
  source[field.toLowerCase()] = value;
  phone.avalancheAddressEdits.push(
    Object.fromEntries([
      ["layer", layer.id],
      [key, written],
    ]),
  );
  return null;
}

function apiReadOnly(query, cookie) {
  if (!/^https:\/\//.test(query.get("address") || "")) return null;
  if (new URL(query.get("address")).host === "bulletins.example") return bulletinRead("bulletins.example");
  if (new URL(query.get("address")).host === "coffee.example") return coffeeRead(query, cookie);
  const reading = query.has("reading")
    ? JSON.parse(query.get("reading"))
    : {
        itemsPath: "vehicles",
        spelling: "decimal",
        latitudeKey: "lat",
        longitudeKey: "lon",
        positionKey: "",
        nameKey: "line",
        shownKeys: [],
      };
  const cookies = query.has("cookies") ? JSON.parse(query.get("cookies")) : null;
  reading.cookies = cookies?.isOn ? cookies : undefined;
  const keys = reading.itemsPath === "vehicles" ? ["lat", "lon", "line"] : [];
  const placed = keys.includes(reading.latitudeKey) && keys.includes(reading.longitudeKey);
  const points = placed ? (BUS_ANSWER.vehicles || []).filter((item) => passes(item, reading.filter)).length : 0;
  const samples = keys.length ? { lat: "48.15", lon: "17.11", line: "N33" } : {};
  return {
    reading,
    paths: ["vehicles", "stops"],
    keys,
    points,
    name: "buses.example",
    said: `Answered · ${points} points`,
    samples,
    answer: BUS_ANSWER,
    keepsCookie: Boolean(cookie || phone.keptCookie),
    choices: API_CHOICES,
  };
}

// 296: as `PeerWebAPIDraft` replays the page's steps over the layer's default layout.
const DRAFT_ROWS = {
  handle: "d1",
  kind: "rows",
  name: "Info rows",
  counts: true,
  settings: { look: "nameAboveValue", icons: true, hidesEmpty: true, rows: [] },
};

function draftedLayer(read, query) {
  const layer = { symbol: "bus", keys: read.keys, layout: [{ title: null, blocks: [structuredClone(DRAFT_ROWS)] }] };
  let ops;
  try {
    ops = JSON.parse(query.get("ops") || "[]");
  } catch {
    return null;
  }
  for (const op of ops) {
    const made = editLayout(layer, new URLSearchParams(op));
    if (made === false || Array.isArray(made)) return null;
  }
  return { layer, ops };
}

function apiRead(query, cookie) {
  const read = apiReadOnly(query, cookie);
  if (!read || query.get("layout") !== "1") return read;
  const drafted = draftedLayer(read, query);
  if (!drafted) return null;
  const [section] = detailsSections({ ...drafted.layer, samples: [{ caption: "Bus", properties: read.samples }] });
  return { ...read, layout: section };
}

// 260: what the core does with a layout when a layer's asset is renamed or deleted.
const assetNameIn = (value) => /^asset:([a-z0-9-]{1,40})$/.exec((value ?? "").trim())?.[1];

function rewriteAsset(layer, name, to) {
  for (const block of layer.layout?.flatMap((section) => section.blocks) ?? []) {
    if (block.kind !== "image") continue;
    const swap = (each) => (each !== name ? each : to);
    if (assetNameIn(block.value) === name) block.value = to ? `asset:${to}` : "";
    const picture = block.settings?.picture;
    if (!picture) continue;
    if (picture.asset === name) picture.asset = to ?? "";
    if (picture.byValue) {
      const kept = Object.entries(picture.byValue.map).filter(([, each]) => to !== undefined || each !== name);
      picture.byValue.map = Object.fromEntries(kept.map(([key, each]) => [key, swap(each)]));
      if (picture.byValue.otherwise === name) {
        if (to === undefined) delete picture.byValue.otherwise;
        else picture.byValue.otherwise = to;
      }
    }
    if (picture.fromData?.otherwise === name) {
      if (to === undefined) delete picture.fromData.otherwise;
      else picture.fromData.otherwise = to;
    }
  }
}

const ASSET_TYPES = ["image/png", "image/svg+xml", "image/jpeg"];
const ASSET_FILE_LIMIT = 2 * 1024 * 1024;
const ASSET_LAYER_LIMIT = 10 * 1024 * 1024;

// 260: as `PeerWebAssets` answers a layer's pictures: list, add, replace, rename and remove.
async function assetsRoute(request, response, url, parts, each) {
  const method = request.method;
  const layer = each.layers.find((one) => one.id === url.searchParams.get("layer"));
  const name = parts[5] ? decodeURIComponent(parts[5]) : null;
  if (method === "GET" && parts[6] === "file") {
    const held = layer?.assets?.find((one) => one.name === name);
    if (!held?.file) return send(response, 404, "");
    return send(response, 200, PIXEL, "image/png", { "Cache-Control": "no-store" });
  }
  if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
  if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
  if (!layer?.assets) return send(response, 404, "This phone keeps no pictures for that layer");
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  const type = (request.headers["content-type"] || "").split(";")[0];
  phone.assetCalls.push({
    method,
    path: url.pathname,
    query: Object.fromEntries(url.searchParams),
    type: body.length ? type : undefined,
    bytes: body.length,
  });
  const listing = () => ({
    assets: layer.assets,
    limits: { file: ASSET_FILE_LIMIT, layer: ASSET_LAYER_LIMIT },
    accepts: ASSET_TYPES,
    sets: ASSET_SET_WORDS,
  });
  const entryOf = (called) => {
    const address = url.searchParams.get("url");
    if (address !== null) {
      if (!/^https:\/\/[^\s/]+/.test(address)) return refusal(422, "A link starts with https://");
      return { name: called, url: address, ...(url.searchParams.get("offline") === "1" ? { offline: true } : {}) };
    }
    if (!ASSET_TYPES.includes(type)) return refusal(415, "Only PNG, SVG or JPG pictures");
    if (body.length > ASSET_FILE_LIMIT) return refusal(413, "A picture may be up to 2 MB");
    const total = layer.assets.reduce((sum, one) => sum + (one.name === called ? 0 : (one.bytes ?? 0)), 0);
    if (total + body.length > ASSET_LAYER_LIMIT) return refusal(413, "A layer's pictures may be up to 10 MB");
    return {
      name: called,
      file: `assets/${called}.${type === "image/svg+xml" ? "svg" : type === "image/jpeg" ? "jpg" : "png"}`,
      sha256: createHash("sha256").update(body).digest("hex"),
      bytes: body.length,
    };
  };
  const answer = (made) => (Array.isArray(made) ? send(response, made[0], made[1]) : json(response, listing()));
  if (method === "GET" && !name) return answer(null);
  const setAddress = url.searchParams.get("set");
  if (method === "POST" && !name && setAddress !== null) {
    // 314 the phone fetches the set; this one serves a known set and refuses any other address
    if (!/^https:\/\/[^\s/]+/.test(setAddress))
      return send(response, 400, "Give the https address of a .laysets folder or of its laysets.json");
    if (!setAddress.startsWith(ASSET_SET_ADDRESS))
      return send(response, 502, "The set could not be downloaded. Try again when online");
    for (const picture of ["eaws-danger-1", "eaws-danger-2"]) {
      const entry = { name: picture, file: `assets/${picture}.png`, sha256: "0".repeat(64), bytes: 68 };
      const held = layer.assets.findIndex((one) => one.name === picture);
      if (held >= 0) layer.assets[held] = entry;
      else layer.assets.push(entry);
    }
    return answer(null);
  }
  if (method === "POST" && !name) {
    const called = url.searchParams.get("name") || "";
    if (!/^[a-z0-9-]{1,40}$/.test(called)) return send(response, 400, "Use a-z, 0-9 and dashes, up to 40 letters.");
    if (layer.assets.some((one) => one.name === called)) return send(response, 409, "That name is taken.");
    const copied = url.searchParams.get("copyOf");
    if (copied !== null) {
      const source = layer.assets.find((one) => one.name === copied);
      if (!source) return send(response, 404, "This layer has no such picture");
      layer.assets.push({ ...source, name: called });
      return answer(null);
    }
    const entry = entryOf(called);
    if (Array.isArray(entry)) return answer(entry);
    layer.assets.push(entry);
    return answer(null);
  }
  const at = layer.assets.findIndex((one) => one.name === name);
  if (at < 0) return send(response, 404, "This layer has no such picture");
  if (method === "PUT" && parts.length === 6) {
    const entry = entryOf(name);
    if (Array.isArray(entry)) return answer(entry);
    layer.assets[at] = entry;
    return answer(null);
  }
  if (method === "POST" && parts[6] === "rename") {
    const to = url.searchParams.get("to") || "";
    if (!/^[a-z0-9-]{1,40}$/.test(to)) return send(response, 400, "Use a-z, 0-9 and dashes, up to 40 letters.");
    if (layer.assets.some((one) => one.name === to)) return send(response, 409, "That name is taken.");
    layer.assets[at].name = to;
    rewriteAsset(layer, name, to);
    return answer(null);
  }
  if (method === "DELETE" && parts.length === 6) {
    layer.assets.splice(at, 1);
    rewriteAsset(layer, name, undefined);
    return answer(null);
  }
  return send(response, 405, "");
}

// 314: the words of Import a set from a link, and the one set this phone can fetch.
const ASSET_SET_WORDS = {
  title: "Import a set from a link",
  address: "Address",
  note: "The address of a .laysets folder or of its laysets.json. Its pictures replace the layer's of the same names.",
  fetching: "Downloading the set…",
  commit: "Import",
};
const ASSET_SET_ADDRESS = "https://example.org/eaws.laysets";

// 29: a layer's Details layout as `PeerWebLayerOptions+Details` lists it, and its edits.
const LAYOUT_WORDS = {
  allFields: "All fields",
  useKey: "Use {key}",
  allKeys: "All keys and their values",
  keyName: "Name",
  fieldsNote: "Write a key in braces, as {name}, to show its value.",
  setKeys: "Set its keys",
  partKeysNote: "The app fills this from these keys. Set its keys to read others, as an API layer names them.",
  addContent: "Add content",
  addSection: "Add section",
  removeSection: "Remove section",
  sectionTitle: "Title",
  fromTheApp: "From the app",
  name: "Name",
  value: "Value",
  label: "Label",
  link: "Link",
  heading: "Title",
  plain: "Plain",
  box: "Box",
  warning: "Warning",
  full: "This layout holds 10 content blocks",
  header: "Header",
  icon: "Icon",
  layerIcon: "As the app shows it",
  headerTitleNote: "Left empty, the sheet keeps the name.",
  actions: "Action buttons",
  addActions: "Add action buttons",
  removeActions: "Remove from Details",
  addButton: "Add custom button",
  buttonsShow: "Buttons show",
  highlight: "Highlight the first one",
  look: "Look",
  whenTapped: "When tapped",
  subject: "Subject",
  body: "Message",
  hidesButton: "Hide when a key is empty",
  requestExample: '{"steps":[{"method":"POST","url":"https://example.com/send","form":{"name":"{name}"}}]}',
  requestProblem: "These requests do not read yet.",
  requestPDF: "Show the answer as a PDF",
  requestPDFNote: "The page the requests end on opens as an A4 PDF.",
  textIcon: "A note icon before the text",
  hidesText: "Hide when empty",
  nameAndValue: "Name and value",
  rowIcons: "A small icon before each row",
  hidesRows: "Hide empty rows",
  addRow: "Add a row",
  liveFor: "Live for",
  card: "What the card shows",
  place: "Place",
  withActions: "With action buttons",
  belowRows: "Below the rows",
  taps: "A tap opens Details on",
  tapsNote: "A tap on a shape that is off goes through to the map under it.",
  // 260 Show when, the Picture block and the Assets screen
  rules: "Rules",
  showWhen: "Show when",
  showAlways: "Always",
  showOnlyWhen: "Only when",
  showHideWhen: "Hide when",
  rulesMatch: "Match",
  matchAll: "All rules",
  matchAny: "Any rule",
  rulesCount: "{count} rules",
  ruleKey: "Key",
  ruleOp: "Operator",
  ruleValue: "Value of rule",
  addRule: "Add a rule",
  removeRule: "Remove rule",
  checkWithPoint: "Check with a point",
  ruleHolds: "holds",
  ruleFails: "does not hold",
  pointShows: "This point shows the block",
  pointHides: "This point hides the block",
  blocksWithRules: "{count} with rules",
  pictureFrom: "Picture from",
  fromAsset: "Layer asset",
  fromValue: "By value",
  fromData: "From data",
  fromDataNote: "The key or address this point's data holds.",
  pictureAsset: "Asset",
  headerPicture: "Picture",
  headerPictureNote: "Pick an asset, or write its name with a {key} for each point's value.",
  pictureKey: "Key of the value",
  pictureValue: "Value to match",
  pictureOtherwise: "Anything else",
  pictureOtherwiseData: "When it does not load",
  pictureNone: "No picture",
  pictureChecks: "Each point",
  addValue: "Add value",
  removeValue: "Remove value",
  assets: "Assets",
  assetsTotals: "{count} pictures · {unused} not used",
  assetsFilter: "Show",
  assets_all: "All",
  assets_files: "Files",
  assets_links: "Links",
  assets_unused: "Not used",
  assetUsed: "Used {count}×",
  assetNotUsed: "Not used",
  assetsNone: "No pictures here.",
  assetPick: "Pick a picture",
  addPictureFile: "Add from a file",
  addPictureLink: "Link to a picture",
  assetOffline: "Keep offline",
  assetLink: "Address of the picture",
  assetOne: "Picture",
  assetName: "Name",
  assetRenameNote: "Renaming changes every use.",
  assetUsedIn: "Used in",
  assetReplace: "Replace",
  assetDuplicate: "Duplicate",
  assetDelete: "Delete",
  assetDeleteNote: "Its uses then show an empty frame.",
  assetBytes: "{bytes} bytes · {width}×{height}",
  assetBadName: "Use a-z, 0-9 and dashes, up to 40 letters.",
  assetNameTaken: "A picture of this layer has that name.",
  assetBadLink: "A link starts with https://",
  assetWrongType: "Only PNG, SVG or JPG pictures",
  assetTooBig: "A picture may be up to 2 MB",
};

function detailsSections(layer) {
  const used = layer.layout.flatMap((section) => section.blocks).filter((block) => block.counts).length;
  return [
    {
      kind: "details",
      title: "Details",
      footnote: "What a tapped point's sheet shows.",
      layerScoped: true,
      layout: {
        sections: layer.layout.map((section, index) => ({ ...section, name: section.title || `Section ${index + 1}` })),
        used,
        limit: 10,
        parts: [],
        keys: layer.keys ?? ["line", "note"],
        offers: [
          { id: "text", title: "Text" },
          // 309: every layer is offered the Connection card, as the app's picker offers it
          ...(layer.takesConnection ? [{ id: "connectionCard", title: "Connection card" }] : []),
          ...(layer.takesPlace ? [{ id: "placeCard", title: "Place card" }] : []),
        ],
        // 309: Reset, as `PeerWebDetailsListing.Reset` words it
        ...(layer.takesReset
          ? {
              reset: {
                button: "Reset Details to the layer\u2019s defaults",
                confirm: "Tap again to reset Details",
                note: "Puts back the sheet this layer shows with no layout of its own.",
              },
            }
          : {}),
        // 288: Copy where the map has other layers from the layer's source, as `PeerWebDetailsListing.Copy`.
        ...(layer.siblings
          ? {
              copy: {
                siblings: layer.siblings,
                button: `Copy Details to ${layer.siblings} other layers`,
                confirm: `Tap again to lay out ${layer.siblings} layers like this`,
                done: `The map's ${layer.siblings} other layers from the same source show this now.`,
                note: "Lays out the map's other layers from the same source as this one.",
              },
            }
          : {}),
        ...(phone.takesTranslations ? { takesTranslations: true } : {}),
        ...(layer.takesRules ? { takesRules: true } : {}),
        ...(layer.assets ? { assets: layer.assets } : {}),
        ...(layer.samples ? { samples: layer.samples, sampleNote: "Tap a point on the map first" } : {}),
        words: {
          ...LAYOUT_WORDS,
          ...(layer.takesPlace
            ? {
                closesSoon: "Closes soon",
                closesSoonNote: "Open turns to Closes soon this long before closing.",
                noKeyShown: "No key set",
                weatherKeysNote: "Each part shows the value of its key.",
              }
            : {}),
          used: `${used} of 10 content blocks used`,
        },
        header: {
          title: layer.header?.title ?? null,
          symbol: layer.header?.symbol ?? null,
          layerSymbol: layer.symbol,
          ...(layer.header?.titleTranslations ? { titleTranslations: layer.header.titleTranslations } : {}),
        },
        actions: layer.actions
          ? {
              ...layer.actions,
              items: [
                ...layer.actions.items,
                ...BUILT_INS.filter(([id]) => !layer.actions.items.some((item) => item.id === id)).map(
                  ([id, name]) => ({ id, name, note: "", isOn: false }),
                ),
              ],
            }
          : null,
        taps: ["points", "paths", "areas"].map((kind) => ({
          kind,
          name: kind[0].toUpperCase() + kind.slice(1),
          isOn: !(layer.tapsOff ?? []).includes(kind),
        })),
        symbols: ["tram.fill", "star.fill"],
        choices: {
          ...LAYOUT_CHOICES,
          ...(layer.takesPlace ? PLACE_CHOICES : {}),
          ...(layer.olderButtons ? { requestKind: undefined } : {}),
        },
        // 80: an older phone sends none of the groups, so the page offers no row icon.
        ...(phone.listsRowIcons === false
          ? {}
          : {
              symbolGroups: SYMBOL_GROUPS.map(({ title, symbols }) => ({
                title,
                symbols: symbols.filter((symbol) => !phone.droppedSymbols.has(symbol)),
              })),
            }),
      },
    },
  ];
}

// 80: the icon picker's groups and the marks a row may wear, as `PeerWebDetailsSettings` allows them.
// 288: the place card's parts as `PeerWebDetailsListing.placeChoices` names them, by their JSON field.
const PLACE_PARTS = ["picture", "kind", "cuisine", "hours", "rating", "reviews", "price", "highlights", "address"];
const PLACE_CHOICES = {
  placeParts: PLACE_PARTS.map((part) => ({
    id: `${part}Key`,
    title: part[0].toUpperCase() + part.slice(1),
    detail: `The ${part}`,
  })),
  placeHints: PLACE_PARTS.map((part) => ({ id: `${part}Key`, title: `{${part}}` })),
};

const SYMBOL_GROUPS = [
  { title: "Transport", symbols: ["tram.fill", "bus.fill", "car.fill"] },
  { title: "Nature", symbols: ["leaf.fill", "mountain.2.fill"] },
];
const SUGGESTED_SYMBOLS = ["tram.fill", "star.fill"];
const FIRST_ROW_SYMBOL = "info.circle";

function allowsRowSymbol(symbol, worn) {
  if (!symbol) return false;
  if (symbol === worn) return true;
  return (
    !phone.droppedSymbols.has(symbol) &&
    [...SYMBOL_GROUPS.flatMap((group) => group.symbols), ...SUGGESTED_SYMBOLS].includes(symbol)
  );
}

// 260: stands in for the core's rule evaluation: numbers, yes/no, then text; an unknown op is false.
const asNumber = (text) => (text.trim() !== "" && Number.isFinite(Number(text)) ? Number(text) : null);
const asYesNo = (text) => ({ yes: true, no: false, true: true, false: false })[text.trim().toLowerCase()] ?? null;
function ruleHolds(rule, values) {
  const held = values[rule.key] ?? "";
  const wanted = rule.value ?? "";
  const same = () => {
    if (asNumber(held) !== null && asNumber(wanted) !== null) return asNumber(held) === asNumber(wanted);
    if (asYesNo(held) !== null && asYesNo(wanted) !== null) return asYesNo(held) === asYesNo(wanted);
    return held.trim().toLowerCase() === wanted.trim().toLowerCase();
  };
  const order = () => {
    if (asNumber(held) !== null && asNumber(wanted) !== null) return asNumber(held) - asNumber(wanted);
    if (asYesNo(held) !== null && asYesNo(wanted) !== null) return 0;
    return held.trim().toLowerCase().localeCompare(wanted.trim().toLowerCase());
  };
  switch (rule.op) {
    case "is":
      return same();
    case "isNot":
      return !same();
    case "contains":
      return held.toLowerCase().includes(wanted.trim().toLowerCase());
    case "startsWith":
      return held.trim().toLowerCase().startsWith(wanted.trim().toLowerCase());
    case "greaterThan":
      return order() > 0;
    case "lessThan":
      return order() < 0;
    case "hasValue":
      return held.trim() !== "";
    case "isEmpty":
      return held.trim() === "";
    default:
      return false;
  }
}

function showsFor(showWhen, values) {
  if (!showWhen || !(showWhen.rules ?? []).length) return true;
  const match = showWhen.match ?? "all";
  if (!["show", "hide"].includes(showWhen.mode) || !["all", "any"].includes(match)) return false;
  const results = showWhen.rules.map((rule) => ruleHolds(rule, values));
  const holds = match === "any" ? results.some(Boolean) : results.every(Boolean);
  return showWhen.mode === "hide" ? !holds : holds;
}

// 79: stands in for `LayerDetails.filled(from:)`: a `{key}` read from the point, empty ones dropped.
function filledSheet(layer, values) {
  const fill = (text) => (text || "").replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "").trim();
  const filled = (block) => {
    const settings = block.settings || {};
    if (block.kind === "rows") {
      const rows = (settings.rows || [])
        .map((row) => ({ title: row.title, value: fill(row.value) }))
        .filter((row) => row.value || !settings.hidesEmpty);
      return rows.length ? { kind: "rows", rows } : null;
    }
    if (block.kind === "text") {
      const text = fill(block.value);
      return text || !settings.hides
        ? { kind: "text", title: block.heading, text, warning: block.style === "warning" || undefined }
        : null;
    }
    // 342: as `PeerWebDetails` words a button only the app can answer
    if (settings.button?.action === "request") {
      return settings.button.recipe
        ? { kind: "rows", rows: [{ title: settings.button.label, value: "Works in the app" }] }
        : null;
    }
    return block.part === "allTags" ? { kind: "allTags" } : null;
  };
  const sections = layer.layout
    .map((section) => ({
      title: section.title,
      blocks: section.blocks
        .filter((block) => showsFor(block.showWhen, values))
        .map(filled)
        .filter(Boolean),
    }))
    .filter((section) => section.blocks.length);
  return { title: values.line ? `Line ${values.line}` : null, sections, keys: ["line", "speed", "note"] };
}

// 55: the settings `PeerWebDetailsListing` lists beside the blocks, and `PeerWebDetailsSettings` sets.
const BUILT_INS = [
  ["directions", "Directions"],
  ["save", "Save"],
  ["share", "Share"],
  ["follow", "Follow"],
  ["copy", "Copy"],
];
const LAYOUT_CHOICES = {
  labels: [
    { id: "iconAndLabel", title: "Icon and label" },
    { id: "iconOnly", title: "Icon only" },
  ],
  buttonKinds: [
    { id: "link", title: "Open link", detail: "Link" },
    { id: "call", title: "Call", detail: "Number" },
    { id: "email", title: "Email", detail: "Address" },
  ],
  // 342 told apart, as the page of a phone before 563 would send it without a recipe
  requestKind: [{ id: "request", title: "Send requests", detail: "Requests" }],
  buttonLooks: [
    { id: "filled", title: "Filled" },
    { id: "tinted", title: "Tinted" },
    { id: "outline", title: "Outline" },
  ],
  rowLooks: [
    { id: "nameAboveValue", title: "Name above value" },
    { id: "sideBySide", title: "Side by side" },
  ],
  cardParts: [
    { id: "delay", title: "Delay in minutes" },
    { id: "station", title: "Station" },
  ],
  ruleOps: [
    { id: "is", title: "is" },
    { id: "isNot", title: "is not" },
    { id: "contains", title: "contains" },
    { id: "startsWith", title: "starts with" },
    { id: "greaterThan", title: "is more than" },
    { id: "lessThan", title: "is less than" },
    { id: "hasValue", title: "has a value" },
    { id: "isEmpty", title: "is empty" },
  ],
  pictureLooks: [
    { id: "icon", title: "Icon" },
    { id: "wide", title: "Wide picture" },
  ],
};

function settleLayout(layer, query, held) {
  const op = query.get("details");
  const on = (key) => query.get(key) === "1";
  if (op === "header") {
    layer.header = { ...layer.header, title: query.get("title") || null, symbol: query.get("symbol") || null };
  } else if (op === "addActions") {
    layer.actions ??= {
      items: BUILT_INS.slice(0, 4).map(([id, name]) => ({ id, name, note: "", isOn: true })),
      labels: "iconAndLabel",
      highlightsFirst: false,
    };
  } else if (op === "removeActions") {
    layer.actions = null;
  } else if (!layer.actions && ["action", "moveAction", "actionsLook", "addButton", "removeButton"].includes(op)) {
    return false;
  } else if (op === "action") {
    const items = layer.actions.items.filter((item) => item.id !== query.get("name"));
    const named = BUILT_INS.find(([id]) => id === query.get("name"));
    layer.actions.items =
      on("on") && named ? [...items, { id: named[0], name: named[1], note: "", isOn: true }] : items;
  } else if (op === "moveAction") {
    const items = layer.actions.items;
    const from = items.findIndex((item) => item.id === query.get("item"));
    if (from < 0) return false;
    const [item] = items.splice(from, 1);
    items.splice(Number(query.get("to")), 0, item);
  } else if (op === "taps") {
    const kind = query.get("kind");
    if (!["points", "paths", "areas"].includes(kind)) return false;
    layer.tapsOff = (layer.tapsOff ?? []).filter((one) => one !== kind).concat(on("on") ? [] : [kind]);
  } else if (op === "actionsLook") {
    Object.assign(layer.actions, { labels: query.get("labels"), highlightsFirst: on("highlight") });
  } else if (op === "addButton") {
    const id = `b${Date.now()}`;
    layer.actions.items.push({
      id,
      name: "Custom button",
      note: "Open link",
      isOn: true,
      button: { id, label: "Custom button", look: "tinted", action: "link", template: null, hides: false },
    });
  } else if (op === "removeButton") {
    layer.actions.items = layer.actions.items.filter((item) => item.id !== query.get("button"));
  } else if (op === "buttonPlace") {
    // 55: as `movingActionButtonToRows` and `movingButtonToActions` move it.
    const item = layer.actions?.items.find((one) => one.id === query.get("button"));
    if (item) {
      layer.actions.items = layer.actions.items.filter((one) => one !== item);
      layer.layout[0].blocks.push({
        handle: `h${item.id}`,
        kind: "button",
        name: item.name,
        counts: true,
        settings: { button: item.button },
      });
    } else if (held()?.kind === "button") {
      const [block] = layer.layout[Number(query.get("section"))].blocks.splice(Number(query.get("block")), 1);
      layer.actions ??= { items: [], labels: "iconAndLabel", highlightsFirst: false };
      layer.actions.items.push({
        id: block.settings.button.id,
        name: block.name,
        note: "Open link",
        isOn: true,
        button: block.settings.button,
      });
    } else {
      return false;
    }
  } else if (op === "button") {
    const item = layer.actions?.items.find((one) => one.id === query.get("button"));
    const button = item?.button ?? held()?.settings?.button;
    if (!button) return false;
    // 342: a phone before maps-core 563 takes a kind it does not list for a link
    const kinds = [...LAYOUT_CHOICES.buttonKinds, ...(layer.olderButtons ? [] : LAYOUT_CHOICES.requestKind)];
    const kind = kinds.find((one) => one.id === query.get("action")) ?? kinds[0];
    if (kind.id === "request" && query.get("recipe")) {
      const written = writtenRecipe(query.get("recipe"));
      if (!written) return refusal(400, "");
      button.recipe = written;
    }
    Object.assign(button, {
      label: query.get("label"),
      symbol: query.get("symbol") || null,
      look: query.get("look"),
      action: kind.id,
      template: query.get("template") || null,
      subject: query.get("subject") || null,
      body: query.get("body") || null,
      hides: on("hides"),
    });
    if (item) Object.assign(item, { name: button.label, note: kind.title });
  } else if (op === "showWhen") {
    // 260: the rules are sent whole; an empty mode takes them away.
    const item = query.has("button") ? layer.actions?.items.find((one) => one.id === query.get("button")) : null;
    const block = held();
    const owner = query.has("button") ? item?.button : block?.kind === "button" ? block.settings?.button : block;
    if (!owner) return false;
    const mode = query.get("mode");
    let rules;
    try {
      rules = JSON.parse(query.get("rules") || "[]");
    } catch {
      return refusal(409, CANNOT_TAKE);
    }
    if (!["", "show", "hide"].includes(mode) || !Array.isArray(rules)) return refusal(409, CANNOT_TAKE);
    if (mode === "") delete owner.showWhen;
    else owner.showWhen = { mode, ...(query.get("match") === "any" ? { match: "any" } : {}), rules };
  } else if (op === "picture") {
    // 260: as the phone sets an image block's picture; its link stays written for older readers.
    const block = held();
    if (block?.kind !== "image") return refusal(409, CANNOT_TAKE);
    const source = query.get("source");
    const look = query.get("look");
    if (!["asset", "byValue", "fromData"].includes(source) || !["icon", "wide"].includes(look)) {
      return refusal(409, CANNOT_TAKE);
    }
    const otherwise = query.get("otherwise") || undefined;
    let map;
    try {
      map = JSON.parse(query.get("map") || "{}");
    } catch {
      return refusal(409, CANNOT_TAKE);
    }
    block.settings ??= {};
    block.settings.look = look;
    block.settings.picture =
      source === "asset"
        ? { asset: query.get("asset") ?? "" }
        : source === "byValue"
          ? { byValue: { key: query.get("key") ?? "", map, ...(otherwise ? { otherwise } : {}) } }
          : { fromData: otherwise ? { otherwise } : {} };
  } else if (op === "blockSettings") {
    const settings = held()?.settings;
    if (!settings) return false;
    for (const key of ["icon", "hides", "icons", "hidesEmpty"]) if (query.has(key)) settings[key] = on(key);
    if (query.has("look")) settings.look = query.get("look");
    if (settings.card)
      for (const { id } of LAYOUT_CHOICES.cardParts) if (query.has(id)) settings.card[id] = query.get(id);
  } else if (op === "addRow") {
    const rows = held()?.settings?.rows;
    if (!rows) return false;
    rows.push({
      index: rows.length,
      title: query.get("title"),
      value: query.get("value"),
      symbol: query.get("symbol") ?? FIRST_ROW_SYMBOL,
    });
  } else if (op === "editRow") {
    const row = held()?.settings?.rows?.[Number(query.get("row"))];
    if (!row) return refusal(409, CANNOT_TAKE);
    Object.assign(row, {
      title: query.get("title"),
      value: query.get("value"),
      symbol: query.get("symbol") ?? row.symbol,
    });
  } else if (op === "removeRow") {
    const rows = held()?.settings?.rows;
    if (!rows) return false;
    rows.splice(Number(query.get("row")), 1);
    rows.forEach((row, index) => {
      row.index = index;
    });
  } else {
    return false;
  }
  return true;
}

const CANNOT_TAKE = "This map cannot draw that layer beside what it draws";
const refusal = (status, text) => [status, text];

// 81: as `PeerWebDetailsTranslation` finds the title a translation belongs to.
function translated(layer, query, held) {
  const target = query.get("target");
  const number = (key) => Number(query.get(key));
  const moved = refusal(409, "The layout changed on the phone; it is shown again as it is now");
  const by = (owner, base, key) => ({
    base: owner?.[base],
    held: owner?.[key],
    store: (kept) => {
      if (kept) owner[key] = kept;
      else delete owner[key];
    },
  });
  if (target === "header") return layer.header ? by(layer.header, "title", "titleTranslations") : "untitled";
  if (target === "section") {
    const section = layer.layout[number("section")];
    return section ? by(section, "title", "titleTranslations") : moved;
  }
  if (target === "text" || (target === "button" && !query.has("button"))) {
    if (held()?.handle !== query.get("was")) return moved;
    const block = held();
    if (block.kind !== (target === "text" ? "text" : "button")) return refusal(409, CANNOT_TAKE);
    return target === "text"
      ? by(block, "heading", "headingTranslations")
      : by(block.settings.button, "label", "labelTranslations");
  }
  const item = layer.actions?.items.find((one) => one.id === query.get("button") && one.button);
  return item ? by(item.button, "label", "labelTranslations") : moved;
}

function translate(layer, query, held) {
  const language = query.get("language")?.trim();
  const text = query.get("text");
  if (!language || text === null || !["header", "section", "text", "button"].includes(query.get("target"))) {
    return refusal(409, "This change does not fit the map");
  }
  const title = translated(layer, query, held);
  if (Array.isArray(title)) return title;
  const removes = text.trim() === "";
  if (title === "untitled") {
    if (removes) return true;
    return phone.languages.includes(language) ? refusal(409, CANNOT_TAKE) : refusal(404, NO_LANGUAGE);
  }
  if (!phone.languages.includes(language) && !(removes && title.held?.[language] !== undefined)) {
    return refusal(404, NO_LANGUAGE);
  }
  if (!removes && !title.base?.trim()) return refusal(409, CANNOT_TAKE);
  const kept = { ...title.held };
  if (removes) delete kept[language];
  else kept[language] = text.trim();
  title.store(Object.keys(kept).length ? kept : undefined);
  return true;
}

const NO_LANGUAGE = "The app has no such language";

// 342: a recipe as `DetailRequest.written` lists it, keys sorted; null where it cannot run.
function writtenRecipe(text) {
  const sorted = (value) =>
    Array.isArray(value)
      ? value.map(sorted)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((key) => [key, sorted(value[key])]),
          )
        : value;
  try {
    const recipe = JSON.parse(text);
    return recipe.steps?.length && recipe.steps.every((step) => step.url)
      ? JSON.stringify(sorted(recipe), null, 2)
      : null;
  } catch {
    return null;
  }
}

// 80: the icon is judged before the handle, as the phone judges it.
function refusedSymbol(held, query) {
  const op = query.get("details");
  if (!["addRow", "editRow"].includes(op) || (op === "addRow" && !query.has("symbol"))) return null;
  const worn = op === "addRow" ? FIRST_ROW_SYMBOL : held?.settings?.rows?.[Number(query.get("row"))]?.symbol;
  if (op === "editRow" && !query.has("symbol")) return null;
  return allowsRowSymbol(query.get("symbol")?.trim(), worn) ? null : refusal(404, "Edit map offers no such icon");
}

function editLayout(layer, query) {
  const sections = layer.layout;
  const number = (key) => Number(query.get(key));
  const held = () => sections[number("section")]?.blocks[number("block")];
  const op = query.get("details");
  const byHandle =
    ["remove", "move", "edit", "blockSettings", "addRow", "editRow", "removeRow", "placeCard", "partRows"].includes(
      op,
    ) ||
    (["showWhen", "picture"].includes(op) && !query.has("button")) ||
    (op === "buttonPlace" && query.has("was"));
  if (op === "translation") return translate(layer, query, held);
  const refused = refusedSymbol(held(), query);
  if (refused) return refused;
  if (byHandle && held()?.handle !== query.get("was")) return false;
  if (op === "add" && query.get("kind") === "placeCard") {
    // 288: the card the app offers, as `DetailPlaceCard.offered`
    sections[number("section")].blocks.splice(number("place"), 0, {
      handle: `p${Date.now()}`,
      kind: "placeCard",
      name: "Place card",
      counts: true,
      settings: {
        place: { kindKey: "amenity", hoursKey: "opening_hours", addressKey: "{addr:street} {addr:housenumber}" },
      },
    });
  } else if (op === "add" && query.get("kind") === "connectionCard") {
    // 309: an empty card the app's picker adds, its keys set in its own settings
    sections[number("section")].blocks.splice(number("place"), 0, {
      handle: `c${Date.now()}`,
      kind: "connectionCard",
      name: "Connection card",
      counts: true,
      settings: { card: { delay: query.get("value") }, live: null },
    });
  } else if (op === "reset") {
    // 309: as `LayerDetails.default(for:)` puts the layer's own layout back
    if (!layer.defaultLayout) return false;
    layer.layout = structuredClone(layer.defaultLayout);
    layer.resets = (layer.resets ?? 0) + 1;
  } else if (op === "partRows") {
    // 309: as `makingPartRows` turns Get in touch into rows with its keys
    const part = held();
    if (!part?.settings?.partKeys) return false;
    Object.assign(part, {
      kind: "rows",
      name: "Info rows",
      part: undefined,
      settings: { look: "nameAboveValue", icons: true, hidesEmpty: true, rows: part.settings.partKeys },
    });
  } else if (op === "copy") {
    if (!layer.siblings) return false;
    layer.copied = (layer.copied ?? 0) + 1;
  } else if (op === "placeCard") {
    if (held()?.kind !== "placeCard") return false;
    held().settings = { place: JSON.parse(query.get("card")) };
  } else if (op === "add") {
    sections[number("section")].blocks.splice(number("place"), 0, {
      handle: query.get("id") || `n${Date.now()}`,
      kind: query.get("kind"),
      name: "Text",
      value: query.get("value"),
      style: "box",
      counts: true,
    });
  } else if (op === "remove") {
    sections[number("section")].blocks.splice(number("block"), 1);
  } else if (op === "move") {
    const [block] = sections[number("section")].blocks.splice(number("block"), 1);
    sections[number("toSection")].blocks.splice(number("toPlace"), 0, block);
  } else if (op === "addSection") {
    sections.push({ title: null, blocks: [] });
  } else if (op === "sectionTitle") {
    sections[number("section")].title = query.get("title") || null;
  } else if (op === "removeSection") {
    // 50: as `LayerDetailsChange` takes a section away, its blocks with it.
    if (sections.length < 2) return false;
    sections.splice(number("section"), 1);
  } else if (op === "edit") {
    Object.assign(held(), {
      value: query.get("value"),
      heading: query.get("title") || undefined,
      style: query.get("style") || undefined,
    });
  } else {
    return settleLayout(layer, query, held);
  }
  return true;
}

// 69: the signs' key as `PeerWebRoadSigns` answers: the country asked, else Slovakia, by its name.
const SIGN_COUNTRIES = [
  ["at", "Austria", [["at.ts.1", "Vorrang geben"]]],
  [
    "sk",
    "Slovakia",
    [
      ["sk.ts.201", "Give way"],
      ["sk.ts.202", "Stop"],
    ],
  ],
];
const SIGN_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

function roadSigns(query) {
  const typed = (query.get("q") || "").trim().toLowerCase();
  const [code, name, signs] = SIGN_COUNTRIES.find(([id]) => id === query.get("country")) || SIGN_COUNTRIES[1];
  return {
    country: code,
    countryName: name,
    countries: SIGN_COUNTRIES.filter(
      ([id, title]) => !typed || title.toLowerCase().includes(typed) || id === typed,
    ).map(([id, title]) => ({ id, title, detail: "" })),
    signs: signs.map(([id, title]) => ({ id, title })),
  };
}

// 172: as `PeerWebLayerOptions` says a server's look is waiting: only above what the layer answered, only the parts behind.
function serverLookAsk(layer) {
  const look = layer.serverLook;
  const behind = (look?.parts || []).filter((part) => part.behind);
  if (!look || look.version <= look.answered || !behind.length) return undefined;
  return {
    server: look.server,
    version: look.version,
    parts: behind.map(({ id, title, changed, changedHere }) => ({ id, title, changed, changedHere })),
  };
}

// 172: Review's answer: the parts taken are copied, the version is asked about either way.
function answerServerLook(layer, query) {
  const look = layer.serverLook;
  if (!look) return false;
  const version = Number(query.get("serverVersion") || query.get("serverKeep"));
  if (query.has("serverTake")) {
    for (const id of query.get("serverTake").split(",").filter(Boolean)) {
      const part = look.parts.find((one) => one.id === id);
      if (!part?.behind) return false;
      part.behind = false;
      if (id === "markers") layer.tint = "#2E9E5B";
    }
  }
  look.answered = Math.max(look.answered, version);
  phone.serverLookAnswers.push(Object.fromEntries(query));
  return true;
}

// 251: the part `PeerLayerListing.part(of:)` files a section under.
const DATA_KEYS = [
  "take",
  "answersFromServer",
  "identifyRequest",
  "address",
  "proxy",
  "connectionOverride",
  "offlineDownload",
  "test",
  "header",
  ...API_ANSWER_KEYS,
  "avalancheContinent",
  "savedFolder",
];
const DATA_KINDS = ["links", "connection", "headers", "probe", "coverage"];
const partOf = (one) =>
  DATA_KINDS.includes(one.kind) || DATA_KEYS.includes(one.key) || one.key?.startsWith("link:") ? "data" : "styling";

// 294: as `PeerWebServerLook` holds an API server's layer look: the one layer of a map with no style.
const lookKey = (server, layer, service) => `${server}|${layer}|${service ?? ""}`;

function heldLook(server, layer, service) {
  const row = server.rows.find(
    (each) => each.pick && each.pick.layer === layer && (each.pick.service ?? null) === (service ?? null),
  );
  if (!row || server.kindID !== "api") return null;
  const key = lookKey(server.id, layer, service);
  if (!phone.serverLooks.has(key)) {
    phone.serverLooks.set(key, {
      id: randomUUID().toUpperCase(),
      name: row.title,
      kind: "API",
      symbol: "cup.and.saucer",
      drawn: true,
      apiPoints: true,
      version: 0,
      // 309: the points the phone read off the API's answer with the look's own keys
      samples: [
        {
          caption: "Cafe Aroma · Feature 1 of 2",
          properties: { name: "Cafe Aroma", note: "Open late", rating: "4.5" },
        },
        { caption: "Bar Luna · Feature 2 of 2", properties: { name: "Bar Luna", note: "Closed Mondays" } },
      ],
      // 302: the layout every API layer starts with, which Details lays out on the look's own page
      layout: [
        {
          title: null,
          blocks: [
            {
              handle: "r1",
              kind: "rows",
              name: "Info rows",
              counts: true,
              settings: {
                look: "nameAboveValue",
                icons: true,
                hidesEmpty: true,
                rows: [{ index: 0, title: "Rating", value: "{rating}", symbol: "star" }],
              },
            },
          ],
        },
      ],
    });
  }
  return phone.serverLooks.get(key);
}

function lookPage(look) {
  const drawn =
    layerOptions({ layers: [{ ...look, layout: undefined }], styles: [], general: false }).layers[0]?.sections ?? [];
  // 302: Details and Test, which the phone lists with the look's styling and data options
  const test = { kind: "probe", title: "", footnote: "", key: "test", label: "Read", layerScoped: true };
  const sections = [...drawn, ...detailsSections(look), test].map((one) => ({ ...one, part: one.part ?? partOf(one) }));
  return { layer: look.id, name: look.name, kind: look.kind, symbol: look.symbol, tintHex: look.tintHex, sections };
}

// 294: the same edits a map's layer takes, made on the look's bench; each saved change is a version.
function editLook(look, query) {
  const bench = { id: look.id, layers: [look], styles: [{ id: "bench", name: "", adjustments: {} }], revision: 0 };
  const stub = {
    status: 200,
    writeHead(status) {
      this.status = status;
    },
    end() {},
  };
  if (query.get("layer") !== look.id) return [404, ""];
  if (["order", "removeLayer", "shown", "addPackages", "addAvalanche"].some((key) => query.has(key)))
    return [409, "Edit layer offers no such setting for this layer"];
  edit(bench, query, stub);
  if (stub.status === 200) {
    look.version += 1;
    phone.serverLookSaves.push(Object.fromEntries(query));
  }
  return [stub.status, ""];
}

function layerOptions(each) {
  const hidden = (style) => style.adjustments?.hiddenSkiKinds || [];
  const anyDraws = (key) => each.styles.some((style) => style.adjustments?.[key] !== true);
  const sections = (layer) => withContent(layer, baseSections(layer));
  const baseSections = (layer) => {
    if (layer.overlay === "ski") {
      return [
        ...lookSections(layer),
        {
          kind: "kinds",
          title: "Pistes, lifts and trails",
          footnote: "Leave on only what you want to see.",
          family: "ski",
          items: SKI_KINDS.map(([id, title]) => ({
            id,
            title,
            light: "#3366CC",
            dark: "#88AAFF",
            isOn: !hidden(each.styles[0]).includes(id),
          })),
        },
      ];
    }
    if (layer.overlay === "railways") {
      return [
        {
          kind: "railVariants",
          title: "Look in each style",
          footnote: "Each style keeps its own.",
          styles: each.styles.map((style) => ({
            id: style.id,
            name: style.name,
            variant: style.adjustments?.railVariant || "standard",
          })),
          options: RAIL_VARIANTS.map(([id, title, detail]) => ({ id, title, detail })),
        },
        {
          kind: "switch",
          title: "Trackside marks",
          footnote: "In every style of this map.",
          key: "railMarks",
          label: "Marks on the track",
          isOn: anyDraws("hidesRailMarks"),
        },
      ];
    }
    if (layer.overlay === "roads") {
      // 69: as `PeerWebLayerOptions` lists Roads: the switch, the key while signs show, road numbers.
      const signs = anyDraws("hidesRoadSigns");
      return [
        {
          kind: "switch",
          title: "Traffic signs",
          footnote: "Signs as OpenStreetMap maps them.",
          key: "roadSigns",
          label: "Signs by the road",
          isOn: signs,
        },
        ...(signs ? [{ kind: "signKey", title: "Country", footnote: "", label: "Search countries" }] : []),
        {
          kind: "choice",
          title: "Road numbers",
          footnote: "Every map follows this.",
          key: "roadShields",
          value: phone.roadShields || "country",
          options: [
            ["country", "Country shields"],
            ["classic", "One per road class"],
          ].map(([id, title]) => ({ id, title, detail: "" })),
        },
      ];
    }
    if (layer.savedIDs !== undefined) return savedFolderSections(layer);
    if (layer.tiles) return [zoomsSection(layer), shownInSection(layer)];
    if (layer.layout) return detailsSections(layer);
    if (layer.place && !isPlaced(layer.place)) {
      return [...(layer.place.onPhoneAlone ? [] : placeSections(layer)), ...apiAnswerSections(layer)];
    }
    if (layer.place) {
      const appearance = lookSections(layer).filter((one) => one.key === "appearance");
      const look = [zoomsSection(layer), shownInSection(layer), ...apiPointSections(layer)];
      return [...appearance, ...placeSections(layer), ...look];
    }
    if (layer.apiPoints) return apiPointSections(layer);
    if (layer.linkable) return [...featureSections(layer), ...linkSections(layer, each)];
    return layer.drawn
      ? [...featureSections(layer), ...markSections(layer), ...(layer.picksStacking ? fileStacking(layer) : [])]
      : layer.net
        ? networkSections(layer)
        : layer.esri
          ? [
              ...questionSections(layer),
              ...markSections(layer),
              ...featureSections(layer).filter((one) => one.aspect === "linesAndAreas"),
            ]
          : [];
  };
  return {
    layers: each.layers
      .map((layer) => ({
        id: layer.id,
        sections: [
          ...(each.general === false ? [] : generalSections(layer)),
          ...sections(layer),
          ...dataSyncSection(layer),
        ].map((one) => ({ ...one, part: one.part ?? partOf(one) })),
        serverLook: serverLookAsk(layer),
      }))
      .filter((layer) => layer.sections.length),
  };
}

// 2966: the phone's saved servers, as `PeerWebServers` walks them.
const OSM = "0D5E1F00-0000-4000-8000-000000000001";
const ZBGIS = "0D5E1F00-0000-4000-8000-000000000002";
// 183: as `PeerWebServerEdit` keeps them: the shipped list stays, edits and deletions lie over it.
const heldServers = () =>
  [...SERVERS, ...phone.addedServers, ...phone.importedServers]
    .filter((server) => !phone.goneServers.has(server.id))
    // 406: as `PeerWebServers.listing(in:)`: each says whether iCloud carries it
    .map((server) => ({ iCloud: "on", ...server, ...phone.serverEdits.get(server.id) }));

// 187: as `PeerWebServers.Listing` says them, with the login's Ask again rates.
const COOKIE_AGES = [
  { value: "0", title: "As they say" },
  { value: "600", title: "10 min" },
];
const listedServers = () => ({ servers: heldServers(), cookieAges: COOKIE_AGES });
const SERVER_KIND_TITLES = {
  arcgis: "Esri / ArcGIS",
  tilejson: "TileJSON",
  tiles: "Tile server",
  wmts: "WMTS",
  wms: "WMS",
  mapproxy: "MapProxy",
  api: "API",
};

const SERVERS = [
  {
    id: OSM,
    name: "OpenTopoMap",
    line: "Tiles",
    address: "https://tile.opentopomap.org/{z}/{x}/{y}.png",
    kind: "Tile server",
    kindID: "tiles",
    takesLayers: true,
    symbol: "mountain.2",
    headers: [{ name: "X-Api-Key", isSet: true }],
    referrer: null,
    login: null,
    rows: [{ kind: "layer", title: "OpenTopoMap", subtitle: "Raster", depth: 0, pick: { server: OSM, layer: "" } }],
    offeredCredit: { holder: "OpenTopoMap", source_url: "https://tile.opentopomap.org" },
    every: [{ layers: [""] }],
  },
  {
    id: ZBGIS,
    name: "ZBGIS",
    line: "Esri / ArcGIS · 3 services",
    address: "https://zbgis.test/arcgis/rest/services",
    kind: "Esri / ArcGIS",
    kindID: "arcgis",
    facts: [{ name: "Version", value: "11.1" }],
    rows: [
      { kind: "heading", title: "Base", depth: 0 },
      { kind: "heading", title: "Parcels", subtitle: "MapServer", depth: 1 },
      {
        kind: "layer",
        title: "Parcels C",
        subtitle: "Areas",
        depth: 2,
        pick: { server: ZBGIS, service: "https://zbgis.test/Base/Parcels/MapServer", layer: "0" },
        takes: [
          { id: "live", title: "Live", explains: "Fetched for the view as you pan; needs a signal." },
          {
            id: "features",
            title: "Features",
            explains: "Downloaded in full and drawn offline. Big layers take a while.",
          },
          {
            id: "image",
            title: "Image",
            explains: "The service draws a picture; nothing in it can be tapped or searched.",
          },
        ],
      },
      {
        kind: "layer",
        title: "Parcels E",
        subtitle: "Areas",
        depth: 2,
        pick: { server: ZBGIS, service: "https://zbgis.test/Base/Parcels/MapServer", layer: "1" },
      },
      {
        kind: "layer",
        title: "Orthophoto",
        subtitle: "ImageServer",
        depth: 0,
        pick: { server: ZBGIS, service: "https://zbgis.test/Ortho/ImageServer", layer: "0" },
      },
      { kind: "heading", title: "Heights", subtitle: "MapServer", depth: 0 },
      { kind: "note", title: "Not read yet — open it under Servers.", depth: 1 },
    ],
  },
];

// 2967: a WMS as `OGCFacadeReader` reads it, one layer in a projection the app cannot draw.
const WMS_READING = {
  kind: "layers",
  title: "Geology",
  footnote: "Each layer becomes its own row, drawn by the server as you pan.",
  rows: [
    { id: "faults", title: "Faults", subtitle: "WMS · faults" },
    { id: "rocks", title: "Rocks", subtitle: "WMS · rocks" },
    { id: "boreholes", title: "Boreholes", subtitle: "boreholes", refusal: "Only in Web Mercator" },
  ],
};

function coverageSummary(each) {
  const coverage = each.coverage || null;
  const named = (side) =>
    [
      side.world ? "Whole world" : null,
      side.mountains ? "Every mountain range" : null,
      ...(side.continents || []),
      ...(side.countries || []),
      ...(side.regions || []),
    ].filter(Boolean);
  const taken = coverage ? named(coverage) : [];
  const left = coverage?.exclude ? named(coverage.exclude) : [];
  const except = left.length ? " · except " + left.join(", ") : "";
  const line = !coverage ? "Not limited" : (taken.join(", ") || "Whole world") + except;
  const warnings = [];
  if (coverage?.exclude?.world && !taken.length) {
    warnings.push("With these choices the map covers no place at all. Take something in, or leave less out.");
  }
  const requires = each.id.endsWith("1");
  if (requires && (coverage?.exclude?.regions || []).includes("vysoke-tatry-vychod")) {
    warnings.push("Left out here, yet a layer requires it: Vysoké Tatry");
  }
  return { coverage, line, required: requires ? "Its layers require Vysoké Tatry" : null, warnings };
}

// 129: as `PeerWebSearch.answer` reads an ask: no text is 400, under three letters only a number answers.
const SEARCHED_HUTS = "6F1E2A10-0000-4000-8000-0000000000A2";
const SEARCHED_TRAINS = "6F1E2A10-0000-4000-8000-0000000000E1";
const searchFolded = (text) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

function placesSearch(query) {
  if (!query.has("q")) return null;
  const text = searchFolded(query.get("q"));
  const isLine = /^\d+$/.test(text);
  if (!isLine && text.length < 3) return { places: [] };
  const own = [
    {
      title: "Chata pod Rysmi",
      layer: "Huts",
      layerID: SEARCHED_HUTS,
      lat: 49.1794,
      lon: 20.0881,
      properties: { Nazov: "Chata pod Rysmi", Elevation: "2250", Beds: "40" },
    },
    {
      title: "Zbojnícka chata",
      layer: "Huts",
      layerID: SEARCHED_HUTS,
      lat: 49.2005,
      lon: 20.1115,
      properties: { Nazov: "Zbojnícka chata", Elevation: "1960", Beds: "30" },
    },
    {
      title: "Os 4314",
      layer: "Trains",
      layerID: SEARCHED_TRAINS,
      lat: 49.06,
      lon: 20.29,
      properties: { Nazov: "Os 4314", Line: "4314" },
    },
  ];
  const indexed = [
    {
      title: "Poprad",
      detail: "Prešov Region",
      kind: "city",
      lat: 49.06,
      lon: 20.3,
      box: [20.2, 49.0, 20.4, 49.1],
      properties: { name: "Poprad", population: "50000" },
    },
    {
      title: "Popradské pleso",
      detail: "High Tatras",
      kind: "lake",
      lat: 49.0675,
      lon: 20.0711,
      properties: { name: "Popradské pleso", ele: "1494" },
    },
  ];
  const found = (each) =>
    searchFolded(each.title).includes(text) || (isLine && searchFolded(each.title).endsWith(text));
  return { places: [...own.filter(found), ...(isLine ? [] : indexed.filter(found))] };
}

// 2949: as `PeerWebStartPlaces` answers: the phone's regions and countries, its search's cities.
function startPlaces(kind, wanted) {
  if (kind === "region") {
    return [
      { start: { kind, region: "vysoke-tatry-vychod" }, title: "Vysoké Tatry", detail: null },
      { start: { kind, region: "presovsky" }, title: "Prešovský kraj", detail: "Slovakia" },
    ];
  }
  if (kind === "country") {
    return ["AT", "CZ", "SK"].map((country) => ({
      start: { kind, country },
      title: { AT: "Austria", CZ: "Czechia", SK: "Slovakia" }[country],
      detail: null,
    }));
  }
  if (!wanted.toLowerCase().startsWith("pop")) return [];
  return [
    {
      start: {
        kind,
        latitude: 49.06,
        longitude: 20.3,
        country: "SK",
        name: "Poprad",
        box: { minLon: 20.2, minLat: 49.0, maxLon: 20.4, maxLat: 49.1 },
      },
      title: "Poprad",
      detail: "Slovakia",
    },
  ];
}

// As `PeerWebAddServer.kinds`.
const SERVER_KIND_LINES = {
  arcgis: "Esri / ArcGIS · 1 service",
  tilejson: "TileJSON · 1 layer",
  tiles: "Tile server · 1 layer",
  wmts: "WMTS · 1 layer",
  wms: "WMS · 1 layer",
  mapproxy: "MapProxy · 1 layer",
  api: "API",
};

function portable(each) {
  return {
    id: each.id,
    name: each.name,
    note: each.note,
    category: each.category,
    origin: each.origin && {
      host: each.origin.host,
      repository: each.origin.repository,
      branch: each.origin.branch,
      path: each.origin.path,
      blobSHA: each.origin.blobSHA,
      url: each.origin.url,
      changedHere: each.revision > each.origin.takenRevision,
    },
    nameTranslations: each.nameTranslations,
    noteTranslations: each.noteTranslations,
    symbol: each.symbol,
    iconTintHex: each.iconTintHex,
    selectedStyleID: each.styles[0].id,
    styles: each.styles,
    start: each.start,
    coverage: each.coverage,
    appearance: each.appearance,
    iconPicture: each.iconPicture,
    previewPicture: each.previewPicture,
    stack: each.layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      symbol: layer.symbol,
      tintHex: layer.tintHex,
      iconTintHex: layer.iconTintHex,
      iconInkHex: layer.iconInkHex,
      isEnabled: layer.isEnabled,
      opacity: layer.opacity ?? 1,
    })),
  };
}

function style(each, query) {
  const hidden = new Set((query.get("hide") || "").split(",").filter(Boolean));
  const colours = { light: "#dde8d4", dark: "#1d2a22" };
  const theme = each.appearance || query.get("theme");
  const shown = each.layers.filter((layer) => !hidden.has(layer.id));
  // A live layer is an empty GeoJSON source the page fills from `/live`, as `StyleBuilder` writes it.
  const sources = Object.fromEntries(
    shown
      .filter((layer) => layer.isLive)
      .map((layer) => [
        "riki-custom-" + layer.id.toLowerCase(),
        { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      ]),
  );
  // 2915: a Riki map's relief, with the hidden 3D colour layer `StyleBuilder` puts under each hillshade.
  const relief = each.drawsRelief
    ? [
        { id: "relief", type: "hillshade", source: "dem" },
        {
          id: "riki-colour-relief-0",
          type: "color-relief",
          source: "dem",
          layout: { visibility: "none" },
          paint: { "color-relief-color": ["interpolate", ["linear"], ["elevation"], 0, "#000", 1000, "#fff"] },
        },
      ]
    : [];
  // 2941: house numbers lifted onto their roofs, as `StyleBuilder` writes them where buildings rise.
  sources.numbers = { type: "geojson", data: { type: "FeatureCollection", features: [] } };
  // 3176: as `PeerStyleRewriter` points a tile layer: its own address for a browser loading directly, else the relay.
  const direct = phone.direct === true && query.get("direct") === "1";
  for (const layer of shown.filter((each) => each.net)) {
    sources["riki-net-" + layer.id.toLowerCase()] = {
      type: "raster",
      tileSize: 256,
      tiles: [direct ? "https://tiles.test/{z}/{x}/{y}.png" : "/riki/v1/relay/mock/{z}/{x}/{y}.png"],
    };
  }
  if (relief.length)
    sources.dem = { type: "raster-dem", tiles: ["/__test/none/{z}/{x}/{y}.png"], bounds: [-179.9, -89, -179.8, -88.9] };
  return {
    version: 8,
    name: each.name,
    sources,
    layers: [
      { id: "ground", type: "background", paint: { "background-color": colours[theme] || "#ddd" } },
      ...relief,
      {
        id: "numbers",
        type: "symbol",
        source: "numbers",
        layout: { "text-field": "1", "symbol-z-offset": ["coalesce", ["get", "render_height"], 0] },
      },
      ...shown.map((layer) =>
        layer.isLive
          ? {
              id: "riki-custom-layer-" + layer.id.toLowerCase(),
              type: "circle",
              source: "riki-custom-" + layer.id.toLowerCase(),
              paint: { "circle-radius": 8 },
            }
          : layer.net
            ? {
                id: "riki-" + layer.id.toLowerCase(),
                type: "raster",
                source: "riki-net-" + layer.id.toLowerCase(),
                layout: {},
                paint: {},
              }
            : { id: "riki-" + layer.id.toLowerCase(), type: "background", paint: { "background-opacity": 0 } },
      ),
    ],
  };
}

function setShown(each, query, layers, isOn) {
  const style = each.styles.find((one) => one.id === query.get("styleID")) || each.styles[0];
  const hidden = new Set(style.arrangement?.hidden || []);
  layers.forEach((layer) => {
    layer.isEnabled = isOn;
    if (isOn) hidden.delete(layer.id);
    else hidden.add(layer.id);
  });
  style.arrangement = { ...style.arrangement, hidden: [...hidden] };
}

// 50: as `PeerWebMapSwitches.switches` reads the map and Settings › Map.
function switches(each) {
  const grouped = each.groupsLayersByOrigin === true;
  return {
    picker: each.hiddenFromPicker !== true,
    carPlay: !(each.hiddenFromCarPlay ?? each.hiddenFromPicker === true),
    legend: each.hidesLegend !== true,
    world: each.hidesWorldAround !== true,
    droppedPoint: each.hidesDroppedPoint !== true,
    legendEverywhere: phone.legendEverywhere,
    worldEverywhere: true,
    hasNothingToDraw: each.layers.length === 0,
    ownsSettings: phone.ownsSettings,
    groupsByOrigin: grouped,
    groupingOffered: grouped || each.mixedSources === true,
    groupingReorders: each.mixedSources === true && !grouped,
    stylesDisagree: each.stylesDisagree === true,
    differsFromDefault: each.differsFromDefault === true,
    layersWithoutStyle: each.layers.filter((layer) => !each.styles.some((style) => style.name === layer.name)).length,
    removedStyles: each.removedStyles ?? 0,
    editedStyles: each.editedStyles ?? [],
    deletion: deletionOf(each),
    lock: lockOf(each),
    iCloud: cloudRow(each),
  };
}

// 408: the phone's iCloud as `/__test/icloud` sets it; a phone that was not told has none.
function cloudRow(each) {
  const cloud = phone.cloud;
  if (!cloud) return undefined;
  if (cloud.shared) return { title: "iCloud", detail: "A shared map is always in iCloud", value: "On" };
  if (cloud.mapsOff) {
    return { title: "On this device only", detail: "Switch Maps on under iCloud to carry this one" };
  }
  const isOn = !cloud.keptMaps.has(each.id);
  const detail = isOn ? "On your other devices too. Off removes it from them" : "On this device only";
  return { title: "Carried by iCloud", detail, isOn };
}

// 408: as `PeerWebLayerOptions.dataSyncSection` lists a store's switch.
function dataSyncSection(layer) {
  const cloud = phone.cloud;
  if (!cloud) return [];
  const isOn = !cloud.dataOff && !cloud.keptLayers.has(layer.id);
  return [
    {
      kind: "switch",
      title: "iCloud",
      footnote: cloud.dataOff ? "Map data is not one of the parts iCloud carries yet." : "",
      key: "dataSync",
      label: "Sync its data with iCloud",
      detail: "3 MB on this device, not in iCloud yet",
      isLocked: cloud.dataOff || undefined,
      layerScoped: true,
      isOn,
      part: "data",
    },
  ];
}

// 408: the two switches as `PeerWebEditRoute` takes them, refused where the phone offers none.
function editCloud(each, query, response) {
  const key = query.has("dataSync") ? "dataSync" : "iCloud";
  const layer = query.get("layer");
  const offered = key === "dataSync" ? !phone.cloud?.dataOff && !!phone.cloud : cloudRow(each)?.isOn !== undefined;
  if (!offered) return send(response, 409, "Edit map offers no such switch");
  const kept = key === "dataSync" ? phone.cloud.keptLayers : phone.cloud.keptMaps;
  if (query.get(key) === "1") kept.delete(layer ?? each.id);
  else kept.add(layer ?? each.id);
  phone.cloud.edits.push(Object.fromEntries(query));
  return json(response, portable(each));
}

// 118: Face ID as the test sets it: yes or no, after a wait, or no passcode.
const face = () => (phone.face ??= { answers: true, asks: 0, wait: 0, hasPasscode: true });

// 323: a shared map's Changes, newest first, as `PeerWebHistory.Listing` writes them.
function historyOf(each) {
  const now = Math.floor(Date.now() / 1000);
  phone.histories ??= {};
  return (phone.histories[each.id] ??= [
    { id: "C3000000-0000-4000-8000-000000000003", at: now - 600, author: "Rita", lines: ["Added the layer Huts"] },
    {
      id: "C2000000-0000-4000-8000-000000000002",
      at: now - 7200,
      author: null,
      lines: ["Renamed the map", "High Tatras"],
    },
    { id: "C1000000-0000-4000-8000-000000000001", at: now - 172_800, author: "Rita", lines: ["Made the map"] },
  ]);
}

function historyListing(each) {
  const shared = phone.shares[each.id] != null;
  const role = phone.shares[each.id]?.role ?? "owner";
  if (!shared || role === "reader") return { isShown: false, rows: [] };
  const rows = historyOf(each);
  return { isShown: true, rows: rows.map((row, index) => ({ ...row, canRestore: index + 1 < rows.length })) };
}

// 323: as `PeerWebHistory` and `PeerWebSharing`: Face ID first, 403 when nobody confirms.
async function historyRestore(each, query, response) {
  const listing = historyListing(each);
  if (!listing.isShown) return send(response, 403, "This map is shared with this phone to look at, not to change");
  const found = listing.rows.find((row) => row.id === query.get("restore"));
  if (!found) return send(response, 404, "That change is no longer in the history");
  if (!found.canRestore) return send(response, 409, "The oldest change has no earlier map to go back to");
  if (!face().hasPasscode) return send(response, 409, "Set a passcode in the phone's Settings first");
  face().asks += 1;
  if (face().wait) await new Promise((done) => setTimeout(done, face().wait));
  if (!face().answers) return send(response, 403, "Not confirmed on the phone: answer Face ID or the passcode there");
  historyOf(each).unshift({
    id: randomUUID().toUpperCase(),
    at: Math.floor(Date.now() / 1000),
    author: null,
    lines: [`Undid: ${found.lines[0]}`],
  });
  each.revision += 1;
  return json(response, historyListing(each));
}

// 118: as `PeerWebLock.offered`: only the owner of a shared map may move it.
function lockOf(each) {
  const mayChange = phone.ownsSettings && face().hasPasscode;
  return {
    isOn: each.locked === true,
    mayChange,
    brand: "Face ID",
    note: "Asks for Face ID or the passcode before it is shown or edited",
    sharedNote: phone.shares[each.id]
      ? phone.ownsSettings
        ? "Everyone the map is shared with is asked too, on their own device."
        : "The map's owner locked it for everyone it is shared with."
      : null,
  };
}

// 118: as `PeerWebLock.refusal`: asked only when the lock would change.
async function lockChange(each, query, response) {
  const on = query.get("lock");
  if (on !== "1" && on !== "0") return send(response, 400, "");
  if (!phone.ownsSettings) return send(response, 403, "This map is shared with this phone to look at, not to change");
  if ((on === "1") !== (each.locked === true)) {
    if (!face().hasPasscode) return send(response, 409, "Set a passcode in the phone's Settings first");
    face().asks += 1;
    if (face().wait) await new Promise((done) => setTimeout(done, face().wait));
    if (!face().answers) {
      return send(response, 403, "Not confirmed on the phone: answer Face ID or the passcode there");
    }
    each.locked = on === "1" ? true : undefined;
    each.revision += 1;
  }
  return json(response, portable(each));
}

// 62: as `PeerWebDeleteMap.offered`: the last map stays, a locked one waits for Face ID.
function deletionOf(each) {
  if (phone.maps.length < 2 || each.locked) return undefined;
  return phone.ownsSettings ? "onlyYou" : "yourList";
}

// 325: as `PeerWebCredits.listing` reads `MapDefinition.contributors`: each holder once, top layer first.
// The mock's layers are already the card's, top first.
function creditsOf(each) {
  const plain = ({ heading, work, license, licenseURL, sourceURL, changes }) => ({
    heading,
    work,
    license,
    licenseURL,
    sourceURL,
    changes,
  });
  const layers = each.layers
    .filter((layer) => (layer.credits ?? []).length > 0)
    .map((layer) => ({ layer: layer.id, name: layer.name, credits: layer.credits.map(plain) }));
  const seen = new Set();
  const contributors = layers
    .flatMap((layer) => layer.credits)
    .filter((credit) => !seen.has(credit.heading) && seen.add(credit.heading));
  return { contributors, layers };
}

// 119: as `PeerWebFromMaps.listing`: unlocked maps only; what this map draws is blocked.
const ALREADY = "Already in this map";

function otherLayers(each) {
  const groups = phone.maps
    .filter((one) => one.id !== each.id && !one.locked)
    .map((one) => ({
      map: one.id,
      name: one.name,
      symbol: one.symbol ?? "map",
      iconTintHex: one.iconTintHex ?? null,
      rows: [...one.layers].reverse().map((layer) => ({
        layer: layer.id,
        title: layer.name,
        subtitle: layer.kind,
        symbol: layer.symbol,
        blocked: each.layers.some((mine) => mine.name === layer.name) ? ALREADY : null,
      })),
    }));
  return { groups: groups.filter((group) => group.rows.some((row) => !row.blocked)) };
}

const AVAILABILITY = {
  picker: "hiddenFromPicker",
  carPlay: "hiddenFromCarPlay",
  legend: "hidesLegend",
  world: "hidesWorldAround",
  droppedPoint: "hidesDroppedPoint",
};

// 50: as `PeerWebEdit+Arrange` makes it; null for a query that is none of these.
function arranged(each, query) {
  if (query.has("layer")) return null;
  if (query.has("styleOrder")) {
    const asked = query.get("styleOrder").split(",");
    const placed = asked.map((id) => each.styles.find((one) => one.id === id));
    if (placed.includes(undefined) || new Set(asked).size !== each.styles.length) {
      return [404, "This change does not fit the map"];
    }
    each.styles = placed;
    return [];
  }
  if (query.has("resetStyle")) {
    // 53: as `PeerWebArrange` resets a style's adjustments.
    const style = query.get("resetStyle");
    if (!each.styles.some((one) => one.id === style)) return [404, "This change does not fit the map"];
    each.editedStyles = (each.editedStyles ?? []).filter((id) => id !== style);
    return [];
  }
  const action = query.get("arrange");
  if (action === "unite") each.stylesDisagree = false;
  else if (action === "reset") Object.assign(each, { differsFromDefault: false, stylesDisagree: false });
  else if (action === "restoreStyles") {
    if (each.removedStyles)
      each.styles.push({ id: randomUUID().toUpperCase(), name: "Classic", arrangement: { hidden: [] } });
    each.removedStyles = 0;
  } else if (action === "stylePerLayer") {
    const lacking = each.layers.filter((layer) => !each.styles.some((style) => style.name === layer.name));
    if (!lacking.length) return [409, "Every layer has a style of its own already"];
    each.styles.push(
      ...lacking.map((layer) => ({
        id: randomUUID().toUpperCase(),
        name: layer.name,
        arrangement: { hidden: each.layers.filter((other) => other !== layer).map((other) => other.id) },
      })),
    );
    each.styles.sort((one, other) => one.name.localeCompare(other.name));
  } else if (action != null) return [400, ""];
  if (action != null) return [];
  if (query.has("groupByOrigin")) {
    each.groupsLayersByOrigin = query.get("groupByOrigin") === "1" ? true : undefined;
    if (each.groupsLayersByOrigin) each.layers.reverse();
    return [];
  }
  const key = Object.keys(AVAILABILITY).find((one) => query.has(one));
  if (!key) return null;
  if (["legend", "world", "droppedPoint"].includes(key) && !phone.ownsSettings) {
    return [403, "This map is shared with this phone to look at, not to change"];
  }
  const shown = query.get(key) === "1";
  each[AVAILABILITY[key]] = key === "carPlay" ? !shown : shown ? undefined : true;
  return [];
}

// 377 As `PeerWebUndoSteps`: each browser's edits of each map, ten back, in memory.
const UNDO_DEPTH = 10;
const OUTSIDE_THE_MAP = [
  "addPackages",
  "addAvalanche",
  "address",
  "header",
  "removeHeader",
  "route",
  "take",
  "roadShields",
];
const stepsOf = (request, map) => {
  phone.undoSteps ??= new Map();
  const key = `${map.id} ${request.headers.authorization}`;
  if (!phone.undoSteps.has(key)) phone.undoSteps.set(key, { undo: [], redo: [] });
  return phone.undoSteps.get(key);
};
const asLeft = (map) => JSON.stringify({ ...map, revision: 0 });

function rememberEdit(request, before, each, query) {
  const steps = stepsOf(request, each);
  if (OUTSIDE_THE_MAP.some((key) => query.has(key)) || query.get("arrange") === "restoreStyles") {
    steps.undo = [];
    steps.redo = [];
    return;
  }
  if (asLeft(before) === asLeft(each)) return;
  steps.redo = [];
  steps.undo = [...steps.undo, { before, after: structuredClone(each) }].slice(-UNDO_DEPTH);
}

function undoRoute(each, method, request, url, response) {
  if (phone.withoutUndo) return send(response, method === "POST" ? 405 : 404, "");
  if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
  if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
  const steps = stepsOf(request, each);
  if (method !== "POST") {
    const none = each.locked === true;
    return json(response, { undo: none ? 0 : steps.undo.length, redo: none ? 0 : steps.redo.length });
  }
  if (each.locked) return send(response, 403, "This map is locked on the phone");
  const redo = url.searchParams.get("redo") === "1";
  const step = (redo ? steps.redo : steps.undo).pop();
  if (!step) return send(response, 404, "Nothing to undo");
  if (asLeft(each) !== asLeft(redo ? step.before : step.after)) {
    steps.undo = [];
    steps.redo = [];
    return send(response, 412, "The map has been changed since, so nothing was undone");
  }
  const revision = each.revision + 1;
  for (const key of Object.keys(each)) delete each[key];
  Object.assign(each, structuredClone(redo ? step.after : step.before), { revision });
  (redo ? steps.undo : steps.redo).push(step);
  return json(response, portable(each));
}

function edit(each, query, response) {
  if (query.has("dataSync") || query.has("iCloud")) return editCloud(each, query, response);
  const refused = arranged(each, query);
  if (refused?.length) return send(response, refused[0], refused[1]);
  if (refused) {
    each.revision += 1;
    return json(response, portable(each));
  }
  const adjust = (change) =>
    each.styles.forEach((style) => {
      style.adjustments = change({ ...style.adjustments });
    });
  const looked = query.has("layer") && LAYER_LOOKS.find((key) => query.has(key));
  const featured = query.has("layer") && FEATURE_KEYS.find((key) => query.has(key));
  const marked = query.has("layer") && MARK_KEYS.find((key) => query.has(key));
  const asking = query.has("layer") && QUESTION_KEYS.find((key) => query.has(key));
  const networked = query.has("layer") && NETWORK_KEYS.find((key) => query.has(key));
  const answered = query.has("layer") && API_ANSWER_KEYS.find((key) => query.has(key));
  const placing = query.has("layer") && PLACE_KEYS.find((key) => query.has(key));
  if (placing) {
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    if (!editPlace(layer, query, placing)) return send(response, 409, "This change does not fit the map");
  } else if (query.has("layer") && query.has("details")) {
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    if (!layer?.layout) return send(response, 409, "This change does not fit the map");
    const made = editLayout(layer, query);
    if (Array.isArray(made)) return send(response, made[0], made[1]);
    if (!made) return send(response, 409, "The layout changed on the phone; it is shown again as it is now");
  } else if (query.has("layer") && (query.has("serverTake") || query.has("serverKeep"))) {
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    if (!answerServerLook(layer || {}, query)) return send(response, 409, "This change does not fit the map");
  } else if (isLinkEdit(query)) {
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    if (!layer?.linkable) return send(response, 404, "This change does not fit the map");
    if (!editLinks(layer, each, query)) return send(response, 409, "This change does not fit the map");
  } else if (marked) {
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    if (!layer?.drawn && !layer?.esri) return send(response, 404, "This change does not fit the map");
    if (!editMarks(layer, query, marked)) return send(response, 409, "This change does not fit the map");
  } else if (featured) {
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    if (!layer?.drawn && !layer?.esri) return send(response, 404, "This change does not fit the map");
    editFeatures(layer, query, featured);
  } else if (query.has("layer") && query.has("savedFolder")) {
    const refusal = tickSavedFolder(
      each.layers.find((one) => one.id === query.get("layer")),
      query,
    );
    if (refusal) return send(response, ...refusal);
  } else if (query.has("layer") && [...query.keys()].some((key) => AVALANCHE_ADDRESS.test(key))) {
    const key = [...query.keys()].find((each) => AVALANCHE_ADDRESS.test(each));
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    const refusal = editAvalancheAddress(layer, key, query.get(key));
    if (refusal) return send(response, ...refusal);
  } else if (query.has("layer") && query.has("avalancheContinent")) {
    const refusal = tickContinent(
      each.layers.find((one) => one.id === query.get("layer")),
      query,
    );
    if (refusal) return send(response, ...refusal);
  } else if (answered) {
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    if (!layer?.apiPoints) return send(response, 409, "This change does not fit the map");
    if (!editApiAnswer(layer, query, answered)) return send(response, 409, "This change does not fit the map");
    phone.apiAnswerEdits.push(Object.fromEntries(query));
  } else if (networked) {
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    if (!layer?.net) return send(response, 404, "This change does not fit the map");
    const refused = editKeys(layer, query, networked);
    if (refused) return send(response, 409, refused);
    editNetwork(layer, query, networked);
  } else if (asking) {
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    if (!layer?.esri) return send(response, 404, "This change does not fit the map");
    if (asking === "answersFromServer") layer.answersFromServer = query.get(asking) === "1";
    else layer.identifyRequest = query.get(asking).trim() || undefined;
  } else if (looked) {
    // 2962: as `PeerWebEdit.LayerLook` writes it onto the layer.
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    if (!layer) return send(response, 404, "This change does not fit the map");
    const value = query.get(looked);
    if (looked === "appearance") layer.appearance = value === "automatic" ? undefined : value;
    if (looked === "tint") layer.tintHex = value ? value.toUpperCase() : undefined;
    if (looked === "symbol") {
      if (!offersSymbol(layer, value.trim())) return send(response, 404, "Edit map offers no such icon");
      layer.symbol = value.trim();
    }
    if (looked === "iconTint" || looked === "iconInk") {
      if (value.trim() && !/^#[0-9a-f]{6}$/i.test(value.trim())) return send(response, 409, "Not a colour");
      layer[looked === "iconTint" ? "iconTintHex" : "iconInkHex"] = value.trim().toUpperCase() || undefined;
    }
    if (looked === "routeIcons") layer.hidesRouteIcons = value === "1" ? undefined : true;
    if (looked === "labelLanguage") layer.labelLanguage = value || undefined;
    if (looked === "zooms") layer.shownZooms = value === "0-22" ? undefined : value || undefined;
    if (looked === "countries") {
      const codes = shownInOf(value);
      if (codes === null) return send(response, 409, "This change does not fit the map");
      layer.shownIn = codes;
    }
  } else if (query.has("layer") && (query.has("name") || query.has("opacity"))) {
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    if (!layer) return send(response, 404, "This change does not fit the map");
    if (query.has("name")) layer.name = query.get("name");
    else layer.opacity = Math.min(1, Math.max(0, Number(query.get("opacity"))));
  } else if (query.has("layer") && query.has("shown")) {
    const layer = each.layers.find((one) => one.id === query.get("layer"));
    if (!layer) return send(response, 404, "This change does not fit the map");
    setShown(each, query, [layer], query.get("shown") === "1");
  } else if (query.has("shownAll")) {
    // 3083: as `MapDefinition.setListedLayers` writes it, into the browser's style.
    setShown(each, query, each.layers, query.get("shownAll") === "1");
  } else if (query.has("order")) {
    const asked = query.get("order").split(",");
    const placed = asked.map((id) => each.layers.find((one) => one.id === id));
    if (placed.includes(undefined) || new Set(asked).size !== each.layers.length) {
      return send(response, 409, "These are not the map's layers");
    }
    each.layers = placed;
  } else if (query.has("removeStyle")) {
    if (!each.styles.some((one) => one.id === query.get("removeStyle"))) {
      return send(response, 404, "This change does not fit the map");
    }
    if (each.styles.length < 2) return send(response, 409, "A map keeps one style");
    each.styles = each.styles.filter((one) => one.id !== query.get("removeStyle"));
  } else if (query.has("kindFamily")) {
    // 2960: as `MapDefinition.show` writes it, into every style.
    if (query.get("kindFamily") !== "ski" || !SKI_KINDS.some(([id]) => id === query.get("kind"))) {
      return send(response, 400, "");
    }
    adjust((made) => {
      const hidden = new Set(made.hiddenSkiKinds || []);
      if (query.get("shown") === "1") hidden.delete(query.get("kind"));
      else hidden.add(query.get("kind"));
      return { ...made, hiddenSkiKinds: hidden.size ? [...hidden].sort() : undefined };
    });
  } else if (query.has("roadShields")) {
    if (!["country", "classic"].includes(query.get("roadShields"))) return send(response, 400, "");
    phone.roadShields = query.get("roadShields");
  } else if (query.has("roadSigns")) {
    adjust((made) => ({ ...made, hidesRoadSigns: query.get("roadSigns") === "1" ? undefined : true }));
  } else if (query.has("railMarks")) {
    adjust((made) => ({ ...made, hidesRailMarks: query.get("railMarks") === "1" ? undefined : true }));
  } else if (query.has("railVariant")) {
    const style = each.styles.find((one) => one.id === query.get("railStyle"));
    if (!style) return send(response, 404, "This change does not fit the map");
    style.adjustments = {
      ...style.adjustments,
      railVariant: query.get("railVariant") === "standard" ? undefined : query.get("railVariant"),
    };
  } else if (query.has("addPackages")) {
    // 2959: as `PeerWebEdit` adds them: what the map draws already is not added twice.
    const drawn = new Set(each.layers.map((layer) => layer.overlay));
    const asked = query.get("addPackages").split(",");
    const known = PACKAGES.filter((row) => row.overlay);
    if (!asked.every((overlay) => known.some((row) => row.overlay === overlay))) return send(response, 400, "");
    const adding = known.filter((row) => asked.includes(row.overlay) && !drawn.has(row.overlay));
    if (!adding.length) return send(response, 409, "This map draws these packages already");
    each.layers.push(
      ...adding.map((row) => ({
        id: randomUUID().toUpperCase(),
        name: row.name,
        kind: "Riki Maps package",
        symbol: row.symbol,
        isEnabled: true,
        overlay: row.overlay,
      })),
    );
  } else if (query.has("addAvalanche")) {
    const refusal = addAvalanche(each, query.get("addAvalanche"));
    if (refusal) return send(response, 409, refusal);
  } else if (query.has("removeLayer")) {
    const at = each.layers.findIndex((layer) => layer.id === query.get("removeLayer"));
    if (at < 0) return send(response, 404, "This change does not fit the map");
    each.layers.splice(at, 1);
  } else if (query.has("appearance")) {
    // 2958: as `PeerWebEdit` writes it: automatic is none.
    const picked = query.get("appearance");
    if (!["automatic", "light", "dark"].includes(picked)) return send(response, 400, "");
    each.appearance = picked === "automatic" ? undefined : picked;
  } else if (query.has("style") && query.has("language")) {
    // 51: a style's name in one language; blank takes the language away.
    const styled = each.styles.find((one) => one.id === query.get("style"));
    if (!styled) return send(response, 404, "No such style");
    const code = query.get("language");
    if (!["de", "sk"].includes(code)) return send(response, 404, "The app has no such language");
    const names = { ...(styled.nameTranslations || {}) };
    const text = (query.get("name") ?? "").trim();
    if (text) names[code] = text;
    else delete names[code];
    styled.nameTranslations = Object.keys(names).length ? names : undefined;
  } else if (query.has("style") && ["symbol", "iconTint", "note"].some((key) => query.has(key))) {
    // 51: as `PeerWebEdit` writes a style's own icon, its ground and its note.
    const styled = each.styles.find((one) => one.id === query.get("style"));
    if (!styled) return send(response, 404, "No such style");
    if (query.has("symbol")) {
      if (![styled.symbol, "map", "snowflake", "sun.max"].includes(query.get("symbol"))) {
        return send(response, 404, "The style page offers no such icon");
      }
      styled.symbol = query.get("symbol");
    } else if (query.has("iconTint")) {
      const hex = query.get("iconTint").trim().toUpperCase();
      if (hex && !/^#[0-9A-F]{6}$/.test(hex)) return send(response, 400, "");
      styled.iconTintHex = hex || null;
    } else {
      styled.notes = query.get("note").trim();
    }
  } else if (query.has("symbol")) {
    if (![each.symbol, "map", "mountain.2", "tent"].includes(query.get("symbol"))) {
      return send(response, 404, "Edit map offers no such icon");
    }
    each.symbol = query.get("symbol");
  } else if (query.has("iconTint")) {
    const hex = query.get("iconTint").trim().toUpperCase();
    if (hex && !/^#[0-9A-F]{6}$/.test(hex)) return send(response, 400, "");
    each.iconTintHex = hex || null;
  } else if (query.has("coverage")) {
    // 2957: as `PeerWebEdit` keeps it: the whole value, nothing said is not limited.
    const made = JSON.parse(query.get("coverage") || "null");
    const said =
      made &&
      (["world", "continents", "mountains", "countries", "regions"].some((key) => made[key] != null) || made.exclude);
    each.coverage = said ? made : undefined;
  } else if (query.has("start")) {
    // 2947: as `PeerWebEdit` reads it: none, your location, or a point in range.
    const kind = query.get("start");
    const [lat, lon] = ["lat", "lon"].map((key) => Number(query.get(key)));
    const inRange = query.get("lat") && query.get("lon") && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
    const named = { region: "region", country: "country" }[kind];
    if (named ? !query.get(named) : ["coordinates", "state", "city"].includes(kind) && !inRange) {
      return send(response, 409, "The map cannot open at that place");
    }
    if (!["none", "location", "coordinates", "region", "country", "state", "city"].includes(kind)) {
      return send(response, 400, "");
    }
    const zoom = query.get("zoom") ? Math.min(22, Math.max(0, Number(query.get("zoom")))) : undefined;
    const box = query.get("box") ? query.get("box").split(",").map(Number) : null;
    each.start =
      kind === "none"
        ? undefined
        : kind === "location"
          ? { kind }
          : named
            ? { kind, [named]: query.get(named) }
            : {
                kind,
                latitude: lat,
                longitude: lon,
                zoom,
                country: query.get("country") || undefined,
                name: query.get("name") || undefined,
                box: box && { minLon: box[0], minLat: box[1], maxLon: box[2], maxLat: box[3] },
              };
  } else if (query.has("minimumApp") || query.has("minimumBrowser")) {
    // 2946: as `PeerWebEdit` writes it: a typo refused, blanks dropped, nothing left is none.
    const typed = ["minimumApp", "minimumBrowser"].map((key) => (query.get(key) || "").trim());
    // 393: a page that does not name NakedEarth's leaves it as it was
    typed.push((query.get("minimumNakedEarth") ?? each.minimumVersion?.nakedEarth ?? "").trim());
    if (typed.some((text) => text && !/^\d+(\.\d+){0,2}$/.test(text))) {
      return send(response, 409, "Write up to three numbers joined by dots, like 0.18.0");
    }
    const kept = Object.fromEntries(
      [
        ["app", typed[0]],
        ["browser", typed[1]],
        ["nakedEarth", typed[2]],
      ].filter(([, text]) => text),
    );
    each.minimumVersion = Object.keys(kept).length ? kept : undefined;
  } else if (query.has("language")) {
    // 2919: as `PeerWebEdit` writes a translation: blank takes the language away.
    const code = query.get("language");
    if (!["de", "sk"].includes(code)) return send(response, 404, "The app has no such language");
    const part = query.has("name") ? "nameTranslations" : "noteTranslations";
    const texts = { ...(each[part] || {}) };
    const text = (query.get("name") ?? query.get("note") ?? "").trim();
    if (text) texts[code] = text;
    else delete texts[code];
    each[part] = Object.keys(texts).length ? texts : undefined;
  } else if (query.has("name") && !query.has("layer") && !query.has("style")) {
    if (!query.get("name").trim()) return send(response, 400, "A name cannot be blank");
    each.name = query.get("name");
  } else if (query.has("category")) {
    // 142: as `PeerWebEdit.category` takes it: the owner's word only, cleaned as `MapCategoryName` does, blank clears.
    if (!phone.ownsSettings) return send(response, 403, "This map is shared with this phone to look at, not to change");
    const category = query.get("category").replace(/\s+/g, " ").trim();
    if (category.length > 40) return send(response, 409, "A category is at most 40 characters");
    each.category = category || undefined;
  } else if (query.has("note")) {
    each.note = query.get("note");
  } else if (query.has("addStyle")) {
    each.styles.push({ id: randomUUID().toUpperCase(), name: query.get("addStyle"), arrangement: { hidden: [] } });
  } else if (query.has("style") && query.has("name")) {
    const named = each.styles.find((one) => one.id === query.get("style"));
    if (named) named.name = query.get("name");
  }
  each.revision += 1;
  json(response, portable(each));
}

const WORDS = {
  language: "en",
  words: {
    "layers.1": "1 layer",
    "layers.2": "2 layers",
    languages: "de,sk",
    "language.de": "German",
    "language.sk": "Slovak",
    mapSymbols: "map,mountain.2,tent",
    serverSymbols: "server.rack,globe,map",
    styleSymbols: "map,snowflake,sun.max",
    iconTints: "#F2B8B5,#B5D8F2",
    folderSymbols: FOLDER_SYMBOLS.join(","),
  },
};

// Read off `out/`, as the app reads its bundle; nothing outside it.
async function buildFile(name) {
  const file = path.normalize(path.join(BUILD, name));
  if (!file.startsWith(BUILD + path.sep)) return null;
  return readFile(file).catch(() => null);
}

// 30 every screen's address is the page, as `PeerWebViewer.isPage` answers it.
const isPage = (route) => route === "/" || route === "/index.html" || PAGE_SEGMENTS.includes(route.split("/")[1]);

async function answer(request, response) {
  const url = new URL(request.url, "http://localhost");
  const route = url.pathname;
  const method = request.method;

  if (route.startsWith("/__test/")) return testControl(route, url.searchParams, response);
  if (!phone.served) return send(response, 503, "This phone is not sharing maps");

  if (route === "/web/session" || route === "/web/session/ask") {
    const asking = route.endsWith("/ask");
    if (method !== (asking ? "POST" : "GET")) return send(response, 405, "");
    const { guest, isNew } = arrive(request);
    if (asking && guest.standing === "removed") guest.standing = "waiting";
    const headers = isNew ? { "Set-Cookie": COOKIE + "=" + guest.id + "; Path=/; HttpOnly; SameSite=Strict" } : {};
    return json(
      response,
      {
        standing: guest.standing,
        viewers: viewers(),
        device: phone.name,
        edits: true,
        direct: phone.direct === true,
        tileSizes: [256, 512],
        geoprocessing: true,
        builtInMaps: true,
      },
      headers,
    );
  }
  // 31 the edit link goes to the page's unlock address, as `editRedirect` does.
  const linked = route.startsWith("/e/") ? typed(decodeURIComponent(route.slice(3))) : "";
  if (method === "GET" && linked) {
    response.writeHead(302, { Location: "/unlock/" + linked, "Cache-Control": "no-store" });
    return response.end();
  }
  if (method === "GET" && isPage(route)) return send(response, 200, await buildFile("index.html"), TYPES[".html"]);
  if (route === "/favicon.ico") return send(response, 204, "");
  if (route.startsWith("/web/symbols/")) return send(response, 200, PIXEL, "image/png");
  if (route.startsWith("/riki/v1/relay/mock/")) return send(response, 200, PIXEL, "image/png");
  if (serveReal(route, request, response, REAL_ROOT)) return;
  if (route === "/web/edit-check") {
    if (method !== "POST") return send(response, 405, "");
    if (!opensEditing(request)) return send(response, 403, "This browser may not change maps");
    const token = "mock." + randomUUID();
    phone.tokens.add(token);
    return json(response, { token, expiresIn: 43200 });
  }
  if (route === "/web/words") {
    const spoken = { ...WORDS, words: { ...WORDS.words, languages: phone.languages.join(",") } };
    return send(response, 200, JSON.stringify(spoken), TYPES[".json"]);
  }
  if (route.startsWith(FILES_PREFIX)) {
    const file = await buildFile(decodeURIComponent(route.slice(FILES_PREFIX.length)));
    if (!file) return send(response, 404, "");
    return send(response, 200, file, TYPES[path.extname(route)] ?? "application/octet-stream");
  }
  if (refuses(request)) return send(response, 403, "This phone has not let this browser in");
  // 92: the QR code the phone scans to let this browser edit, as `PeerWebPairing` answers.
  if (route === "/web/pair" && method === "POST") {
    const id = randomBytes(16).toString("hex");
    phone.pairs.set(id, "waiting");
    return json(response, { id, code: id.slice(0, 4).toUpperCase(), expiresIn: 300 });
  }
  if (route.startsWith("/web/pair/")) {
    const id = route.slice("/web/pair/".length).replace(/\.png$/, "");
    const state = phone.pairs.get(id);
    if (!state) return send(response, 410, "This code ran out; ask for a new one");
    if (route.endsWith(".png")) return send(response, 200, PIXEL, "image/png");
    if (state === "waiting") return send(response, 202, JSON.stringify({ waiting: true }), TYPES[".json"]);
    phone.pairs.delete(id);
    if (state === "refused") return send(response, 403, "The phone did not let this browser edit");
    const token = "mock." + randomUUID();
    phone.tokens.add(token);
    return json(response, { token, expiresIn: 43200 });
  }
  if (route.startsWith("/web/icons/") && /^\/web\/icons\/[a-z]{2}\.ts\./.test(route)) {
    // 69: a road sign is cut from its sheet, as `PeerWebIcons` answers.
    response.writeHead(200, { "Content-Type": "image/png" });
    return response.end(Buffer.from(SIGN_PNG, "base64"));
  }
  if (route.startsWith("/web/icons/")) return send(response, 404, "");

  const parts = route.split("/").filter(Boolean);
  if (parts[0] !== "riki" || parts[1] !== "v1") return send(response, 404, "");
  if (parts[2] === "device" && parts.length === 3) return json(response, catalog());
  if (parts[2] === "built-in-maps" && parts.length === 3) {
    // 413: as `PeerWebNewMap.builtInAnswer` lists them.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    return json(response, BUILT_IN_MAPS);
  }
  if (parts[2] === "new-map" && parts.length === 3) {
    // 2978: as `PeerWebNewMap` answers: a name makes a blank map, a body is read as a .mapson.
    if (method !== "POST") return send(response, 405, "");
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    let name = (url.searchParams.get("name") || "").trim();
    const builtIn = url.searchParams.get("builtIn");
    if (builtIn !== null) {
      name = BUILT_IN_MAPS.find((each) => each.id === builtIn)?.name;
      if (!name) return send(response, 404, "No such built-in map");
    } else if (chunks.length) {
      try {
        name = JSON.parse(Buffer.concat(chunks).toString()).name;
      } catch {
        name = "";
      }
      if (!name) return send(response, 409, "That file is not a Riki Maps map.");
    }
    if (!name) return send(response, 400, "");
    const id = randomUUID().toUpperCase();
    phone.maps.push({
      id,
      name,
      symbol: "map",
      iconTintHex: null,
      revision: 1,
      note: "",
      layers: [],
      styles: [{ id: randomUUID().toUpperCase(), name: "Style", arrangement: { hidden: [] } }],
    });
    return json(response, { id });
  }
  if (parts[2] === "shelf" && parts.length === 3) {
    // 52: as `PeerWebShelf` answers: the list arranged, then the listing again.
    if (method !== "POST") return send(response, 405, "");
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (!shelve(url.searchParams)) return send(response, 400, "");
    return json(response, catalog());
  }
  if (parts[2] === "coverage-places" && parts.length === 3) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    return json(response, COVERAGE_PLACES);
  }
  if (parts[2] === "read-api" && parts.length === 3) {
    // 3003: as `PeerWebAPI.read` answers: the vehicles list guessed, or read as the page picked.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const read = apiRead(url.searchParams, request.headers["x-riki-cookie"]);
    return read ? json(response, read) : send(response, 409, "That is not an address this app can ask.");
  }
  if (parts[2] === "read-address" && parts.length === 3) {
    // 2967: as `PeerWebServices.reading`: an Esri WMS façade lists its layers; the rest is added as it is.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const address = url.searchParams.get("address") || "";
    // 241: the WMS and WMTS rows name the kind, so any service address is read as one
    const asked = url.searchParams.get("kind");
    if (!asked && !/\/WMSServer(\?|$)/i.test(address)) return json(response, { kind: "direct", rows: [] });
    if (address.includes("silent")) return send(response, 409, "That WMS did not say what it publishes.");
    return json(response, WMS_READING);
  }
  if (parts[2] === "read-gp" && parts.length === 3) {
    // 412: as `PeerWebGeoprocessing.readAnswer`.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const address = url.searchParams.get("address") || "";
    if (address.includes("silent")) return send(response, 409, "That GPServer did not say what tasks it publishes.");
    return json(response, GP_LISTING);
  }
  if (parts[2] === "look-address" && parts.length === 3) {
    // 241: as `PeerWebAddressFile.look`: a .pmtiles streams, an .mbtiles does not.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const address = url.searchParams.get("address") || "";
    const kind = /\.pmtiles$/i.test(address) ? "pmtiles" : /\.mbtiles$/i.test(address) ? "mbtiles" : null;
    if (!kind) return send(response, 409, "That address did not answer with a file.");
    return json(response, { kind, bytes: 84000000, streams: kind === "pmtiles" });
  }
  if (parts[2] === "servson" && parts.length === 3) {
    // 2997: as `PeerWebServson` writes them, keys left on the phone.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    // 27: a server's page asks for that server alone
    const one = url.searchParams.get("server");
    const servers = one ? SERVERS.filter((server) => server.id === one) : SERVERS;
    if (one && !servers.length) return send(response, 404, "");
    const name = one ? servers[0].name : "Servers";
    return send(
      response,
      200,
      JSON.stringify({
        _schemaVersion: 1,
        includesCredentials: false,
        servers: servers.map((server) => ({ name: server.name })),
      }),
      "application/json",
      { "Content-Disposition": `attachment; filename="${name}.servson"` },
    );
  }
  if (parts[2] === "import-servers" && parts.length === 3) {
    // 2997: only servers the phone lacks join; a file of none is refused.
    if (method !== "POST") return send(response, 405, "");
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    let servers;
    try {
      servers = JSON.parse(Buffer.concat(chunks).toString()).servers;
    } catch {
      servers = null;
    }
    if (!Array.isArray(servers)) return send(response, 409, "That file holds no Riki Maps servers.");
    for (const server of servers) {
      if (SERVERS.some((held) => held.name === server.name)) continue;
      phone.importedServers.push({ id: randomUUID().toUpperCase(), name: server.name, line: "Tiles", rows: [] });
    }
    return json(response, listedServers());
  }
  if (parts[2] === "add-server" && parts.length === 3) {
    // 2996: as `PeerWebAddServer` answers: read first, then saved and listed with the rest.
    if (method !== "POST") return send(response, 405, "");
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const address = url.searchParams.get("address") || "";
    if (address.includes("silent")) return send(response, 409, "Server replied 404");
    const kind = url.searchParams.get("kind");
    if (!SERVER_KIND_LINES[kind]) return send(response, 400, "");
    const id = randomUUID().toUpperCase();
    const name = url.searchParams.get("name") || new URL(address).host;
    const ogc = kind === "wmts" || kind === "wms";
    if (kind === "api") {
      // 188: one endpoint, the address itself, named by its path's last part.
      const named = new URL(address).pathname.split("/").filter(Boolean).pop()?.split(".")[0] || name;
      phone.addedServers.push({
        id,
        name,
        line: `${new URL(address).host} · API`,
        kind: "API",
        kindID: "api",
        address,
        takesLayers: true,
        rows: [
          {
            kind: "layer",
            title: named,
            subtitle: "Points",
            depth: 0,
            endpoint: address,
            pick: { server: id, layer: "" },
          },
        ],
      });
      return json(response, listedServers());
    }
    phone.addedServers.push({
      id,
      name,
      line: SERVER_KIND_LINES[kind],
      rows: [
        {
          kind: "layer",
          title: ogc ? "National map" : "Geology",
          subtitle: ogc ? kind.toUpperCase() : "Areas",
          depth: 0,
          pick: { server: id, layer: ogc ? "pixelkarte" : "0" },
        },
      ],
    });
    return json(response, listedServers());
  }
  if (parts[2] === "servers" && parts.length === 5) {
    // 183: as `PeerWebServerEdit` answers: the servers as they now are, a duplicate naming its copy.
    if (method !== "POST") return send(response, 405, "");
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const server = heldServers().find((each) => each.id === parts[3]);
    if (!server) return send(response, 404, "");
    if (parts[4] === "edit") {
      const change = { ...phone.serverEdits.get(server.id) };
      const name = (url.searchParams.get("name") ?? "").trim();
      if (name) change.name = name;
      if (url.searchParams.get("symbol")) change.symbol = url.searchParams.get("symbol");
      if (url.searchParams.has("tint")) change.iconTintHex = url.searchParams.get("tint") || undefined;
      // 406: as `PeerWebServerEditRules.changed`: a blank holder takes the credit away
      if (url.searchParams.has("credit")) {
        const credit = JSON.parse(url.searchParams.get("credit"));
        change.credit = credit.holder.trim() ? credit : undefined;
      }
      if (url.searchParams.has("carried")) change.iCloud = url.searchParams.get("carried") === "1" ? "on" : "off";
      phone.serverEdits.set(server.id, change);
      return json(response, listedServers());
    }
    if (parts[4] === "duplicate") {
      const id = randomUUID().toUpperCase();
      phone.addedServers.push({ ...server, id, name: `${server.name} copy` });
      return json(response, { ...listedServers(), opened: id });
    }
    if (parts[4] === "delete") {
      phone.goneServers.add(server.id);
      return json(response, listedServers());
    }
    if (parts[4] === "form") {
      // 187: as `PeerWebServerForm`: a new address is read first; values stay here, the page hears isSet.
      const address = (url.searchParams.get("address") ?? "").trim();
      if (address.includes("silent")) return send(response, 409, "Server replied 404");
      const kindID = url.searchParams.get("kind");
      if (!SERVER_KIND_TITLES[kindID]) return send(response, 409, "This kind of server cannot be taken");
      const was = new Map((server.headers ?? []).map((header) => [header.name.toLowerCase(), header.isSet]));
      const headers = JSON.parse(url.searchParams.get("headers") || "[]").map((header) => ({
        name: header.name,
        isSet: Boolean(header.value) || Boolean(was.get(header.name.toLowerCase())),
      }));
      const login = JSON.parse(url.searchParams.get("login") || "null");
      phone.serverEdits.set(server.id, {
        ...phone.serverEdits.get(server.id),
        address,
        kindID,
        kind: SERVER_KIND_TITLES[kindID],
        referrer: url.searchParams.get("referrer") || null,
        headers,
        login,
      });
      return json(response, listedServers());
    }
    if (parts[4] === "look") {
      // 294: `PeerWebServerLook.edited`: the layer's own settings only, kept on the server.
      const look = heldLook(server, url.searchParams.get("serverLayer"), url.searchParams.get("service"));
      if (!look) return send(response, 404, "");
      const [status, said] = editLook(look, url.searchParams);
      return status === 200 ? json(response, lookPage(look)) : send(response, status, said);
    }
    if (parts[4] === "add-layer") {
      // 188: as `PeerWebServerEdit.typedLayer`: an address on the server's own host, or an Esri number.
      const typed = url.searchParams.get("address") ?? "";
      const number = url.searchParams.get("number");
      const host = (address) => {
        try {
          return new URL(address).host;
        } catch {
          return null;
        }
      };
      if (number == null && host(typed) !== host(server.address ?? "")) {
        return send(response, 409, `The address has to be on ${host(server.address ?? "")}, as the server's is.`);
      }
      const layer = `byhand-${randomUUID()}`;
      const title = url.searchParams.get("name") || (number ?? typed.split("/").pop().split(".")[0]);
      const row = {
        kind: "layer",
        title,
        depth: 0,
        byHand: true,
        pick: { server: server.id, layer },
        ...(server.kindID === "api" ? { endpoint: typed, subtitle: "Points" } : {}),
      };
      phone.serverEdits.set(server.id, { ...phone.serverEdits.get(server.id), rows: [...server.rows, row] });
      return json(response, listedServers());
    }
    if (parts[4] === "remove-layer") {
      const layer = url.searchParams.get("layer");
      const rows = server.rows.filter((row) => !(row.byHand && row.pick?.layer === layer));
      phone.serverEdits.set(server.id, { ...phone.serverEdits.get(server.id), rows });
      return json(response, listedServers());
    }
    return send(response, 405, "");
  }
  if (parts[2] === "find-servers" && parts.length === 3) {
    // 189: as `PeerWebServerFind`: the page read for servers; a header's value never leaves the phone.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const page = url.searchParams.get("page") ?? "";
    if (!/^https?:\/\//.test(page)) return send(response, 409, "That is not a web address.");
    if (page.includes("empty")) return json(response, { page, found: [] });
    return json(response, {
      page,
      found: [
        {
          id: "https://gis.tuzvo.test/arcgis/rest/services/Hofm/MapServer/2",
          title: "Forest map",
          kind: "arcgis",
          kindTitle: "Esri",
          host: "gis.tuzvo.test",
          symbol: "globe",
          address: "https://gis.tuzvo.test/arcgis/rest/services/Hofm/MapServer",
          headerNames: ["X-Key"],
        },
        {
          id: "https://tiles.tuzvo.test/{z}/{x}/{y}.png",
          title: "Base",
          kind: "tiles",
          kindTitle: "Tiles",
          host: "tiles.tuzvo.test",
          symbol: "server.rack",
          address: "https://tiles.tuzvo.test/{z}/{x}/{y}.png",
          headerNames: [],
        },
      ],
    });
  }
  if (parts[2] === "server-preview" && parts.length === 3) {
    // 190: as `PeerWebServerPreview`: Read again's row, then each tile drawn by the phone with its keys.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const server = heldServers().find((each) => each.id === url.searchParams.get("server"));
    if (!server) return send(response, 404, "");
    if (url.searchParams.has("z")) {
      // 367: a take of features is drawn by the phone as shapes, and ground that holds none is a 404
      if (["live", "features"].includes(url.searchParams.get("take"))) {
        return Number(url.searchParams.get("z")) > 8
          ? send(response, 404, "")
          : send(response, 200, SHAPES, "image/svg+xml");
      }
      return send(response, 200, PIXEL, "image/png");
    }
    if ((server.address ?? "").includes("silent")) return json(response, { works: false, said: "Server replied 404" });
    if (server.kindID === "api") return json(response, { works: true, said: "Answered" });
    return json(response, {
      works: true,
      said: "256 px · PNG",
      picture: { z: 7, x: 70, y: 44, minZoom: 0, maxZoom: 17 },
    });
  }
  if (parts[2] === "server-look" && parts.length === 3) {
    // 294: as `PeerWebServerLook` answers: the layer's look as Edit layer lists it, made at the first ask.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const server = heldServers().find((each) => each.id === url.searchParams.get("server"));
    const look = server && heldLook(server, url.searchParams.get("layer"), url.searchParams.get("service"));
    return look ? json(response, lookPage(look)) : send(response, 404, "");
  }
  if (parts[2] === "server-look-details" && parts.length === 3) {
    // 309: as `PeerWebServerLookRoute` fills the look's layout from one of its API's points.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const server = heldServers().find((each) => each.id === url.searchParams.get("server"));
    const look = server && heldLook(server, url.searchParams.get("layer"), url.searchParams.get("service"));
    if (!look) return send(response, 404, "");
    const values = JSON.parse(url.searchParams.get("values") || "{}");
    phone.serverLookDetailsAsked.push({ ...Object.fromEntries(url.searchParams), values });
    return json(response, filledSheet(look, values));
  }
  if (parts[2] === "server-look-test" && parts.length === 3) {
    // 302: as `PeerWebServerLook` answers Test: the look's address asked with the host's values.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const server = heldServers().find((each) => each.id === url.searchParams.get("server"));
    const look = server && heldLook(server, url.searchParams.get("layer"), url.searchParams.get("service"));
    if (!look) return send(response, 404, "");
    phone.serverLookTests.push(Object.fromEntries(url.searchParams));
    return json(response, { reachable: true, said: "Answered" });
  }
  if (parts[2] === "server-layer" && parts.length === 3) {
    // 186: as `PeerWebServerLayer` answers: the phone's own page, an API layer's under its scope.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const server = heldServers().find((each) => each.id === url.searchParams.get("server"));
    const service = url.searchParams.get("service");
    const row = server?.rows.find(
      (each) =>
        each.pick && each.pick.layer === url.searchParams.get("layer") && (each.pick.service ?? null) === service,
    );
    if (!row) return send(response, 404, "");
    const page = {
      name: row.title,
      serverName: server.name,
      look: [],
      maps: [],
      footnote: "The map keeps this layer's service, so its other layers can be ticked later.",
    };
    if (server.kindID !== "api") return json(response, { ...page, zooms: "0–19", covers: "Slovakia" });
    return json(response, {
      ...page,
      address: row.endpoint,
      scope: {
        pill: `Server · ${server.name}`,
        banner: "You are editing the server's layer. No map of yours uses it yet.",
      },
      look: [
        { part: "markers", title: "Markers", detail: "Dot · One colour" },
        { part: "details", title: "Details" },
        { part: "questions", title: "Questions" },
      ],
      versionNote: `Saving makes version ${(phone.serverLooks.get(lookKey(server.id, url.searchParams.get("layer"), service))?.version ?? 0) + 1}. Maps that use this layer are asked whether to take it.`,
      footnote: "Add an API from Add layer › Servers, where its location key is picked.",
    });
  }
  if (parts[2] === "servers" && parts.length === 3) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    return json(response, listedServers());
  }
  if (parts[2] === "saved" && parts.length <= 6) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const state = savedState();
    if (state.gone) return send(response, 404, "");
    if (parts[3] === "export" && method === "GET") return savedExport(response, state, url);
    if (parts[3] === "import" && method === "POST") return savedImport(request, response, state, url);
    if (method === "POST") return savedEdit(request, response, state, parts.slice(3));
    if (parts[3] === "marks") return json(response, SAVED_MARKS, { "Cache-Control": "no-store" });
    const rows = state.empty ? [] : state.rows;
    if (parts.length === 3) {
      return send(
        response,
        200,
        JSON.stringify({
          folders: state.empty ? [] : state.editable ? state.folders.map(savedFolderTold) : state.folders,
          features: rows,
          total: state.total ?? rows.length,
          ...(state.editable ? { canEdit: true, files: true } : {}),
        }),
        "application/json",
        { "Cache-Control": "no-store" },
      );
    }
    const found = rows.find((one) => one.id === parts[3]);
    if (!found) return send(response, 404, "");
    return send(response, 200, JSON.stringify(savedShape(found)), "application/geo+json", {
      "Cache-Control": "no-store",
    });
  }
  if (parts[2] === "start-places" && parts.length === 3) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    phone.placeAsks.push(url.search);
    return json(response, startPlaces(url.searchParams.get("kind"), url.searchParams.get("q") || ""));
  }
  if (parts[2] === "location" && parts.length === 3) {
    return phone.location
      ? json(response, phone.location)
      : send(response, 404, "This phone does not share its location");
  }
  if (parts[2] === "folders" && parts[4] === "people" && parts.length === 5) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (!phone.maps.some((each) => each.stackID === parts[3])) return send(response, 404, "No such folder");
    if (method === "POST" && !askFolderPeople(parts[3], url.searchParams)) {
      return send(response, 403, "Your role on this map does not allow that");
    }
    return json(response, folderRoster(parts[3]));
  }
  if (parts[2] !== "maps") return send(response, 404, "");
  const each = phone.maps.find((one) => one.id === parts[3]);
  if (!each) return send(response, 404, "");
  if (method === "POST" && parts[4] === "download") {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const asked = phone.regions.downloadable.find((one) => one.id === url.searchParams.get("region"));
    if (!asked) return send(response, 404, "This map offers no such region to download");
    phone.regions.downloadable = phone.regions.downloadable.filter((one) => one !== asked);
    phone.regions.downloading.push(asked);
    return send(response, 202, "");
  }
  if (parts[4] === "regions" && parts.length === 5) {
    // 141: a drawn region carries what the map's packages hold of it here; one still to download carries none.
    const sized = (list) =>
      list.map(({ bytes, ...region }) => (phone.noSizes || bytes == null ? region : { ...region, bytes }));
    return json(response, { ...phone.regions, drawn: sized(phone.regions.drawn ?? []) });
  }
  if (parts[4] === "mapson" && parts.length === 5) {
    // 2961: as `PeerWebExport` answers: the file, named for any language, no keys.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const name = each.name + ".mapson";
    response.writeHead(200, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Content-Disposition":
        `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; ` +
        `filename*=UTF-8''${encodeURIComponent(name)}`,
    });
    return response.end(
      JSON.stringify({
        $schema: "https://skifahrer.github.io/schemas/mapson.json",
        name: each.name,
        stack: portable(each).stack,
      }),
    );
  }
  if (parts[4] === "assets") return assetsRoute(request, response, url, parts, each);
  if (method === "GET" && parts[4] === "search" && parts.length === 5) {
    // 129: any browser the phone let in, no edit password; a phone from before 3492 has no such answer.
    if (phone.searchMissing) return send(response, 404, "");
    phone.searchAsks.push({ ...Object.fromEntries(url.searchParams), bearer: Boolean(request.headers.authorization) });
    const answered = placesSearch(url.searchParams);
    return answered ? json(response, answered) : send(response, 400, "");
  }
  if (method === "GET" && parts[4] === "details" && parts.length === 5) {
    // 21: as `PeerWebDetails` answers: the layer's layout filled from the feature, or nothing.
    const values = JSON.parse(url.searchParams.get("values") || "{}");
    phone.detailsAsked.push({ layer: url.searchParams.get("layer"), values });
    if (phone.station && (url.searchParams.get("layer") || "").toUpperCase() === SEARCHED_TRAINS) {
      return json(response, stationSheet(SEARCHED_TRAINS, phone.station));
    }
    if ((url.searchParams.get("layer") || "").toUpperCase() === "6F1E2A10-0000-4000-8000-0000000000E1") {
      return json(response, trainSheet(values));
    }
    const laidOut = each.layers.find((one) => one.id === url.searchParams.get("layer") && one.layout);
    if (laidOut) return json(response, filledSheet(laidOut, values));
    if (!phone.laysOutDetails) {
      response.writeHead(204);
      return response.end();
    }
    return json(response, {
      title: `Hut ${values.Nazov}`,
      keys: ["Nazov", "Elevation"],
      sections: [
        {
          title: "About",
          blocks: [
            { kind: "rows", rows: [{ title: "Height", value: `${values.Elevation} m` }] },
            { kind: "text", title: "Note", text: "Closed in winter", warning: true },
          ],
        },
        { title: "Source", blocks: [{ kind: "allTags" }] },
      ],
    });
  }
  if (method === "GET" && parts[4] === "station-charts" && parts.length === 5) {
    // 345: any browser the phone let in; `PeerWebStationChartsRoute`
    phone.stationAsks.push(Object.fromEntries(url.searchParams));
    const said = stationChartsAnswer(url.searchParams, SEARCHED_TRAINS, phone.station);
    if (said.json) return json(response, said.json);
    if (!said.png) return send(response, said.status, said.text ?? "");
    response.writeHead(200, { "Content-Type": "image/png" });
    return response.end(said.png);
  }
  if (method === "GET" && parts[4] === "identify" && parts.length === 5) {
    // 3001: as `PeerWebIdentify` answers: every feature of the first layer whose server knows one.
    phone.identified.push(Object.fromEntries(url.searchParams));
    return json(response, {
      answers: phone.answersServers
        ? [
            { layer: "Geology", properties: { name: "Granite", age: "300 Ma" } },
            { layer: "Geology", properties: { name: "Gneiss" } },
          ]
        : [],
    });
  }
  if (parts[4] === "road-signs" && parts.length === 5) {
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    phone.signsAsked = [...(phone.signsAsked || []), Object.fromEntries(url.searchParams)];
    return json(response, roadSigns(url.searchParams));
  }
  if (method === "POST" && parts[4] === "send-layer-to-servers" && parts.length === 5) {
    // 4684: as `PeerWebSendLayerRules.answer` answers: the address read, kept, and its id said.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const layer = each.layers.find((one) => one.id === url.searchParams.get("layer"));
    if (!layer?.net) return send(response, 409, "This layer reaches no server.");
    const address = layer.address || "https://tiles.example/{z}/{x}/{y}.png";
    if (address.includes("silent")) return send(response, 409, "Server replied 404");
    if (heldServers().some((one) => one.address === address)) {
      return send(response, 409, "A saved server already reaches this address.");
    }
    phone.sentLayers = [...(phone.sentLayers ?? []), layer.id];
    const server = randomUUID().toUpperCase();
    phone.addedServers.push({
      id: server,
      name: new URL(address.replace(/\{[^}]*\}/g, "0")).host,
      line: SERVER_KIND_LINES.tiles,
      address,
      rows: [],
    });
    return json(response, { server });
  }
  if (parts[4] === "layer-test" && parts.length === 5) {
    // 60: as `PeerWebLayerKeys.test`: the address asked with the values the phone keeps.
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const layer = each.layers.find((one) => one.id === url.searchParams.get("layer"));
    if (!layer?.net) return send(response, 404, "");
    const keyed = Object.values(layer.keys || {}).some(Boolean);
    return json(
      response,
      keyed ? { reachable: true, said: "Tiles reachable · 256 px" } : { reachable: false, said: "Server replied 401" },
    );
  }
  if (parts[4] === "layer-options" && parts.length === 5) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    return json(response, layerOptions(each));
  }
  if (parts[4] === "packages" && parts.length === 5) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const listed = packagesAnswer(each, url.searchParams);
    if (!listed) return send(response, 409, "No avalanche bulletins are gathered for that continent");
    return json(response, listed);
  }
  if (parts[4] === "people" && parts.length === 5) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (each.locked) return send(response, 403, "This map is locked on the phone");
    if (method === "POST" && !askPeople(each.id, url.searchParams)) {
      return send(response, 403, "Your role on this map does not allow that");
    }
    return json(response, roster(each.id));
  }
  if (parts[4] === "history" && parts.length === 5) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (each.locked) return send(response, 403, "This map is locked on the phone");
    if (method === "POST") return historyRestore(each, url.searchParams, response);
    return json(response, historyListing(each));
  }
  if (parts[4] === "publish" && parts.length === 5 && (method === "GET" || method === "POST")) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const state = publishState();
    const ask = url.searchParams.get("ask");
    const cancel = url.searchParams.get("cancel");
    if (method === "GET" && ask) {
      const held = state.asks.get(ask);
      if (!held || held.mapID !== each.id) return send(response, 410, "The phone no longer holds this ask; ask again");
      return json(response, publishPolled(held));
    }
    if (method === "GET") return json(response, publishOffer(each));
    if (cancel) {
      const held = state.asks.get(cancel);
      if (!held || held.mapID !== each.id || held.answer.state !== "waiting")
        return send(response, 410, "Nothing waits on that ask");
      state.asks.delete(cancel);
      return send(response, 204, "");
    }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    let body;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      return send(response, 400, "Send the publication as JSON");
    }
    const stopped = publishStops(each) ?? publishMissing(each, body);
    if (stopped) return publishRefused(response, stopped);
    if ([...state.asks.values()].some((held) => held.answer.state === "waiting"))
      return publishRefused(response, "busy");
    const id = randomBytes(16).toString("hex");
    state.asks.set(id, { mapID: each.id, request: body, polled: 0, answer: { state: "waiting" } });
    state.requests.push({ map: each.id, body });
    return send(
      response,
      202,
      JSON.stringify({ ask: id, code: id.slice(0, 4).toUpperCase(), expiresIn: 300 }),
      "application/json",
    );
  }
  if (parts[4] === "other-layers" && parts.length === 5) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    return json(response, otherLayers(each));
  }
  if (parts[4] === "keys" && parts.length === 5) {
    // 326: as `PeerWebMapKeys` answers: the names of what is missing, never a value; a POST writes some.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (each.locked) return send(response, 403, "This map is locked on the phone");
    const listing = () => ({
      keys: (each.access?.missing ?? []).map(({ id, host, name, place, label }) => ({ id, host, name, place, label })),
      note: each.access?.note,
      manual: each.access?.manual,
    });
    if (request.method === "POST") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      let entered;
      try {
        entered = JSON.parse(Buffer.concat(chunks).toString()).keys ?? {};
      } catch {
        return send(response, 400, "Send the keys as JSON");
      }
      const known = new Set((each.access?.missing ?? []).map((one) => one.id));
      const given = Object.entries(entered).filter(([id, value]) => known.has(id) && String(value).trim() !== "");
      if (given.length === 0) return send(response, 409, "Enter at least one key");
      phone.keyEntries.push(Object.fromEntries(given));
      each.access.missing = each.access.missing.filter((one) => !given.some(([id]) => id === one.id));
    }
    return json(response, listing());
  }
  if (parts[4] === "credits" && parts.length === 5) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (each.locked) return send(response, 403, "This map is locked on the phone");
    return json(response, creditsOf(each));
  }
  if (parts[4] === "switches" && parts.length === 5) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    return json(response, switches(each));
  }
  if (parts[4] === "esri-service-info" && parts.length === 5) {
    // 376: as `PeerWebEsriServices.infoAnswer`: the service read at its own address each time.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const service = (each.esri ?? []).find((one) => one.id === url.searchParams.get("service"));
    if (!service) return send(response, 404, "");
    if (service.url.includes("silent")) return send(response, 502, "The service did not answer");
    return json(response, {
      name: service.name,
      headline: `${service.published.length} layers`,
      facts: [
        { title: "ArcGIS version", text: "11.1" },
        { title: "Credit", text: "Geological Survey" },
      ],
    });
  }
  if ((parts[4] === "esri-services" || parts[4] === "esri-service") && parts.length === 5) {
    // 67: as `PeerWebEsriServices` answers: the services still drawn on, one changed at a time.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (parts[4] === "esri-services") return json(response, esriListing(each));
    if (method !== "POST") return send(response, 405, "");
    const service = (each.esri ?? []).find((one) => one.id === url.searchParams.get("service"));
    if (!service) return send(response, 404, "This change does not fit the map");
    phone.esriAsks.push(Object.fromEntries(url.searchParams));
    const number = Number(url.searchParams.get("add") ?? url.searchParams.get("remove"));
    const published = service.published.find((one) => one.id === number);
    if (url.searchParams.has("add")) {
      if (!published || published.refusal || service.taken[number]) {
        return send(response, 409, "This map cannot draw that layer beside what it draws");
      }
      service.taken[number] = randomUUID().toUpperCase();
      each.layers.push(esriLayer(service.taken[number], published.name, "Esri features", "mappin"));
    } else if (url.searchParams.has("remove")) {
      const id = service.taken[number];
      if (!id) return send(response, 404, "This change does not fit the map");
      delete service.taken[number];
      each.layers = each.layers.filter((one) => one.id !== id);
    } else if (url.searchParams.get("forget") === "1") {
      each.esri = each.esri.filter((one) => one !== service);
    } else if (url.searchParams.get("read") === "1") {
      if (service.url.includes("silent")) return send(response, 502, "The service did not answer");
      service.readAt = "now";
    } else return send(response, 400, "");
    each.revision += 1;
    return json(response, portable(each));
  }
  if ((parts[4] === "tile-download" || parts[4] === "discard-stored") && parts.length === 5) {
    // 57: as `PeerWebOffline` answers: the plan for the area asked, the download queued or cancelled.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const held = offlineOf(each);
    if (parts[4] === "discard-stored") {
      if (method !== "POST") return send(response, 405, "");
      const layer = url.searchParams.get("layer");
      if (!each.layers.some((one) => one.id === layer)) return send(response, 404, "This map has no such layer");
      delete held.stored[layer];
      phone.discarded.push(layer);
      response.writeHead(204);
      return response.end();
    }
    const box = (url.searchParams.get("box") || "").split(",").map(Number);
    if (box.length !== 4 || box.some((one) => !Number.isFinite(one)))
      return send(response, 400, "Name the area to download");
    phone.offlineAsks.push({ method, ...Object.fromEntries(url.searchParams) });
    const plan = offlinePlan(each, url.searchParams);
    if (method === "POST") {
      if (url.searchParams.get("cancel") === "1") held.queued = [];
      else if (url.searchParams.get("start") === "1")
        held.queued = plan.rows.filter((row) => row.isIncluded).map((row) => row.id);
      else return send(response, 400, "");
      return json(response, offlinePlan(each, url.searchParams));
    }
    return json(response, plan);
  }
  if (method === "POST" && parts[4] === "duplicate" && parts.length === 5) {
    // 50: as `MapCatalogStore.duplicate`: a fresh id for the map and each style, named as a copy.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const id = randomUUID().toUpperCase();
    phone.maps.push({
      ...structuredClone(each),
      id,
      name: `${each.name} copy`,
      styles: each.styles.map((style) => ({ ...structuredClone(style), id: randomUUID().toUpperCase() })),
    });
    return json(response, { id });
  }
  if (method === "POST" && parts[4] === "delete" && parts.length === 5) {
    // 62: as `PeerWebDeleteMap.answer`: refused where Delete is not offered or the name differs.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (each.locked) return send(response, 403, "This map is locked on the phone");
    if (phone.maps.length < 2) return send(response, 403, "The phone keeps at least one map");
    if ((url.searchParams.get("name") ?? "").trim() !== each.name) {
      return send(response, 409, "Type the map's name exactly to delete it");
    }
    phone.maps = phone.maps.filter((one) => one.id !== each.id);
    response.writeHead(204, { "Cache-Control": "no-store" });
    return response.end();
  }
  if (parts[4] === "coverage" && parts.length === 5) {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    return json(response, coverageSummary(each));
  }
  if (method === "POST" && parts[4] === "add-service-layers") {
    // 2967: as `PeerWebServices.edit`: read again, only the drawable ticked layers added.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const picks = JSON.parse(url.searchParams.get("picks") || "[]");
    const found = WMS_READING.rows.filter((row) => picks.includes(row.id) && !row.refusal);
    if (!found.length) return send(response, 409, "This change does not fit the map");
    each.layers.push(
      ...found.map((row) => ({
        id: randomUUID().toUpperCase(),
        name: row.title,
        kind: "WMS",
        symbol: "square.grid.3x3",
        isEnabled: true,
      })),
    );
    each.revision += 1;
    return json(response, portable(each));
  }
  if (method === "POST" && parts[4] === "add-copies") {
    // 119: as `PeerWebFromMaps.copies`: a layer the picker would not tick is refused.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (each.locked) return send(response, 403, "This map is locked on the phone");
    const asked = (url.searchParams.get("layers") || "").split(",").filter(Boolean);
    if (!asked.length) return send(response, 409, "Tick one or more layers of another map");
    const rows = otherLayers(each).groups.flatMap((group) => group.rows);
    const made = [];
    for (const id of new Set(asked)) {
      const row = rows.find((one) => one.layer === id);
      if (!row) return send(response, 409, "No other map this browser may see has that layer");
      if (row.blocked) return send(response, 409, row.blocked);
      const source = phone.maps.flatMap((one) => one.layers).find((layer) => layer.id === id);
      made.push({ ...structuredClone(source), id: randomUUID().toUpperCase() });
    }
    each.layers.push(...made);
    each.revision += 1;
    phone.copies = [...(phone.copies ?? []), ...made.map((layer) => layer.name)];
    return json(response, portable(each));
  }
  if (method === "POST" && parts[4] === "add-built-in") {
    // WED-004C: as `PeerWebSavedLayer`, which refuses the person's own data.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (url.searchParams.get("kind") !== "saved") return send(response, 409, "Add layer offers no such source here");
    if (!phone.offersSavedLayer) return send(response, 404, "This phone keeps no saved places");
    if (each.locked) return send(response, 403, "This map is locked on the phone");
    if (drawsSaved(each)) return send(response, 409, "This map draws your saved places already");
    const written = url.searchParams.get("folders") ?? "everything";
    const asked = written === "everything" ? null : written.split(",").filter(Boolean);
    if (asked && !asked.length) return send(response, 409, "Tick one or more folders");
    if (asked && !asked.every((id) => keptFolders().some(([one]) => one === id)))
      return send(response, 409, "The phone keeps no such folder");
    each.layers.push({
      id: randomUUID().toUpperCase(),
      name: "Saved",
      kind: "Saved",
      symbol: "star.fill",
      isEnabled: true,
      savedIDs: asked,
    });
    each.revision += 1;
    return json(response, portable(each));
  }
  if (method === "POST" && parts[4] === "add-server-layers") {
    // 2966: as `PeerWebServers.add`: each pick in order, a pick naming nothing refused.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    // 406: `every` names the server and the way, and the phone lists the layers itself
    const every = heldServers().find((server) => server.id === url.searchParams.get("every"));
    const way = every?.every?.find((one) => one.take?.id === (url.searchParams.get("take") ?? undefined));
    if (url.searchParams.has("every") && !way) return send(response, 400, "");
    const picks = way
      ? way.layers.map((layer) => ({ server: every.id, layer }))
      : JSON.parse(url.searchParams.get("picks") || "[]");
    const rows = [...SERVERS, ...phone.addedServers].flatMap((server) => server.rows).filter((row) => row.pick);
    // 3683: a pick may carry the layer page's tuning, which lands on the made layer.
    const names = (pick) => JSON.stringify({ server: pick.server, service: pick.service, layer: pick.layer });
    const found = picks
      .map((pick) => ({ pick, row: rows.find((row) => names(row.pick) === names(pick)) }))
      .filter((each) => each.row);
    if (!found.length) return send(response, 404, "This change does not fit the map");
    each.layers.push(
      ...found.map(({ pick, row }) => ({
        id: randomUUID().toUpperCase(),
        name: pick.name || row.title,
        kind: "From a server",
        symbol: pick.symbol || "server.rack",
        isEnabled: true,
        ...(pick.tintHex ? { tintHex: pick.tintHex } : {}),
      })),
    );
    each.revision += 1;
    return json(response, portable(each));
  }
  if (method === "POST" && parts[4] === "add-api") {
    // 3003: as `PeerWebAPI.edit`: nothing is added that would draw no point.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    // 407: `areas` makes a layer of one's own from the addresses, which are not read.
    if (url.searchParams.has("areas")) {
      if (each.locked) return send(response, 403, "This map is locked on the phone");
      const problem = addOwnAvalanche(each, url.searchParams);
      return problem ? send(response, 409, problem) : json(response, portable(each));
    }
    const cookie = request.headers["x-riki-cookie"] || "";
    const read = apiRead(url.searchParams, cookie);
    if (!read?.points) return send(response, 409, "None of those items had a coordinate this app could read.");
    if (cookie) phone.keptCookie = cookie;
    const drafted = draftedLayer(read, url.searchParams);
    if (!drafted) return send(response, 409, "The layout changed on the phone; it is shown again as it is now");
    phone.apiAdds.push({
      reading: read.reading,
      tint: url.searchParams.get("tint"),
      cookie,
      address: url.href,
      ops: drafted.ops,
      layout: drafted.layer.layout,
    });
    each.layers.push({
      id: randomUUID().toUpperCase(),
      name: url.searchParams.get("name") || read.name,
      kind: "API",
      symbol: "antenna.radiowaves.left.and.right",
      isEnabled: true,
      ...(drafted.ops.length ? { layout: drafted.layer.layout } : {}),
    });
    each.revision += 1;
    return json(response, portable(each));
  }
  if (method === "POST" && parts[4] === "add-shared-places") {
    // WED-005C: as `PeerWebSharedPlaces`, which makes nothing for a refused ask.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (!phone.offersSharedPlaces) return send(response, 404, "This phone adds no shared layers");
    if (each.locked) return send(response, 403, "This map is locked on the phone");
    const name = (url.searchParams.get("name") || "").trim();
    const kinds = (url.searchParams.get("kinds") || "").split(",").filter(Boolean);
    if (!name) return send(response, 409, "A name cannot be blank");
    if (!kinds.length) return send(response, 409, "Pick what its entries can be");
    each.layers.push({
      id: randomUUID().toUpperCase(),
      name,
      kind: "Shared layer",
      symbol: url.searchParams.get("symbol") || "map",
      isEnabled: true,
    });
    each.revision += 1;
    return json(response, portable(each));
  }
  // 377 what a layer is added from brings more than the map, so nothing before it is undone.
  if (
    method === "POST" &&
    /^add-(api|built-in|file|file-address|layer|service-layers|tiles|copies)$/.test(parts[4] ?? "")
  ) {
    phone.undoSteps?.delete(`${each.id} ${request.headers.authorization}`);
  }
  if (method === "POST" && parts[4] === "picture") {
    // 3002: as `PeerWebPicture` answers: the phone reads it into a JPEG; none takes it away.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const kind = url.searchParams.get("kind");
    if (!["icon", "preview", "styleIcon", "viewPreview"].includes(kind))
      return send(response, 409, "That picture could not be read");
    const isPicture = body.length === 0 || body[0] === 0xff || body[0] === 0x89;
    if (!isPicture) return send(response, 409, "That picture could not be read");
    const picture = body.length ? body.toString("base64") : undefined;
    const before = structuredClone(each);
    if (kind === "styleIcon" || kind === "viewPreview") {
      // 65: as `PeerWebPicture` reads a style's own, the style named or refused.
      const style = each.styles.find((one) => one.id === url.searchParams.get("style"));
      if (!url.searchParams.get("style")) return send(response, 409, "That picture could not be read");
      if (!style) return send(response, 404, "This change does not fit the map");
      style[kind === "styleIcon" ? "iconPicture" : "previewPicture"] = picture;
    } else each[kind + "Picture"] = picture;
    phone.pictureKinds.push(kind + ":" + body.length);
    rememberEdit(request, before, each, url.searchParams);
    return json(response, portable(each));
  }
  if (method === "POST" && parts[4] === "read-dxf") {
    // 3409: as `PeerWebDXF` answers: the phone's systems, and S-JTSK guessed from negative numbers.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString();
    const file = url.searchParams.get("file") || "";
    if (!body.includes("ENTITIES")) return send(response, 409, `${file}: That file could not be read.`);
    const guessed = body.includes("-568990");
    return json(response, {
      fileName: file,
      system: guessed ? "sjtsk" : null,
      systems: DXF_SYSTEMS,
      features: guessed ? 1 : 0,
      said: guessed
        ? "Guessed from its numbers. Check it on the map."
        : "The file does not say. Choose the system it was drawn in.",
    });
  }
  if (method === "POST" && parts[4] === "add-file-address") {
    // 241: as `PeerWebAddressFile.edit`: fetched by the phone, named for its address.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const address = url.searchParams.get("address") || "";
    if (!/^https?:\/\//.test(address)) return send(response, 409, "That address does not start with http or https.");
    const stem = (address.split("/").pop() || "layer").replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
    each.layers.push({
      id: randomUUID().toUpperCase(),
      name: stem.charAt(0).toUpperCase() + stem.slice(1),
      kind: "Files on this device",
      symbol: "folder",
      isEnabled: true,
    });
    each.revision += 1;
    return json(response, portable(each));
  }
  if (method === "POST" && parts[4] === "add-file") {
    // 2995: as `PeerWebAddFile` answers: DXF stays on the phone, an unreadable file is refused.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const file = url.searchParams.get("file") || "";
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString();
    if (/\.dxf$/i.test(file)) {
      // 3409: placed in the system the page picked, as Add layer's Coordinates menu places it.
      const system = DXF_SYSTEMS.find((each) => each.value === url.searchParams.get("system"));
      if (!system) return send(response, 409, "The file does not say. Choose the system it was drawn in.");
      if (system.value === "wgs84") return send(response, 409, `${file}: none of its points is anywhere in WGS 84.`);
      phone.dxfAdds.push(`${file}:${system.value}:${body.includes("ENTITIES")}`);
    } else if (!body.includes("Feature")) return send(response, 409, `${file} could not be read as a map layer.`);
    const stem = file.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
    each.layers.push({
      id: randomUUID().toUpperCase(),
      name: stem.charAt(0).toUpperCase() + stem.slice(1),
      kind: "Files on this device",
      symbol: "folder",
      isEnabled: true,
    });
    each.revision += 1;
    return json(response, portable(each));
  }
  if (parts[4] === "run-gp") {
    // 412: a job is started, then asked about; it runs for one ask before it ends.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (method === "POST") {
      const job = randomUUID();
      gpJobs.set(job, { fails: url.searchParams.get("values").includes("fail"), asks: 0 });
      return json(response, { job });
    }
    const run = gpJobs.get(url.searchParams.get("job"));
    if (!run) return send(response, 410, "The phone forgot that run");
    run.asks += 1;
    if (run.asks < 2) return json(response, { state: "running" });
    if (run.fails) return json(response, { state: "failed", said: "The job did not finish." });
    const id = randomUUID().toUpperCase();
    each.layers.push({ id, name: GP_LISTING.name, kind: "Files on this device", symbol: "folder", isEnabled: true });
    each.revision += 1;
    return json(response, { state: "done", layer: id });
  }
  if (method === "POST" && parts[4] === "add-tiles") {
    // 2964: as `PeerWebAddTiles` answers: checked, then read, then added under its host's name.
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    const template = (url.searchParams.get("template") || "").trim();
    if (/\.json$/i.test(template.split("?")[0])) {
      // 2965: a TileJSON document, read and refused when it counts its rows the TMS way.
      if (template.includes("tms")) return send(response, 409, "Raster · z 0–30 · TMS scheme — not supported");
      each.layers.push({
        id: randomUUID().toUpperCase(),
        name: "OpenMapTiles",
        kind: "Vector tiles from a server",
        symbol: "square.grid.2x2",
        isEnabled: true,
      });
      each.revision += 1;
      return json(response, portable(each));
    }
    const missing = ["{z}", "{x}", "{y}"].filter((axis) => !template.includes(axis));
    if (missing.length) return send(response, 409, "Missing " + missing.join(", "));
    if (template.includes("unreachable")) return send(response, 409, "Server replied 404");
    each.layers.push({
      id: randomUUID().toUpperCase(),
      name: new URL(template.replace(/[{}]/g, "")).host,
      kind: "Tiles from a server",
      symbol: "square.grid.2x2",
      isEnabled: true,
    });
    each.revision += 1;
    return json(response, portable(each));
  }
  if (method === "POST" && parts[4] === "edit") {
    if (!request.headers.authorization) return send(response, 403, "This browser may not change maps");
    if (!bearsToken(request)) return send(response, 401, "Type the edit password again");
    if (url.searchParams.has("lock")) return lockChange(each, url.searchParams, response);
    // 118: a locked map takes no other edit until it is unlocked on the phone.
    if (each.locked) return send(response, 403, "This map is locked on the phone");
    const before = structuredClone(each);
    edit(each, url.searchParams, response);
    if (response.statusCode === 200) rememberEdit(request, before, each, url.searchParams);
    return;
  }
  if (parts[4] === "undo" && parts.length === 5) return undoRoute(each, method, request, url, response);
  if (parts.length === 4) return json(response, portable(each));
  if (parts[4] === "style" && each.real) {
    const hidden = new Set((url.searchParams.get("hide") || "").split(",").filter(Boolean));
    return json(
      response,
      realStyle(each, hidden, url.searchParams.get("theme"), `http://${request.headers.host}`, REAL_ROOT),
    );
  }
  if (parts[4] === "style") return json(response, style(each, url.searchParams));
  if (parts[4] === "live" && parts.length === 6) return live(each, parts[5], url.searchParams, response);
  return send(response, 404, "");
}

// An API's points near the middle of the box asked, as `PeerShares.liveAnswer` reads them.
function live(each, layerID, query, response) {
  const layer = each.layers.find((one) => one.id === layerID && one.isLive);
  const box = (query.get("bbox") || "").split(",").map(Number);
  if (!layer || box.length !== 4 || box.some(Number.isNaN)) return send(response, 404, "");
  phone.liveAsks.push(layerID);
  phone.liveAnsweredAt = Date.now();
  const point = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  json(
    response,
    {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: phone.station
            ? stationProperties
            : { Nazov: "Os 4314", Line: "4314", Delay: String(phone.trainDelay) },
          geometry: { type: "Point", coordinates: point },
        },
      ],
    },
    { "Content-Type": "application/geo+json" },
  );
}

// 130: as `PeerWebDetails` words a vehicle's connection card (`connection`, `live`) and, for a page before 3493, its `rows`.
function trainSheet(values) {
  const minutes = Number(values.Delay ?? 0);
  const late = minutes > 0;
  const clock = (extra) => `09:${String(31 + extra).padStart(2, "0")}`;
  const delay = {
    minutes,
    sentence: late ? `${minutes} min late` : minutes < 0 ? `${-minutes} min early` : "On time",
    short: late ? `+${minutes} min` : minutes < 0 ? `−${-minutes} min` : "On time",
    tone: minutes >= 10 ? "veryLate" : late ? "late" : "good",
  };
  const connection = {
    delay,
    station: "Hlavná stanica",
    route: "Lamač → Petržalka",
    operatorLine: "Run by DPB",
    planned: clock(0),
    actual: clock(minutes),
    updated: "09:35",
    note: "Detour via Main St",
    labels: {
      delay: "Delay",
      planned: "Planned",
      actual: "Actual",
      updated: "Updated",
      note: "Note from the operator",
    },
  };
  const rows = [
    { title: "Delay", value: delay.sentence },
    { title: "", value: "From Lamač to Petržalka" },
    { title: "Planned", value: connection.planned },
    { title: "Actual", value: connection.actual },
    { title: "", value: "Run by DPB" },
    { title: "Note from the operator", value: connection.note },
  ];
  const answeredAt = phone.liveAnsweredAt;
  const sheet = {
    title: values.Nazov,
    keys: ["Nazov", "Line", "Delay"],
    sections: [{ blocks: [phone.rowsOnly ? { kind: "rows", rows } : { kind: "rows", rows, connection }] }],
  };
  if (!phone.rowsOnly) {
    const age = answeredAt == null ? null : Math.floor((Date.now() - answeredAt) / 1000);
    sheet.live = {
      isLive: age != null && age <= phone.liveWindow,
      windowSeconds: phone.liveWindow,
      label: "LIVE",
      notLiveLabel: "Not live",
      ...(age == null ? {} : { ageSeconds: age }),
    };
  }
  return sheet;
}

// MARK: - The phone's side

// 67: Geology, taken as features, with its Rocks on the map and Faults not yet.
const ESRI_ROCKS = "6F1E2A10-0000-4000-8000-0000000000E5";

function esriLayer(id, name, kind, symbol) {
  return { id, name, kind, symbol, isEnabled: true };
}

function esriListing(each) {
  return {
    ...(phone.withoutServiceInfo ? {} : { readsInfo: true }),
    services: (each.esri ?? [])
      .filter((service) => Object.keys(service.taken).length)
      .map((service) => ({
        id: service.id,
        name: service.name,
        subtitle: "gis.example.org · 3 layers · Features",
        detail: `${Object.keys(service.taken).length} of ${service.published.length} in this map · Features`,
        url: service.url,
        take: "Features",
        readAgain: service.readAt ? "Read it again · last read now" : "Read what it publishes",
        footnote: "A layer ticked here is added and its features are downloaded in the queue.",
        style: service.style ?? null,
        layers: service.published.map((published) => ({
          id: published.id,
          name: published.name,
          symbol: "mappin",
          subtitle: published.refusal ?? (service.taken[published.id] ? "Areas · 40" : "Areas · not in this map"),
          layer: service.taken[published.id] ?? null,
          refusal: published.refusal ?? null,
        })),
      })),
  };
}

// 57: the Trails download tiles; the Huts were fetched whole, so only their store is deleted.
function offlineOf(each) {
  each.offline ??= { stored: { "6F1E2A10-0000-4000-8000-0000000000A2": 2000 }, queued: [] };
  return each.offline;
}

function offlinePlan(each, query) {
  const held = offlineOf(each);
  const zoom = Number(query.get("zoom") || 16);
  const asked = query.get("layers")?.split(",");
  const rows = each.layers.map((layer) => {
    const isDownloadable = layer.kind === "Vector tiles";
    const stored = held.stored[layer.id] ?? 0;
    const running = held.queued.includes(layer.id);
    return {
      id: layer.id,
      name: layer.name,
      isDownloadable,
      isIncluded: isDownloadable && (asked ? asked.includes(layer.id) : true),
      detail: isDownloadable ? "https://t.test/{z}/{x}/{y}.pbf" : "Uploaded files · nothing to download",
      bytes: isDownloadable ? zoom * 1_000_000 : 0,
      stored,
      storedLine: stored ? `${stored / 1000} KB stored` : null,
      job: running ? "0 of 120 tiles" : null,
      fraction: running ? 0 : null,
      discard: stored
        ? {
            ask: `Delete what ${layer.name} has stored?`,
            note: `This frees ${stored / 1000} KB. The layer stays on the map and can download again.`,
          }
        : null,
    };
  });
  const ticked = rows.filter((row) => row.isIncluded);
  const total = ticked.reduce((sum, row) => sum + row.bytes, 0);
  const queued = ticked.filter((row) => row.job);
  return {
    area: query.get("outline") ? "61 km²" : query.get("chosen") === "1" ? "120 km²" : "43 km²",
    box: (query.get("box") || "").split(",").map(Number),
    minZoom: 8,
    maxZoom: 19,
    zoom,
    zoomLabel: `z ${zoom}`,
    limits: "",
    rows,
    toFetch: `≈ ${ticked.length * 120 * zoom} tiles to fetch`,
    held: "None of it is here yet",
    free: "18 MB free",
    total: `≈ ${total / 1_000_000} MB`,
    exceedsSpace: total > 18_000_000,
    isQueued: queued.length > 0,
    cancel: queued.length ? "Cancel this download" : null,
    // 374: an older phone names no drawing, and the page then offers none.
    ...(phone.withoutTracing ? {} : { tracesArea: true }),
  };
}

function testControl(route, query, response) {
  const id = query.get("id");
  switch (route) {
    case "/__test/reset":
      reset();
      break;
    case "/__test/without-undo":
      phone.withoutUndo = true;
      break;
    case "/__test/renamed-on-phone": {
      const map = phone.maps.find((each) => each.id === id);
      map.name = query.get("name");
      map.revision += 1;
      break;
    }
    case "/__test/without-tracing":
      phone.withoutTracing = true;
      break;
    case "/__test/asks-first":
      phone.asksFirst = query.get("on") === "1";
      break;
    case "/__test/direct":
      phone.direct = query.get("on") === "1";
      break;
    case "/__test/admit": {
      const guest = phone.guests.get(id);
      if (guest) {
        guest.standing = "admitted";
        phone.removedAddresses.delete(guest.address);
      }
      break;
    }
    case "/__test/remove": {
      const guest = phone.guests.get(id);
      if (guest) {
        guest.standing = "removed";
        phone.removedAddresses.add(guest.address);
      }
      break;
    }
    case "/__test/guests":
      break;
    case "/__test/new-key":
      phone.tokens.clear();
      break;
    // 92: the phone scanned the newest code and said yes or no.
    case "/__test/pair": {
      const newest = [...phone.pairs.keys()].pop();
      if (newest) phone.pairs.set(newest, query.get("allow") === "1" ? "allowed" : "refused");
      return json(response, { id: newest ?? null });
    }
    case "/__test/start-city":
      phone.maps[0].start = { kind: "city", latitude: 49.06, longitude: 20.3, name: "Poprad" };
      break;
    case "/__test/one-map":
      phone.maps = phone.maps.slice(0, 1);
      break;
    case "/__test/without-service-info":
      phone.withoutServiceInfo = true;
      break;
    case "/__test/esri-service":
      phone.maps[0].layers.push(esriLayer(ESRI_ROCKS, "Rocks", "Esri features", "square.on.square"));
      phone.maps[0].esri = [
        {
          id: "6F1E2A10-0000-4000-8000-0000000000E6",
          name: "Geology",
          url: "https://gis.example.org/arcgis/rest/services/Geology/MapServer",
          taken: { 0: ESRI_ROCKS },
          style: "6F1E2A10-0000-4000-8000-0000000000B2",
          published: [
            { id: 0, name: "Rocks" },
            { id: 1, name: "Faults" },
            { id: 2, name: "Shading", refusal: "The service does not let this one be asked" },
          ],
        },
      ];
      break;
    case "/__test/key-entries":
      return json(response, phone.keyEntries);
    case "/__test/esri-asks":
      return json(response, phone.esriAsks);
    case "/__test/lock":
      phone.maps[0].locked = true;
      break;
    case "/__test/ski-and-rail":
      phone.maps[0].layers.push(
        {
          id: "6F1E2A10-0000-4000-8000-0000000000F1",
          name: "Ski & winter",
          kind: "Riki Maps package",
          symbol: "figure.skiing.downhill",
          isEnabled: true,
          overlay: "ski",
        },
        {
          id: "6F1E2A10-0000-4000-8000-0000000000F2",
          name: "Railways",
          kind: "Riki Maps package",
          symbol: "tram",
          isEnabled: true,
          overlay: "railways",
        },
      );
      break;
    case "/__test/tile-layer":
      phone.maps[0].layers.push({
        id: "6F1E2A10-0000-4000-8000-0000000000F3",
        name: "BEV",
        kind: "Tiles",
        symbol: "map",
        isEnabled: true,
        tiles: true,
      });
      break;
    case "/__test/api-points":
      phone.maps[0].layers.push({
        id: "6F1E2A10-0000-4000-8000-0000000000B7",
        name: "Buses",
        kind: "API",
        symbol: "bus",
        isEnabled: true,
        drawn: true,
        apiPoints: true,
      });
      break;
    // 347: the same layer with nothing that places its points yet.
    case "/__test/unplaced-api":
      phone.maps[0].layers.push({
        id: "6F1E2A10-0000-4000-8000-0000000000C7",
        name: "Cafes",
        kind: "API",
        symbol: "cup.and.saucer",
        isEnabled: true,
        drawn: true,
        apiPoints: true,
        place: { coordinates: "decimal", latitudeKey: "", longitudeKey: "", positionKey: "", positionOrder: "" },
      });
      break;
    // 347: a phone whose core hides the look and lists no keys.
    case "/__test/place-on-phone":
      phone.maps[0].layers.find((one) => one.place).place.onPhoneAlone = true;
      break;
    // 172: the Buses layer's server (Coffee) saved version 5 over the 3 it took: Map content and Details changed.
    case "/__test/server-look":
      phone.maps[0].layers.find((one) => one.apiPoints).serverLook = {
        server: "Coffee",
        version: 5,
        answered: 3,
        parts: [
          { id: "markers", title: "Map content", changed: "Colour", behind: true },
          {
            id: "details",
            title: "Details",
            changed: "2 rows",
            behind: true,
            changedHere: query.get("here") === "details",
          },
        ],
      };
      break;
    // 407: a phone from before it made avalanche layers of one's own.
    case "/__test/without-own-avalanche":
      phone.withoutOwnAvalanche = true;
      break;
    case "/__test/own-avalanche-adds":
      return json(response, phone.ownAvalancheAdds);
    case "/__test/avalanche-address-edits":
      return json(response, phone.avalancheAddressEdits);
    // 343: the built-in Avalanche bulletin layer; `unread` is a phone that could not read the index.
    case "/__test/avalanche-layer":
      phone.continentsUnread = query.has("unread");
      if (!phone.maps[0].layers.some((one) => one.avalanche)) {
        phone.maps[0].layers.push({
          id: "6F1E2A10-0000-4000-8000-0000000000AC",
          name: "Avalanche bulletin",
          kind: "API",
          symbol: "snowflake",
          isEnabled: true,
          drawn: true,
          apiPoints: true,
          avalanche: true,
          keepsAnswer: true,
        });
      }
      break;
    // 368: `held` is a phone with the index kept, `unread` one offline without it, `older` one before the offer.
    case "/__test/saved-layer-offer":
      phone.offersSavedLayer = true;
      return json(response, true);
    case "/__test/shared-places-offer":
      phone.offersSharedPlaces = true;
      return json(response, true);
    case "/__test/avalanche-offer":
      phone.avalancheOffer = Object.fromEntries([...query.keys()].map((key) => [key, true]));
      break;
    case "/__test/avalanche-asks":
      return json(response, phone.avalancheAsks);
    // 387: `gone` is a phone whose folders were deleted since the page listed them.
    case "/__test/saved-layer":
      phone.savedFoldersGone = query.has("gone");
      if (!phone.maps[0].layers.some((one) => one.savedIDs !== undefined)) {
        phone.maps[0].layers.push({
          id: "6F1E2A10-0000-4000-8000-0000000000AD",
          name: "Saved",
          kind: "Saved",
          symbol: "star.fill",
          isEnabled: true,
          savedIDs: null,
        });
      }
      break;
    // 408: `maps` or `data` is that switch off under Settings › iCloud, `shared` a shared map.
    case "/__test/icloud":
      phone.cloud = {
        mapsOff: query.get("off") === "maps",
        dataOff: query.get("off") === "data",
        shared: query.has("shared"),
        keptMaps: new Set(),
        keptLayers: new Set(),
        edits: [],
      };
      break;
    case "/__test/icloud-edits":
      return json(response, phone.cloud?.edits ?? []);
    case "/__test/saved-folder-edits":
      return json(response, phone.savedFolderEdits);
    case "/__test/continent-edits":
      return json(response, phone.continentEdits);
    case "/__test/api-answer-edits":
      return json(response, phone.apiAnswerEdits);
    case "/__test/server-look-answers":
      return json(response, phone.serverLookAnswers);
    case "/__test/server-look-details":
      return json(response, phone.serverLookDetailsAsked);
    case "/__test/server-look-tests":
      return json(response, phone.serverLookTests);
    case "/__test/server-look-saves":
      return json(response, phone.serverLookSaves);
    case "/__test/linked-files":
      for (const [id, name] of [
        ["6F1E2A10-0000-4000-8000-0000000000F1", "Districts"],
        ["6F1E2A10-0000-4000-8000-0000000000F2", "Results"],
      ]) {
        phone.maps[0].layers.push({
          id,
          name,
          kind: "GeoJSON",
          symbol: "map",
          isEnabled: true,
          drawn: true,
          linkable: true,
        });
      }
      break;
    case "/__test/drawn-file":
      phone.maps[0].layers.push({
        id: "6F1E2A10-0000-4000-8000-0000000000D1",
        name: "Trails",
        kind: "GeoJSON",
        symbol: "figure.walk",
        isEnabled: true,
        drawn: true,
      });
      break;
    case "/__test/crowded-file":
      phone.maps[0].layers.push({
        id: "6F1E2A10-0000-4000-8000-0000000000D2",
        name: "Coffee",
        kind: "Files",
        symbol: "cup.and.saucer",
        isEnabled: true,
        drawn: true,
        picksStacking: true,
      });
      break;
    case "/__test/network-tiles":
      phone.maps[0].layers.push({
        id: "6F1E2A10-0000-4000-8000-0000000000C1",
        name: "Aerial",
        kind: "Tiles",
        symbol: "airplane",
        isEnabled: true,
        net: true,
      });
      break;
    case "/__test/roads-layer":
      phone.maps[0].layers.push({
        id: "6F1E2A10-0000-4000-8000-0000000000B7",
        name: "Roads",
        kind: "Riki Maps package",
        symbol: "road.lanes",
        isEnabled: true,
        overlay: "roads",
      });
      break;
    case "/__test/sent-layers":
      return json(response, phone.sentLayers || []);
    case "/__test/signs-asked":
      return json(response, phone.signsAsked || []);
    case "/__test/esri-layer":
      phone.maps[0].layers.push({
        id: "6F1E2A10-0000-4000-8000-00000000009E",
        name: "Bedrock",
        kind: "Esri",
        symbol: "map",
        isEnabled: true,
        esri: true,
      });
      break;
    // 141: the phone answers as an older one does, with no sizes.
    case "/__test/sizes":
      phone.noSizes = query.get("off") === "1";
      break;
    case "/__test/legend-everywhere":
      phone.legendEverywhere = query.get("on") === "1";
      break;
    case "/__test/reader":
      phone.ownsSettings = false;
      break;
    case "/__test/share-role":
      phone.shares[query.get("map")].role = query.get("role");
      break;
    // 118: what the phone's person does when Face ID is asked.
    case "/__test/face-id":
      Object.assign(face(), {
        answers: query.get("answer") !== "0",
        wait: Number(query.get("wait") || 0),
        hasPasscode: query.get("passcode") !== "0",
      });
      break;
    case "/__test/face-asks":
      return json(response, { asks: face().asks });
    // 136: how the phone answers the Gallery: signed out, keys left out, an update, no public name yet, no coverage found,
    // and what its person does (sent, refused, failed or never answers) after `polls` asks; `expire` forgets every ask.
    case "/__test/publish": {
      const state = publishState();
      for (const key of ["leftOut", "update", "needsName", "noCoverage"])
        if (query.has(key)) state[key] = query.get(key) === "1";
      if (query.has("signedIn")) state.signedIn = query.get("signedIn") === "1";
      if (query.has("answer")) state.answer = query.get("answer");
      if (query.has("polls")) state.polls = Number(query.get("polls"));
      if (query.get("expire") === "1") state.asks.clear();
      break;
    }
    case "/__test/publish-requests":
      return json(response, publishState().requests);
    case "/__test/publish-waiting":
      return json(response, [...publishState().asks.values()].filter((held) => held.answer.state === "waiting").length);
    // 135: what the phone's Saved answers: nothing saved, a longer library than it sends, or an older app's 404.
    case "/__test/saved":
      Object.assign(savedState(), {
        empty: query.get("empty") === "1",
        gone: query.get("gone") === "1",
        total: query.get("total") ? Number(query.get("total")) : null,
        editable: query.get("editable") === "1",
        failing: query.get("failing") === "1",
      });
      break;
    // 308: what the phone's Saved was asked to change, in order, and what it holds now.
    case "/__test/saved-requests":
      return json(response, savedState().requests);
    case "/__test/saved-rows":
      return json(response, { rows: savedState().rows, folders: savedState().folders });
    // 148: W17's six sample maps, beside High Tatras and Bratislava, each pill kind once.
    // 149: every map answers as an older phone's: none of 3490's new fields.
    case "/__test/old-maps":
      for (const each of phone.maps) {
        each.sendsNewFields = false;
        each.category = undefined;
      }
      break;
    case "/__test/repository-maps":
      phone.maps.push(...repositoryMaps());
      break;
    case "/__test/sample-maps":
      phone.maps.push(...sampleMaps());
      break;
    case "/__test/locked":
      phone.maps.find((each) => each.id === query.get("map")).locked = true;
      break;
    case "/__test/shares":
      return json(response, phone.shares);
    case "/__test/copies":
      return json(response, phone.copies ?? []);
    case "/__test/folder":
      for (const each of phone.maps)
        Object.assign(each, { stackID: "F01DE500-0000-4000-8000-000000000001", stackName: "Hills" });
      break;
    case "/__test/folder-shares":
      return json(response, phone.folderShares);
    case "/__test/laid-out-layer":
      phone.maps[0].layers.push({
        id: "6F1E2A10-0000-4000-8000-0000000000A5",
        name: "Trams",
        kind: "API",
        symbol: "tram",
        isEnabled: true,
        layout: [
          {
            title: null,
            blocks: [
              {
                handle: "r1",
                kind: "rows",
                name: "Info rows",
                counts: true,
                settings: {
                  look: "nameAboveValue",
                  icons: true,
                  hidesEmpty: true,
                  rows: [{ index: 0, title: "Speed", value: "{speed}", symbol: "gauge" }],
                },
              },
              {
                handle: "t1",
                kind: "text",
                name: "Text",
                value: "{note}",
                style: "box",
                counts: true,
                settings: { icon: false, hides: true },
              },
            ],
          },
        ],
      });
      break;
    case "/__test/request-button": {
      // 342: a button that sends requests, among the action buttons and below the rows
      const layer = phone.maps[0].layers.find((one) => one.layout);
      const recipe = writtenRecipe(
        JSON.stringify({
          lookups: [{ url: "https://geo.example.org/{lat}", key: "area", path: "a.b" }],
          steps: [
            { url: "https://forms.example.org/start" },
            { method: "POST", url: "https://forms.example.org/pick", form: { name: "{line}" }, carry: ["*"] },
          ],
        }),
      );
      const made = (id, label) => ({
        id,
        label,
        look: "tinted",
        action: "request",
        hides: false,
        ...(query.has("older") ? {} : { recipe }),
      });
      layer.olderButtons = query.has("older");
      layer.actions = {
        labels: "iconAndLabel",
        highlightsFirst: false,
        items: [
          { id: "q1", name: "Who owns it", note: "Send requests", isOn: true, button: made("q1", "Who owns it") },
        ],
      };
      layer.layout[0].blocks.push({
        handle: "q2",
        kind: "button",
        name: "Order a copy",
        counts: true,
        settings: { button: made("q2", "Order a copy") },
      });
      break;
    }
    case "/__test/details-place-copy": {
      // 288: the laid out layer takes a place card and has two layers from its source
      const layer = phone.maps[0].layers.find((one) => one.layout);
      Object.assign(layer, { takesPlace: true, siblings: 2, copied: 0 });
      break;
    }
    case "/__test/details-parity": {
      // 309: the laid out layer takes Reset and the Connection card, and holds Get in touch as the app fills it
      const layer = phone.maps[0].layers.find((one) => one.layout);
      layer.defaultLayout = structuredClone(layer.layout);
      layer.layout[0].blocks.push({
        handle: "g1",
        kind: "app",
        name: "Get in touch",
        part: "contact",
        counts: false,
        settings: {
          partKeys: [
            { index: 0, title: "Call", value: "{phone}", symbol: "phone" },
            { index: 1, title: "Website", value: "{website}", symbol: "globe" },
          ],
        },
      });
      Object.assign(layer, { takesReset: true, takesConnection: true, resets: 0 });
      break;
    }
    case "/__test/details-resets":
      return json(response, phone.maps[0].layers.find((one) => one.layout)?.resets ?? 0);
    case "/__test/details-copied":
      return json(response, phone.maps[0].layers.find((one) => one.layout)?.copied ?? 0);
    case "/__test/picture-layer": {
      // 260: a layer whose Details layout takes rules and pictures, with a few assets and points.
      phone.maps[0].layers.push({
        id: "6F1E2A10-0000-4000-8000-0000000000A6",
        name: "Stops",
        kind: "API",
        symbol: "bus",
        isEnabled: true,
        takesRules: true,
        keys: ["line", "delay", "type", "note"],
        assets: [
          { name: "tram", file: "assets/tram.png", sha256: "a".repeat(64), bytes: 6144, width: 96, height: 96 },
          { name: "bus", file: "assets/bus.png", sha256: "b".repeat(64), bytes: 4096, width: 96, height: 96 },
          { name: "logo-arriva", url: "https://example.org/img/arriva.png", offline: true },
          { name: "spare", file: "assets/spare.png", sha256: "c".repeat(64), bytes: 100 },
        ],
        actions: {
          labels: "iconAndLabel",
          highlightsFirst: false,
          items: [
            {
              id: "b1",
              name: "Timetable",
              note: "Open link",
              isOn: true,
              button: {
                id: "b1",
                label: "Timetable",
                look: "tinted",
                action: "link",
                template: "https://t.test",
                hides: false,
              },
            },
          ],
        },
        samples: [
          { caption: "Line 4 · Feature 1 of 2", properties: { line: "4", delay: "5", type: "tram", note: "Detour" } },
          { caption: "Line N33 · Feature 2 of 2", properties: { line: "N33", delay: "0", type: "boat" } },
        ],
        sampleNote: "Tap a point on the map first",
        layout: [
          {
            title: "Stop",
            blocks: [
              {
                handle: "p1",
                kind: "image",
                name: "Picture",
                value: "{photo_url}",
                counts: true,
                settings: { hides: true, look: "wide", picture: { asset: "tram" } },
              },
              {
                handle: "p2",
                kind: "image",
                name: "Picture",
                counts: true,
                settings: {
                  hides: true,
                  look: "icon",
                  picture: { byValue: { key: "type", map: { tram: "tram", bus: "bus" }, otherwise: "bus" } },
                },
              },
              {
                handle: "t1",
                kind: "text",
                name: "Text",
                value: "{note}",
                style: "box",
                counts: true,
                settings: { icon: false, hides: true },
              },
            ],
          },
        ],
      });
      break;
    }
    case "/__test/asset-calls":
      return json(response, phone.assetCalls);
    case "/__test/takes-no-translations":
      phone.takesTranslations = false;
      break;
    case "/__test/forget-language":
      phone.languages = phone.languages.filter((code) => code !== query.get("code"));
      break;
    case "/__test/forget-symbol":
      phone.droppedSymbols.add(query.get("symbol"));
      break;
    case "/__test/lists-no-row-icons":
      phone.listsRowIcons = false;
      break;
    case "/__test/moves-layout":
      // 80: the layout changes on the phone, so the page's handles are stale.
      for (const block of phone.maps[0].layers.flatMap((layer) => layer.layout?.flatMap((one) => one.blocks) ?? [])) {
        block.handle += "x";
      }
      break;
    case "/__test/blanks-titles":
      // 81: every title written on the phone is taken away, the translations kept.
      for (const layer of phone.maps[0].layers.filter((one) => one.layout)) {
        if (layer.header) layer.header.title = null;
        for (const section of layer.layout) {
          section.title = null;
          for (const block of section.blocks) delete block.heading;
        }
      }
      break;
    case "/__test/layer-samples": {
      // 79: the points `PeerWebLayerOptions+Details` hands the page; none when the query says so.
      const layer = phone.maps[0].layers.find((one) => one.id === "6F1E2A10-0000-4000-8000-0000000000A5");
      layer.samples = query.has("none")
        ? []
        : [
            { caption: "Line 4 · Feature 1 of 3", properties: { line: "4", speed: "30", note: "Detour via Main St" } },
            { caption: "Line 9 · Feature 2 of 3", properties: { line: "9", speed: "25" } },
            { caption: "Line 12 · Feature 3 of 3", properties: { line: "12", speed: "40", note: "Closed" } },
          ];
      break;
    }
    case "/__test/answers-servers":
      phone.answersServers = true;
      break;
    case "/__test/identified":
      return json(response, phone.identified);
    case "/__test/lays-out-details":
      phone.laysOutDetails = true;
      break;
    case "/__test/details-asked":
      return json(response, phone.detailsAsked);
    case "/__test/train-delay":
      phone.trainDelay = Number(query.get("minutes"));
      break;
    case "/__test/live-window":
      phone.liveWindow = Number(query.get("seconds"));
      break;
    case "/__test/station":
      phone.station = query.get("state");
      break;
    case "/__test/station-asked":
      return json(response, phone.stationAsks);
    case "/__test/rows-only":
      phone.rowsOnly = true;
      break;
    case "/__test/search-missing":
      phone.searchMissing = true;
      break;
    case "/__test/search-asked":
      return json(response, phone.searchAsks);
    case "/__test/offline":
      return json(response, { asks: phone.offlineAsks, discarded: phone.discarded });
    case "/__test/pictures":
      return json(response, phone.pictureKinds);
    case "/__test/dxf-adds":
      return json(response, phone.dxfAdds);
    case "/__test/api-adds":
      return json(response, phone.apiAdds);
    case "/__test/land":
      phone.regions.drawn.push(...phone.regions.downloading);
      phone.regions.downloading = [];
      break;
    case "/__test/debugging":
      phone.debugging = query.has("on");
      break;
    case "/__test/location":
      phone.location = query.has("lat")
        ? { lat: Number(query.get("lat")), lon: Number(query.get("lon")), accuracy: 8, at: Date.now() / 1000 }
        : null;
      break;
    case "/__test/live":
      phone.maps[0].layers.push({
        id: "6F1E2A10-0000-4000-8000-0000000000E1",
        name: "Trains",
        kind: "API from a server",
        symbol: "tram",
        isEnabled: true,
        isLive: true,
      });
      phone.maps[0].revision += 1;
      break;
    default:
      return send(response, 404, "");
  }
  json(response, {
    guests: present(),
    viewers: viewers(),
    asksFirst: phone.asksFirst,
    liveAsks: phone.liveAsks,
    placeAsks: phone.placeAsks,
  });
}

createServer((request, response) => {
  answer(request, response).catch((error) => send(response, 500, String(error)));
}).listen(PORT, () => console.log("mock phone on http://localhost:" + PORT + "/"));
