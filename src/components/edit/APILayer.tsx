"use client";

import { useState } from "react";
import {
  addressIn,
  AVALANCHE_LABELS,
  avalancheOf,
  type AvalancheReading,
  bulletinRegions,
  isBulletins,
  labelsOf,
  LEVEL_PARTS,
  LEVEL_WORDS,
  languageOf,
  languagesOf,
  readingBulletins,
  readingNoBulletins,
} from "@/lib/avalanche";
import { NO_COOKIES, newDetailRow, rowChanged, shows, shownSwitched } from "@/lib/api";
import type { APIChoice, APIDetailRow, APIRead, APIReading, CookiePreflight, DetailsLayout } from "@/lib/types";
import {
  isStationNetwork,
  readingNoStations,
  readingStations,
  STATION_SHOWN,
  STATION_WORDS,
  stationShown,
  type StationShown,
} from "@/lib/weather";
import { addAPI, readAPI, useViewer } from "@/store/viewer";
import { APIKeys } from "./APIKeys";
import { APIPoints } from "./APIPoints";
import { DetailsLayoutPanel } from "./DetailsLayoutPanel";
import { Sym } from "../ui/Sym";
import { Switch } from "../ui/Switch";

const PARTS = ["source", "details", "styling"] as const;
type Part = (typeof PARTS)[number];
const PART_WORDS = { source: "apiSource", details: "apiDetails", styling: "apiStyling" } as const;

function KeyPicker({
  id,
  label,
  value,
  keys,
  onPick,
  offersNone = false,
}: {
  id: string;
  label: string;
  value: string;
  keys: string[];
  onPick: (key: string) => void;
  offersNone?: boolean;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onPick(event.target.value)}>
        {offersNone || !keys.includes(value) ? <option value="">—</option> : null}
        {keys.map((key) => (
          <option key={key} value={key}>
            {key || "·"}
          </option>
        ))}
      </select>
    </div>
  );
}

function ChoicePicker({
  id,
  label,
  value,
  choices,
  onPick,
}: {
  id: string;
  label: string;
  value: string;
  choices: APIChoice[];
  onPick: (value: string) => void;
}) {
  const detail = choices.find((choice) => choice.value === value)?.detail;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onPick(event.target.value)}>
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.title}
          </option>
        ))}
      </select>
      {detail ? <small>{detail}</small> : null}
    </div>
  );
}

/** 3397 The cookie page asked before the address, and a cookie typed as the phone's header row. */
function Cookies({
  cookies,
  onCookies,
  cookie,
  onCookie,
  read,
}: {
  cookies: CookiePreflight;
  onCookies: (cookies: CookiePreflight) => void;
  cookie: string;
  onCookie: (cookie: string) => void;
  read: APIRead | null;
}) {
  const words = useViewer((state) => state.words);
  const ages = read?.choices?.cookieAges ?? [];
  return (
    <div className="card" id="apiCookieCard">
      <div className="row">
        <span className="words">
          {words.apiCookiesFirst}
          <small>{words.apiCookiesWhy}</small>
        </span>
        <Switch
          isOn={cookies.isOn}
          label={words.apiCookiesFirst}
          onChange={(isOn) => onCookies({ ...cookies, isOn })}
        />
      </div>
      {cookies.isOn ? (
        <>
          <div className="field">
            <label htmlFor="apiCookiePage">{words.apiCookiePage}</label>
            <input
              type="url"
              id="apiCookiePage"
              autoComplete="off"
              spellCheck={false}
              placeholder={words.apiSiteItself}
              value={cookies.page}
              onChange={(event) => onCookies({ ...cookies, page: event.target.value })}
            />
          </div>
          {ages.length ? (
            <ChoicePicker
              id="apiCookieAge"
              label={words.apiCookieAge}
              value={String(cookies.seconds)}
              choices={ages}
              onPick={(seconds) => onCookies({ ...cookies, seconds: Number(seconds) })}
            />
          ) : null}
          <div className="foot-note">{words.apiCookiesSent}</div>
        </>
      ) : null}
      <div className="field">
        <label htmlFor="apiCookie">Cookie</label>
        <input
          type="password"
          id="apiCookie"
          autoComplete="off"
          spellCheck={false}
          placeholder={read?.keepsCookie ? words.apiCookieKept : "name=value"}
          value={cookie}
          onChange={(event) => onCookie(event.target.value)}
        />
      </div>
    </div>
  );
}

