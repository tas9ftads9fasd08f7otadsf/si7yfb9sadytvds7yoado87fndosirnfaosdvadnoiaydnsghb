"use client";

import { useEffect, useRef, useState } from "react";
import { NO_COOKIES } from "@/lib/api";
import type { ServerLayerKey } from "@/lib/route";
import type {
  CookiePreflight,
  Server,
  ServerCredit,
  ServerForm,
  ServerLayerPage,
  ServerList,
  ServerRow,
} from "@/lib/types";
import { filledIn, listed } from "@/lib/words";
import {
  SERVER_KINDS,
  SERVER_PARTS,
  addEveryServerLayer,
  addServerLayer,
  deleteServer,
  duplicateServer,
  editServer,
  exportServer,
  importServers,
  loadServerLayer,
  loadServers,
  offers,
  openServer,
  openServerLayer,
  removeServerLayer,
  saveServerForm,
  showServerPart,
  useViewer,
} from "@/store/viewer";
import { ServerLookEditor } from "./edit/ServerLookEditor";
import { Swatch } from "./edit/Styling";
import { CommitField } from "./ui/CommitField";
import { MarkTile } from "./ui/MarkTile";
import { Switch } from "./ui/Switch";
import { Sym } from "./ui/Sym";

/** 27 TestFlight AApG: each saved server a card with a blue View, as a map's card has. */
export function ServerCards() {
  const words = useViewer((state) => state.words);
  const canEdit = useViewer((state) => state.editToken != null);
  const servers = useViewer((state) => state.servers?.servers);
  useEffect(() => {
    if (canEdit && !servers) void loadServers();
  }, [canEdit, servers]);
  if (!canEdit || !servers) return null;
  if (!servers.length) {
    // 346 Where no server can be typed in by address, an empty list offers a file instead
    return offers("serverReading") || !offers("servers") ? null : (
      <div id="serverCards">
        <h2 className="title">{words.servers}</h2>
        <div className="foot-note">{words.noServers}</div>
        <div className="list">
          <ServerImport id="serverCardsImport" />
        </div>
      </div>
    );
  }
  return (
    <div id="serverCards">
      <h2 className="title">{words.servers}</h2>
      <div className="list">
        {servers.map((server) => (
          <div className="row" key={server.id} data-server-card={server.id}>
            <MarkTile symbol={server.symbol || "server.rack"} tint={server.iconTintHex} barrel />
            <span className="words">
              {server.name}
              <small>{server.line}</small>
            </span>
            <button
              type="button"
              className="capsule"
              id={`viewServer_${server.id}`}
              aria-label={`${words.view} ${server.name}`}
              onClick={() => openServer(server.id)}
            >
              {words.view}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 346 A .servson file picked into the account's servers. */
export function ServerImport({ id }: { id: string }) {
  const words = useViewer((state) => state.words);
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="row add" id={id} onClick={() => file.current?.click()}>
        <Sym name="square.and.arrow.down" />
        {words.importServers}
      </button>
      <input
        ref={file}
        id={`${id}File`}
        type="file"
        accept=".servson,application/json"
        hidden
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = "";
          if (chosen) void importServers(chosen);
        }}
      />
    </>
  );
}

/** 27 TestFlight AL9n: the server's page in the parts the phone's has, Layers first. */
export function ServerPage() {
  const words = useViewer((state) => state.words);
  const part = useViewer((state) => state.serverPart);
  const server = useViewer((state) => state.servers?.servers.find((each) => each.id === state.serverID));
  const layer = useViewer((state) => (state.route.screen === "servers" ? state.route.layer : undefined));
  if (!server) return null;
  if (layer) return <ServerLayerView key={`${layer.layer}@${layer.service ?? ""}`} server={server} keyed={layer} />;
  return (
    <>
      <div className="chips" role="tablist" aria-label={server.name} id="serverParts">
        {SERVER_PARTS.map((each) => (
          <button
            key={each}
            type="button"
            role="tab"
            aria-selected={each === part}
            className={each === part ? "picked" : undefined}
            onClick={() => showServerPart(each)}
          >
            {words[each]}
          </button>
        ))}
      </div>
      {part === "layers" ? <LayersPart server={server} /> : null}
      {part === "general" ? <GeneralPart server={server} /> : null}
      {part === "sharing" ? <SharingPart server={server} /> : null}
    </>
  );
}

function RowLine({ row, server }: { row: ServerRow; server: Server }) {
  const words = useViewer((state) => state.words);
  const style = { paddingLeft: 14 + row.depth * 14 };
  return (
    <div
      className={row.kind === "note" ? "row dimmed" : "row"}
      style={style}
      data-row-kind={row.kind}
      data-layer={row.pick?.layer}
    >
      {row.kind === "layer" && row.pick ? (
        <button type="button" className="open" onClick={() => openServerLayer(server.id, keyOf(row))}>
          <span className="words">
            {row.title}
            {row.subtitle ? <small>{row.subtitle}</small> : null}
            {row.endpoint ? <small className="endpoint">{row.endpoint}</small> : null}
          </span>
          <Sym name="chevron.right" />
        </button>
      ) : (
        <span className="words">
          {row.title}
          {row.subtitle ? <small>{row.subtitle}</small> : null}
        </span>
      )}
      {row.byHand ? (
        <button
          type="button"
          className="icon-button danger"
          aria-label={`${words.removeFromServer} ${row.title}`}
          title={words.keptLayers}
          onClick={() => void removeServerLayer(server.id, row.pick.layer)}
        >
          <Sym name="trash" />
        </button>
      ) : null}
    </div>
  );
}

const keyOf = (row: ServerRow): ServerLayerKey =>
  typeof row.pick.service === "string"
    ? { layer: row.pick.layer, service: row.pick.service }
    : { layer: row.pick.layer };

/** 186 The pill and banner the app lays over every page under a server's API layer. */
function ScopeHeader({ scope }: { scope: { pill: string; banner: string } }) {
  return (
    <div className="server-scope">
      <span className="scope-pill" id="serverScopePill">
        <Sym name="server.rack" />
        {scope.pill}
      </span>
      <div className="scope-banner" id="serverScopeBanner" role="note">
        <Sym name="info.circle" />
        <span>{scope.banner}</span>
      </div>
    </div>
  );
}

/** 186 A server's own layer page, laid out as the app's `ServerLayerScreen`. */
function ServerLayerView({ server, keyed }: { server: Server; keyed: ServerLayerKey }) {
  const words = useViewer((state) => state.words);
  const [page, setPage] = useState<ServerLayerPage | null>(null);
  // 294 each saved change of the look moves the version, the rows and the maps' states
  const saved = useViewer((state) => state.serverLookEpoch);
  useEffect(() => {
    let live = true;
    void loadServerLayer(server.id, keyed).then((found) => {
      if (live) setPage(found);
    });
    return () => {
      live = false;
    };
  }, [server.id, keyed, saved]);
  return (
    <div id="serverLayerPage" className={page?.scope ? "scoped" : undefined}>
      <button
        type="button"
        className="text-button"
        id="serverOwnLayerBack"
        onClick={() => openServerLayer(server.id, null)}
      >
        <Sym name="chevron.backward" />
        {words.layers}
      </button>
      {!page ? (
        <div className="foot-note">…</div>
      ) : (
        <>
          <h2 className="page-title" id="serverOwnLayerName">
            {page.name}
          </h2>
          {page.scope ? <ScopeHeader scope={page.scope} /> : null}
          {page.address ? (
            <>
              <h2 className="title">{words.address}</h2>
              <div className="list">
                <div className="row">
                  <span className="words endpoint" id="serverLayerAddress">
                    {page.address}
                  </span>
                </div>
              </div>
            </>
          ) : null}
          {server.kindID === "api" && offers("serverReading") ? (
            <div id="serverLayerConnection">
              <ServerFormCard key={JSON.stringify(draftOf(server))} server={server} />
            </div>
          ) : null}
          {page.look.length ? (
            <>
              <h2 className="title">{words.whatMapsStart}</h2>
              <div className="list" id="serverLayerLook">
                {page.look.map((row) => (
                  <div className="row" key={row.part} data-part={row.part}>
                    <span className="words">
                      {row.title}
                      {row.detail ? <small>{row.detail}</small> : null}
                    </span>
                  </div>
                ))}
              </div>
              {page.versionNote ? (
                <div className="foot-note" id="serverLayerVersion">
                  {page.versionNote}
                </div>
              ) : null}
              {offers("serverReading") ? <ServerLookEditor server={server.id} keyed={keyed} /> : null}
            </>
          ) : null}
          {page.maps.length ? (
            <>
              <h2 className="title">{words.mapsUsingLayer}</h2>
              <div className="list" id="serverLayerMaps">
                {page.maps.map((use) => (
                  <div className="row" key={use.id} data-map={use.id}>
                    <span className="words">
                      {use.name}
                      <small>{use.line}</small>
                    </span>
                    <span className={`look-chip ${use.state}`}>{use.stateTitle}</span>
                  </div>
                ))}
              </div>
              <div className="foot-note">{words.onlyOwnMaps}</div>
            </>
          ) : null}
          {page.zooms || page.covers ? (
            <>
              <h2 className="title">{words.whatPublishes}</h2>
              <div className="list" id="serverLayerPublished">
                <Fact name={words.zooms} value={page.zooms ?? undefined} />
                <Fact name={words.covers} value={page.covers ?? undefined} />
              </div>
            </>
          ) : null}
          <div className="foot-note" id="serverLayerFootnote">
            {page.footnote}
          </div>
        </>
      )}
    </div>
  );
}

/** 188 The phone's New layer: an Esri layer by its number, any other by its address. */
function NewServerLayer({ server }: { server: Server }) {
  const words = useViewer((state) => state.words);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [asking, setAsking] = useState(false);
  const byNumber = server.kindID === "arcgis";
  const number = Number.parseInt(address.trim(), 10);
  const ready = byNumber ? Number.isInteger(number) && number >= 0 : address.trim() !== "";
  const add = async () => {
    setAsking(true);
    const typed = byNumber ? { name: name.trim(), number } : { name: name.trim(), address: address.trim() };
    if (await addServerLayer(server.id, typed)) {
      setName("");
      setAddress("");
    }
    setAsking(false);
  };
  return (
    <>
      <h2 className="title">{words.newLayer}</h2>
      <div className="card" id="serverNewLayer">
        <div className="field">
          <input
            type="text"
            id="serverNewLayerName"
            autoComplete="off"
            placeholder={words.name}
            aria-label={words.name}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <input
            type={byNumber ? "number" : "url"}
            id="serverNewLayerAddress"
            autoComplete="off"
            spellCheck={false}
            placeholder={byNumber ? "0" : server.address}
            aria-label={byNumber ? words.layerNumber : words.address}
            min={byNumber ? 0 : undefined}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
        </div>
      </div>
      <button
        type="button"
        className="action"
        id="serverNewLayerAdd"
        disabled={!ready || asking}
        onClick={() => void add()}
      >
        <Sym name="plus" />
        {words.add}
      </button>
    </>
  );
}

function LayersPart({ server }: { server: Server }) {
  const words = useViewer((state) => state.words);
  return (
    <div id="serverLayers">
      <h2 className="title">{words.whatServerHas}</h2>
      <div className="list">
        {server.rows.map((row, index) => (
          <RowLine key={index} row={row} server={server} />
        ))}
      </div>
      {server.takesLayers ? <NewServerLayer server={server} /> : null}
      {server.every?.length ? <AddEvery key={server.id} server={server} every={server.every} /> : null}
    </div>
  );
}

/** 406 The phone's Add every layer to: a new map or one of the maps, taken one way for all. */
function AddEvery({ server, every }: { server: Server; every: NonNullable<Server["every"]> }) {
  const words = useViewer((state) => state.words);
  const maps = useViewer((state) => state.device?.maps);
  const [take, setTake] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const way = every.find((each) => each.take?.id === take) ?? every[0]!;
  const add = async (map: string | null) => {
    setAdding(true);
    setSaid(null);
    const added = await addEveryServerLayer(server, way, map);
    setAdding(false);
    if (!added) return;
    setSaid(
      added.count
        ? filledIn(filledIn(words.everyAdded, "count", String(added.count)), "map", added.map)
        : filledIn(words.everyNothing, "map", added.map),
    );
  };
  return (
    <div id="serverAddEvery">
      {every.length > 1 ? (
        <>
          <h2 className="title">{words.takeThemAs}</h2>
          <div className="chips" role="group" aria-label={words.takeThemAs} id="serverEveryTakes">
            {every.map((each) => (
              <button
                key={each.take?.id}
                type="button"
                data-take={each.take?.id}
                aria-pressed={each === way}
                className={each === way ? "picked" : undefined}
                onClick={() => setTake(each.take?.id ?? null)}
              >
                {each.take?.title}
              </button>
            ))}
          </div>
          <div className="foot-note">{way.take?.explains}</div>
        </>
      ) : null}
      <h2 className="title">{words.addEveryLayer}</h2>
      <div className="list">
        <button type="button" className="row add" data-every-map="new" disabled={adding} onClick={() => void add(null)}>
          <Sym name="plus" />
          {words.newMap}
        </button>
        {(maps ?? [])
          .filter((map) => map.role !== "view" && !map.isLocked)
          .map((map) => (
            <button
              type="button"
              className="row add"
              key={map.id}
              data-every-map={map.id}
              disabled={adding}
              onClick={() => void add(map.id)}
            >
              <MarkTile symbol={map.symbol || "map"} tint={map.iconTintHex} />
              {map.name}
            </button>
          ))}
      </div>
      <div className="foot-note" id="serverEverySaid" role="status">
        {said ?? (every.length > 1 ? words.addEverySkips : words.addEveryNote)}
      </div>
    </div>
  );
}

function Fact({ name, value }: { name: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="row">
      <span className="words">
        <small>{name}</small>
        {value}
      </span>
    </div>
  );
}

/** 183 As the phone's Look: a name, a mark and its background, each saved as it is picked. */
export function LookCard({ server }: { server: Server }) {
  const words = useViewer((state) => state.words);
  const symbol = server.symbol || "server.rack";
  const tint = (server.iconTintHex ?? "").toUpperCase() || null;
  const symbols = [...new Set([symbol, ...listed(words.serverSymbols)])];
  const tints = listed(words.iconTints);
  if (tint && !tints.includes(tint)) tints.push(tint);
  return (
    <>
      <h2 className="title">{words.look}</h2>
      <div className="card" id="serverLook">
        <div className="field">
          <label htmlFor="serverName">{words.name}</label>
          <CommitField
            type="text"
            id="serverName"
            autoComplete="off"
            value={server.name}
            placeholder={server.name}
            onCommit={(name) => {
              if (name.trim()) void editServer(server.id, { name: name.trim() });
            }}
          />
        </div>
        <div className="field">
          <label>{words.icon}</label>
        </div>
        <div className="swatches" role="group" id="serverSymbols" aria-label={words.icon}>
          {symbols.map((name) => (
            <Swatch
              key={name}
              label={name}
              isPicked={name === symbol}
              tint={tint}
              data={{ "data-symbol": name }}
              onPick={() => void editServer(server.id, { symbol: name })}
            >
              <Sym name={name} />
            </Swatch>
          ))}
        </div>
        <div className="field">
          <label>{words.background}</label>
        </div>
        <div className="swatches" role="group" id="serverTints" aria-label={words.background}>
          <CommitField
            type="color"
            value={(tint ?? "#8E8E93").toLowerCase()}
            aria-label={words.pickColour}
            title={words.pickColour}
            onCommit={(hex) => void editServer(server.id, { tintHex: hex.toUpperCase() })}
          />
          <Swatch
            label={words["theme.auto"]}
            isPicked={!tint}
            onPick={() => void editServer(server.id, { tintHex: "" })}
          >
            <Sym name="wand.and.stars" />
          </Swatch>
          {tints.map((hex) => (
            <Swatch
              key={hex}
              label={hex}
              isPicked={hex === tint}
              tint={hex}
              data={{ "data-hex": hex }}
              onPick={() => void editServer(server.id, { tintHex: hex })}
            />
          ))}
        </div>
      </div>
    </>
  );
}

/** 183 The phone's Duplicate and Delete server; a second press deletes, as its row asks. */
function ServerActions({ server }: { server: Server }) {
  const words = useViewer((state) => state.words);
  const [asked, setAsked] = useState<string | null>(null);
  const isAsked = asked === server.id;
  return (
    <div className="list map-actions" id="serverActions">
      <button type="button" className="row add" id="duplicateServer" onClick={() => void duplicateServer(server.id)}>
        <span className="tile">
          <Sym name="plus.square.on.square" />
        </span>
        {words.duplicateServer}
      </button>
      <button
        type="button"
        className="row add danger"
        id="deleteServer"
        title={words.keptLayers}
        aria-label={`${isAsked ? words.tapAgainDelete : words.deleteServer} ${server.name}`}
        onClick={() => (isAsked ? void deleteServer(server.id) : setAsked(server.id))}
      >
        <span className="tile">
          <Sym name="trash" />
        </span>
        {isAsked ? words.tapAgainDelete : words.deleteServer}
        {isAsked ? <small>{words.keptLayers}</small> : null}
      </button>
    </div>
  );
}

type HeaderDraft = { name: string; value: string; isSet: boolean };

function draftOf(server: Server) {
  return {
    kind: server.kindID ?? "",
    address: server.address ?? "",
    referrer: server.referrer ?? "",
    headers: (server.headers ?? []).map((header): HeaderDraft => ({ ...header, value: "" })),
    login: server.login ?? null,
  };
}

/** 187 What a draft sends: a header left blank keeps the value the phone holds. */
export function formOf(draft: ReturnType<typeof draftOf>): ServerForm {
  return {
    kind: draft.kind,
    address: draft.address.trim(),
    referrer: draft.referrer.trim(),
    headers: draft.headers
      .filter((header) => header.name.trim())
      .map(({ name, value }) => (value ? { name: name.trim(), value } : { name: name.trim() })),
    login: draft.login?.isOn ? draft.login : null,
  };
}

/** 214 One empty list: a new `[]` each read made the store re-render without end. */
const NO_AGES: NonNullable<ServerList["cookieAges"]> = [];

/** 187 The server form's address, kind, headers and login; Save waits for the phone to read it. */
function ServerFormCard({ server }: { server: Server }) {
  const words = useViewer((state) => state.words);
  const ages = useViewer((state) => state.servers?.cookieAges ?? NO_AGES);
  const [draft, setDraft] = useState(() => draftOf(server));
  const [header, setHeader] = useState({ name: "", value: "" });
  const [saving, setSaving] = useState(false);
  const login: CookiePreflight = draft.login ?? NO_COOKIES;
  const changed = JSON.stringify(formOf(draft)) !== JSON.stringify(formOf(draftOf(server)));
  const setLogin = (next: CookiePreflight) => setDraft({ ...draft, login: next });
  const save = async () => {
    setSaving(true);
    await saveServerForm(server.id, formOf(draft));
    setSaving(false);
  };
  return (
    <>
      <h2 className="title">{words.serverForm}</h2>
      <div className="card" id="serverForm">
        <div className="field">
          <label htmlFor="serverFormKind">{words.kind}</label>
          <select
            id="serverFormKind"
            value={draft.kind}
            onChange={(event) => setDraft({ ...draft, kind: event.target.value })}
          >
            {SERVER_KINDS.map((each) => (
              <option key={each} value={each}>
                {words[`serverKind.${each}`]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="serverFormAddress">{words.address}</label>
          <input
            type="url"
            id="serverFormAddress"
            autoComplete="off"
            spellCheck={false}
            value={draft.address}
            onChange={(event) => setDraft({ ...draft, address: event.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="serverFormReferrer">{words.referrer}</label>
          <input
            type="url"
            id="serverFormReferrer"
            autoComplete="off"
            spellCheck={false}
            value={draft.referrer}
            onChange={(event) => setDraft({ ...draft, referrer: event.target.value })}
          />
        </div>
      </div>
      <h2 className="title">{words.headers}</h2>
      <div className="card" id="serverHeaders">
        {draft.headers.map((each, index) => (
          <div className="row header" key={each.name} data-header={each.name} data-set={each.isSet ? "" : undefined}>
            <span className="words">
              {each.name}
              <small>{each.isSet ? words.headerSaved : words.headerUnset}</small>
            </span>
            <input
              type="password"
              autoComplete="off"
              placeholder={words.headerValue}
              aria-label={`${each.name} ${words.headerValue}`}
              value={each.value}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  headers: draft.headers.map((one, at) => (at === index ? { ...one, value: event.target.value } : one)),
                })
              }
            />
            <button
              type="button"
              className="link"
              aria-label={`${words.remove} ${each.name}`}
              onClick={() => setDraft({ ...draft, headers: draft.headers.filter((_, at) => at !== index) })}
            >
              {words.remove}
            </button>
          </div>
        ))}
        <div className="row header-add">
          <input
            id="serverHeaderName"
            value={header.name}
            placeholder={words.headerName}
            aria-label={words.headerName}
            autoCapitalize="off"
            spellCheck={false}
            onChange={(event) => setHeader({ ...header, name: event.target.value })}
          />
          <input
            type="password"
            id="serverHeaderValue"
            value={header.value}
            autoComplete="off"
            placeholder={words.headerValue}
            aria-label={words.headerValue}
            onChange={(event) => setHeader({ ...header, value: event.target.value })}
          />
          <button
            type="button"
            className="link"
            id="serverHeaderAdd"
            disabled={
              !header.name.trim() ||
              draft.headers.some((one) => one.name.toLowerCase() === header.name.trim().toLowerCase())
            }
            onClick={() => {
              setDraft({
                ...draft,
                headers: [...draft.headers, { name: header.name.trim(), value: header.value, isSet: false }],
              });
              setHeader({ name: "", value: "" });
            }}
          >
            {words.addHeader}
          </button>
        </div>
        <div className="foot-note">{words.valuesStayPhone}</div>
      </div>
      <div className="card" id="serverLogin">
        <div className="row">
          <span className="words">
            {words.apiCookiesFirst}
            <small>{words.apiCookiesWhy}</small>
          </span>
          <Switch isOn={login.isOn} label={words.apiCookiesFirst} onChange={(isOn) => setLogin({ ...login, isOn })} />
        </div>
        {login.isOn ? (
          <>
            <div className="field">
              <label htmlFor="serverCookiePage">{words.apiCookiePage}</label>
              <input
                type="url"
                id="serverCookiePage"
                autoComplete="off"
                spellCheck={false}
                placeholder={words.apiSiteItself}
                value={login.page}
                onChange={(event) => setLogin({ ...login, page: event.target.value })}
              />
            </div>
            {ages.length ? (
              <div className="field">
                <label htmlFor="serverCookieAge">{words.apiCookieAge}</label>
                <select
                  id="serverCookieAge"
                  value={String(login.seconds)}
                  onChange={(event) => setLogin({ ...login, seconds: Number(event.target.value) })}
                >
                  {ages.map((age) => (
                    <option key={age.value} value={age.value}>
                      {age.title}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="foot-note">{words.apiCookiesSent}</div>
          </>
        ) : null}
      </div>
      <button
        type="button"
        className="action"
        id="serverFormSave"
        disabled={!changed || saving || !draft.address.trim()}
        onClick={() => void save()}
      >
        <Sym name="checkmark" />
        {saving ? words.testing : words.save}
      </button>
    </>
  );
}

function GeneralPart({ server }: { server: Server }) {
  const words = useViewer((state) => state.words);
  return (
    <div id="serverGeneral">
      <LookCard server={server} />
      {/* 214 TestFlight APCz: an API's connection is its layers', as its addresses are */}
      {server.kindID === "api" ? null : server.kindID && offers("serverReading") ? (
        <ServerFormCard key={JSON.stringify(draftOf(server))} server={server} />
      ) : (
        <>
          <h2 className="title">{words.address}</h2>
          <div className="list">
            <Fact name={words.address} value={server.address} />
            <Fact name={words.kind} value={server.kind} />
          </div>
        </>
      )}
      {server.facts?.length ? (
        <>
          <h2 className="title">{words.whatItSupports}</h2>
          <div className="list" id="serverFacts">
            {server.facts.map((fact) => (
              <Fact key={fact.name} name={fact.name} value={fact.value} />
            ))}
          </div>
        </>
      ) : null}
      <CreditsCard server={server} />
      <ServerActions server={server} />
    </div>
  );
}

const CREDIT_FIELDS = [
  ["holder", "creditHolder", "OpenStreetMap contributors"],
  ["work", "creditWork", "Aerial imagery 2024"],
  ["license", "creditLicence", "CC BY 4.0"],
  ["license_url", "creditLicenceLink", "https://creativecommons.org/licenses/by/4.0/"],
  ["source_url", "creditSourceLink", "https://example.org"],
] as const;

const NO_CREDIT: ServerCredit = { holder: "" };

/** 406 The phone's Credits; the site shows a kept one, as only the phone carries it into the maps' layers. */
function CreditsCard({ server }: { server: Server }) {
  const words = useViewer((state) => state.words);
  const kept = server.credit ?? null;
  // a holder is what makes a credit, so what is typed waits here for one
  const [draft, setDraft] = useState<Partial<ServerCredit> | null>(null);
  // a phone that keeps credits always says of iCloud too
  if (!offers("serverReading") || server.iCloud === undefined) {
    return kept ? (
      <>
        <h2 className="title">{words.creditsTitle}</h2>
        <div className="list" id="serverCredits">
          {CREDIT_FIELDS.map(([field, word]) => (
            <Fact key={field} name={words[word]} value={kept?.[field] ?? undefined} />
          ))}
        </div>
      </>
    ) : null;
  }
  const isOn = kept != null || draft != null;
  const shown: ServerCredit = kept ?? { ...(server.offeredCredit ?? NO_CREDIT), ...draft };
  const keep = async (change: Partial<ServerCredit>) => {
    const credit = { ...shown, ...change };
    if (!kept) setDraft({ ...draft, ...change });
    if (!kept && !credit.holder.trim()) return;
    if (await editServer(server.id, { credit })) setDraft(null);
  };
  return (
    <>
      <h2 className="title">{words.creditsTitle}</h2>
      <div className="card" id="serverCredits">
        <div className="row">
          <span className="words">
            {words.includeCredits}
            <small>{words.includeCreditsNote}</small>
          </span>
          <Switch
            isOn={isOn}
            label={words.includeCredits}
            onChange={(on) => {
              if (on) void keep({});
              else if (kept) void editServer(server.id, { credit: NO_CREDIT });
              else setDraft(null);
            }}
          />
        </div>
        {isOn ? (
          <>
            {CREDIT_FIELDS.map(([field, word, placeholder]) => (
              <div className="field" key={field}>
                <label htmlFor={`serverCredit_${field}`}>{words[word]}</label>
                <CommitField
                  type={field.endsWith("_url") ? "url" : "text"}
                  id={`serverCredit_${field}`}
                  autoComplete="off"
                  placeholder={placeholder}
                  value={shown[field] ?? ""}
                  onCommit={(typed) => void keep({ [field]: typed.trim() || (field === "holder" ? "" : null) })}
                />
              </div>
            ))}
            <div className="row">
              <span className="words">
                {words.creditCopyright}
                <small>{shown.copyright === false ? shown.holder : `\u00a9 ${shown.holder}`}</small>
              </span>
              <Switch
                isOn={shown.copyright !== false}
                label={words.creditCopyright}
                isLocked={!shown.holder.trim()}
                onChange={(on) => void keep({ copyright: on ? null : false })}
              />
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}

function SharingPart({ server }: { server: Server }) {
  const words = useViewer((state) => state.words);
  return (
    <div id="serverSharing">
      {server.iCloud ? (
        <div className="card" id="serverICloud">
          <div className="row">
            {server.iCloud === "device" ? (
              <span className="words">
                iCloud
                <small>{words.onlyThisDevice}</small>
              </span>
            ) : (
              <>
                <span className="words">
                  {words.carryInCloud}
                  <small>{words.carryInCloudNote}</small>
                </span>
                <Switch
                  isOn={server.iCloud === "on"}
                  label={words.carryInCloud}
                  onChange={(carried) => void editServer(server.id, { carried })}
                />
              </>
            )}
          </div>
        </div>
      ) : null}
      <button type="button" className="action" id="exportServer" onClick={() => void exportServer(server.id)}>
        <Sym name="square.and.arrow.up" />
        {words.export}
      </button>
    </div>
  );
}