/** 3397 The sheet's own Details rows, each a name and a key's value. */
function DetailRows({ rows, onRows }: { rows: APIDetailRow[]; onRows: (rows: APIDetailRow[]) => void }) {
  const words = useViewer((state) => state.words);
  return (
    <>
      <h2 className="title">{words.apiDetails}</h2>
      <div className="card" id="apiRows">
        {rows.map((row) => (
          <div className="field" key={row.id} data-row={row.id}>
            <input
              type="text"
              aria-label={words.name}
              placeholder={words.name}
              value={row.title}
              onChange={(event) => onRows(rowChanged(rows, row.id, { title: event.target.value }))}
            />
            <input
              type="text"
              aria-label={words.apiRowValue}
              placeholder="{key}"
              value={row.value}
              spellCheck={false}
              onChange={(event) => onRows(rowChanged(rows, row.id, { value: event.target.value }))}
            />
            <button
              type="button"
              aria-label={words.apiRemoveRow}
              title={words.apiRemoveRow}
              onClick={() => onRows(rows.filter((each) => each.id !== row.id))}
            >
              <Sym name="minus.circle" />
            </button>
          </div>
        ))}
        <button type="button" className="row add" id="apiAddRow" onClick={() => onRows([...rows, newDetailRow()])}>
          <Sym name="plus" />
          {words.apiAddRow}
        </button>
      </div>
    </>
  );
}

/** 171 The two pages of the answer a phone from the Points item sends it for, reached from the form's Details. */
function Explore({ onOpen }: { onOpen: (page: "points" | "keys") => void }) {
  const words = useViewer((state) => state.words);
  return (
    <div className="card" id="apiExplorer">
      <button type="button" className="row" id="apiExplore" onClick={() => onOpen("points")}>
        <span className="words">
          {words.apiExplore}
          <small>{words.apiExploreNote}</small>
        </span>
        <Sym name="chevron.right" />
      </button>
      <button type="button" className="row" id="apiKeysFilter" onClick={() => onOpen("keys")}>
        <span className="words">
          {words.apiKeysFilter}
          <small>{words.apiKeysFilterNote}</small>
        </span>
        <Sym name="chevron.right" />
      </button>
    </div>
  );
}

/** 234 A station network asks only what its stations show, as the app's Add layer. */
export function Stations({ shown, onShown }: { shown: StationShown; onShown: (shown: StationShown) => void }) {
  const words = useViewer((state) => state.words);
  return (
    <>
      <h2 className="title">{words.stationsShow}</h2>
      <div className="card" id="apiStations" role="radiogroup" aria-label={words.stationsShow}>
        {STATION_SHOWN.map((each) => (
          <button
            key={each}
            type="button"
            className="row"
            role="radio"
            aria-checked={each === shown}
            data-shown={each}
            onClick={() => onShown(each)}
          >
            <span className="words">{words[STATION_WORDS[each]]}</span>
            {each === shown ? <Sym name="checkmark" /> : null}
          </button>
        ))}
      </div>
      <div className="foot-note">{words.stationsNote}</div>
    </>
  );
}

/** The language in the reader's own words, its code where the browser has no name. */
function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(undefined, { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** AVB-010C A bulletin layer asks what its regions show, their marks and the language, as the app. */
export function Bulletins({
  avalanche,
  onAvalanche,
  address,
  onAddress,
}: {
  avalanche: AvalancheReading;
  onAvalanche: (avalanche: AvalancheReading) => void;
  address: string;
  onAddress?: (address: string) => void;
}) {
  const words = useViewer((state) => state.words);
  const languages = languagesOf(address) ?? [];
  const labels = labelsOf(avalanche);
  return (
    <>
      <h2 className="title">{words.avalancheShow}</h2>
      <div className="card" id="apiAvalanche" role="radiogroup" aria-label={words.avalancheShow}>
        {LEVEL_PARTS.map((each) => (
          <button
            key={each}
            type="button"
            className="row"
            role="radio"
            aria-checked={each === avalanche.shown}
            data-level={each}
            onClick={() => onAvalanche({ ...avalanche, shown: each })}
          >
            <span className="words">{words[LEVEL_WORDS[each] as keyof typeof words]}</span>
            {each === avalanche.shown ? <Sym name="checkmark" /> : null}
          </button>
        ))}
      </div>
      <div className="card">
        <div className="field">
          <label htmlFor="avalancheLabels">{words.avalancheMarks}</label>
          <select
            id="avalancheLabels"
            value={labels}
            onChange={(event) => onAvalanche({ ...avalanche, labels: event.target.value === "icon" ? null : "number" })}
          >
            {AVALANCHE_LABELS.map((each) => (
              <option key={each} value={each}>
                {each === "icon" ? words.avalancheIcon : words.avalancheNumber}
              </option>
            ))}
          </select>
        </div>
        {onAddress && languages.length > 1 ? (
          <div className="field">
            <label htmlFor="avalancheLanguage">{words.avalancheLanguage}</label>
            <select
              id="avalancheLanguage"
              value={languageOf(address) ?? ""}
              onChange={(event) => onAddress(addressIn(address, event.target.value))}
            >
              {languages.map((code) => (
                <option key={code} value={code}>
                  {languageName(code)}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
      <div className="foot-note">{words.avalancheNote}</div>
    </>
  );
}

function Refresh({
  reading,
  choices,
  amend,
}: {
  reading: APIReading;
  choices: APIRead["choices"];
  amend: (change: Partial<APIReading>) => void;
}) {
  const words = useViewer((state) => state.words);
  if (!choices) return null;
  return (
    <>
      <h2 className="title">{words.apiAsksAgain}</h2>
      <div className="card">
        <ChoicePicker
          id="apiRefresh"
          label={words.apiRefresh}
          value={String(reading.refreshSeconds ?? 0)}
          choices={choices.refresh}
          onPick={(seconds) => amend({ refreshSeconds: Number(seconds) || null })}
        />
      </div>
    </>
  );
}

function Details({
  read,
  reading,
  pick,
  amend,
  address,
  onAddress,
  layOut,
}: {
  read: APIRead;
  reading: APIReading;
  pick: (change: Partial<APIReading>) => void;
  amend: (change: Partial<APIReading>) => void;
  address: string;
  onAddress: (address: string) => void;
  layOut: (query: Record<string, string>) => void;
}) {
  const words = useViewer((state) => state.words);
  const [page, setPage] = useState<"form" | "points" | "keys" | "layout">("form");
  const shown = stationShown(reading);
  const avalanche = avalancheOf(reading);
  if (avalanche) {
    return (
      <>
        <Bulletins
          avalanche={avalanche}
          onAvalanche={(each) => amend(readingBulletins(reading, each))}
          address={address}
          onAddress={onAddress}
        />
        <Refresh reading={reading} choices={read.choices} amend={amend} />
      </>
    );
  }
  if (shown) {
    return (
      <>
        <Stations shown={shown} onShown={(each) => amend(readingStations(reading, each))} />
        <Refresh reading={reading} choices={read.choices} amend={amend} />
        <DetailRows rows={reading.detailRows ?? []} onRows={(detailRows) => amend({ detailRows })} />
        <TappedPoint read={read} onOpen={() => setPage("layout")} />
      </>
    );
  }
  if (page === "layout" && read.layout?.layout) {
    return <LayoutPage layout={read.layout.layout} onSend={layOut} onDone={() => setPage("form")} />;
  }
  if (page === "points" && read.answer !== undefined) {
    return <APIPoints answer={read.answer} reading={reading} pick={pick} onDone={() => setPage("form")} />;
  }
  if (page === "keys" && read.answer !== undefined) {
    return <APIKeys read={read} reading={reading} pick={pick} onDone={() => setPage("form")} />;
  }
  const keys = read.keys;
  const choices = read.choices;
  return (
    <>
      <h2 className="title">{words.apiAnswers}</h2>
      <div className="card">
        <KeyPicker
          id="apiItemsPath"
          label={words.itemsPath}
          value={reading.itemsPath}
          keys={read.paths}
          onPick={(itemsPath) => pick({ itemsPath, latitudeKey: "", longitudeKey: "", positionKey: "", shownKeys: [] })}
        />
        {choices ? (
          <ChoicePicker
            id="apiSpelling"
            label={words.coordinates}
            value={reading.spelling}
            choices={choices.spellings}
            onPick={(spelling) => pick({ spelling })}
          />
        ) : null}
        {reading.spelling === "position" ? (
          <>
            <KeyPicker
              id="apiPosition"
              label={words.bothIn}
              value={reading.positionKey}
              keys={keys}
              onPick={(positionKey) => pick({ positionKey, positionOrder: null })}
            />
            {choices ? (
              <ChoicePicker
                id="apiOrder"
                label={words.apiOrder}
                value={reading.positionOrder ?? ""}
                choices={choices.orders}
                onPick={(positionOrder) => pick({ positionOrder })}
              />
            ) : null}
          </>
        ) : (
          <>
            <KeyPicker
              id="apiLatitude"
              label={words.latitude}
              value={reading.latitudeKey}
              keys={keys}
              onPick={(latitudeKey) => pick({ latitudeKey })}
            />
            <KeyPicker
              id="apiLongitude"
              label={words.longitude}
              value={reading.longitudeKey}
              keys={keys}
              onPick={(longitudeKey) => pick({ longitudeKey })}
            />
          </>
        )}
        <KeyPicker
          id="apiName"
          label={words.name}
          value={reading.nameKey ?? ""}
          keys={keys}
          offersNone
          onPick={(nameKey) => pick({ nameKey: nameKey || null })}
        />
        <KeyPicker
          id="apiColourKey"
          label={words.apiColour}
          value={reading.colourKey ?? ""}
          keys={keys}
          offersNone
          onPick={(colourKey) => pick({ colourKey: colourKey || null })}
        />
        <KeyPicker
          id="apiImageKey"
          label={words.apiPicture}
          value={reading.imageKey ?? ""}
          keys={keys}
          offersNone
          onPick={(imageKey) => pick({ imageKey: imageKey || null })}
        />
      </div>
      {read.answer !== undefined ? <Explore onOpen={setPage} /> : null}
      <h2 className="title">{words.apiTapShows}</h2>
      <div className="card" id="apiShown">
        {keys.map((key) => (
          <div className="row" key={key} data-shown-key={key}>
            <span className="words">
              {key}
              {read.samples?.[key] ? <small>{read.samples[key]}</small> : null}
            </span>
            <Switch
              isOn={shows(reading, key)}
              label={key}
              onChange={(isOn) => pick({ shownKeys: shownSwitched(reading, keys, key, isOn) })}
            />
          </div>
        ))}
      </div>
      <DetailRows rows={reading.detailRows ?? []} onRows={(detailRows) => amend({ detailRows })} />
      <Refresh reading={reading} choices={choices} amend={amend} />
      <TappedPoint read={read} onOpen={() => setPage("layout")} />
    </>
  );
}

/** 296 How a tapped point's sheet is laid out, set before the layer is added, as the app's Add layer. */
function TappedPoint({ read, onOpen }: { read: APIRead; onOpen: () => void }) {
  const words = useViewer((state) => state.words);
  const layout = read.layout?.layout;
  if (!layout) return null;
  return (
    <>
      <h2 className="title">{words.apiTappedPoint}</h2>
      <div className="card" id="apiTapped">
        <button type="button" className="row" id="apiDetailsLayout" onClick={onOpen}>
          <span className="words">
            {words.apiDetails}
            <small>{layout.words.used}</small>
          </span>
          <Sym name="chevron.right" />
        </button>
      </div>
    </>
  );
}

/** 296 The layout's own page: the Details editor, its steps kept here until the layer is added. */
function LayoutPage({
  layout,
  onSend,
  onDone,
}: {
  layout: DetailsLayout;
  onSend: (query: Record<string, string>) => void;
  onDone: () => void;
}) {
  const words = useViewer((state) => state.words);
  return (
    <div id="apiLayout">
      <h2 className="title">{words.apiTappedPoint}</h2>
      <DetailsLayoutPanel layout={layout} scoped={(query) => query} onSend={onSend} />
      <button type="button" className="action" id="apiLayoutDone" onClick={onDone}>
        {words.done}
      </button>
    </div>
  );
}

/** 234 A station network's answer is read as its stations, snow depth first. */
export function withStations(read: APIRead | null): APIRead | null {
  if (!read?.reading || read.answer === undefined) return read;
  const network = isStationNetwork(read.answer);
  const shown = stationShown(read.reading);
  if (network) return { ...read, reading: readingStations(read.reading, shown ?? "snowDepth") };
  return shown ? { ...read, reading: readingNoStations(read.reading) } : read;
}

/** AVB-010C Bulletins are read as their regions, coloured by the day's highest level. */
export function withBulletins(read: APIRead | null): APIRead | null {
  if (!read?.reading || read.answer === undefined) return read;
  const avalanche = avalancheOf(read.reading);
  if (isBulletins(read.answer)) {
    return { ...read, reading: readingBulletins(read.reading, avalanche ?? { shown: "highest" }) };
  }
  return avalanche ? { ...read, reading: readingNoBulletins(read.reading) } : read;
}

/** Whether the read draws anything: points, or the regions its bulletins name. */
export const drawsPlaces = (read: APIRead) =>
  read.points > 0 || (avalancheOf(read.reading) !== null && bulletinRegions(read.answer) > 0);

/** 3003: an API read on the phone, its keys guessed there and picked here; 3397 in the phone's three parts. */
export function APILayer({ start = "" }: { start?: string } = {}) {
  const words = useViewer((state) => state.words);
  const [part, setPart] = useState<Part>("source");
  const [address, setAddress] = useState(start);
  const [cookies, setCookies] = useState<CookiePreflight>(NO_COOKIES);
  const [cookie, setCookie] = useState("");
  const [name, setName] = useState("");
  const [tint, setTint] = useState<string | null>(null);
  const [read, setRead] = useState<APIRead | null>(null);
  // 296 the Details layout's steps, replayed by the phone on each read and on adding
  const [ops, setOps] = useState<Record<string, string>[]>([]);
  const ask = { cookies, cookie, ops };
  const reading = read?.reading;
  const taken = (answer: APIRead | null) =>
    // 171 the answer is sent once; a read that asks again about it does not need it back
    setRead((held) =>
      withBulletins(
        withStations(
          answer && answer.answer === undefined && held?.answer !== undefined
            ? { ...answer, answer: held.answer }
            : answer,
        ),
      ),
    );
  const askAgain = async (asked?: APIReading | null, at = address) => {
    const answer = await readAPI(at.trim(), asked, ask);
    taken(answer);
    return answer;
  };
  // 296 a block the page adds is named here, so the steps replay to the same layout
  const layOut = async (query: Record<string, string>) => {
    const step = query.details === "add" && !query.id ? { ...query, id: crypto.randomUUID().toUpperCase() } : query;
    const next = [...ops, step];
    const answer = await readAPI(address.trim(), reading, { ...ask, ops: next });
    if (!answer) return;
    setOps(next);
    taken(answer);
  };
  // another language is another answer, so the held one is not kept for it
  const reaskAt = async (asked: string) => {
    setAddress(asked);
    setRead(null);
    await askAgain(reading, asked);
  };
  const pick = (change: Partial<APIReading>) => {
    if (reading) void askAgain({ ...reading, ...change });
  };
  const amend = (change: Partial<APIReading>) => {
    if (read && reading) setRead({ ...read, reading: { ...reading, ...change } });
  };
  return (
    <>
      <h2 className="title">{words.apiLayers}</h2>
      <div className="chips" role="tablist" aria-label={words.apiLayers} id="apiParts">
        {PARTS.map((each) => (
          <button
            key={each}
            type="button"
            role="tab"
            aria-selected={each === part}
            data-part={each}
            className={each === part ? "picked" : undefined}
            onClick={() => setPart(each)}
          >
            {words[PART_WORDS[each]]}
          </button>
        ))}
      </div>
      {part === "source" ? (
        <>
          <div className="card" id="apiCard">
            <div className="field">
              <input
                type="url"
                id="apiAddress"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://…"
                aria-label={words.apiAddress}
                value={address}
                onChange={(event) => {
                  setAddress(event.target.value);
                  setRead(null);
                }}
              />
            </div>
          </div>
          <Cookies cookies={cookies} onCookies={setCookies} cookie={cookie} onCookie={setCookie} read={read} />
          <button
            type="button"
            className="action"
            id="readAPI"
            disabled={!address.trim()}
            onClick={async () => {
              if (await askAgain(reading)) setPart("details");
            }}
          >
            {words.apiRead}
          </button>
        </>
      ) : null}
      {part === "details" ? (
        read && reading ? (
          <Details
            read={read}
            reading={reading}
            pick={pick}
            amend={amend}
            address={address}
            onAddress={(asked) => void reaskAt(asked)}
            layOut={(query) => void layOut(query)}
          />
        ) : (
          <div className="foot-note">{words.apiReadFirst}</div>
        )
      ) : null}
      {part === "styling" ? (
        <div className="card">
          <div className="field">
            <label htmlFor="apiLayerName">{words.name}</label>
            <input
              type="text"
              id="apiLayerName"
              autoComplete="off"
              placeholder={read?.name ?? ""}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="row value">
            <span className="swatches">
              <input
                type="color"
                id="apiTint"
                aria-label={words.apiColour}
                title={words.pickColour}
                value={(tint ?? "#8E8E93").toLowerCase()}
                onChange={(event) => setTint(event.target.value.toUpperCase())}
              />
              {tint ? (
                <button
                  type="button"
                  id="apiTintAuto"
                  aria-label={words["theme.auto"]}
                  title={words["theme.auto"]}
                  onClick={() => setTint(null)}
                >
                  <Sym name="wand.and.stars" />
                </button>
              ) : null}
            </span>
            <span className="words">{words.apiColour}</span>
          </div>
        </div>
      ) : null}
      {read && reading ? (
        <>
          <div className="foot-note" id="apiSaid">
            {read.said}
          </div>
          <button
            type="button"
            className="action"
            id="addAPI"
            disabled={!drawsPlaces(read)}
            onClick={() => void addAPI(address.trim(), reading, name.trim() || read.name, { ...ask, tint })}
          >
            <Sym name="plus" />
            {words.add}
          </button>
        </>
      ) : null}
    </>
  );
}
