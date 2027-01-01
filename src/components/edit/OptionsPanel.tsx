"use client";

import { type CSSProperties, createContext, useContext, useEffect, useId, useState } from "react";
import type { DetailsLayout, LayerTest, OptionSection, RoadSigns, ServerLookAsk } from "@/lib/types";
import { assetUses } from "@/lib/assets";
import { COUNTRY_LIMIT, countriesAfter, listedCountries, pickedCountries } from "@/lib/shown-in";
import { go, iconURL, loadRoadSigns, setDrawn, testLayer, useViewer } from "@/store/viewer";
import { CommitField } from "../ui/CommitField";
import {
  type Aspect,
  ASPECT_WORDS,
  aspectsOffered,
  colourTitleKey,
  drawsPoints,
  markOf,
  offeredSections,
} from "@/lib/markers";
import { DetailsLayoutPanel } from "./DetailsLayoutPanel";
import { AppearanceRow } from "./LayerPage";
import { LayerCoverage } from "./LayerCoverage";
import { inPart, isAppearance, type LayerPart } from "@/lib/layer-parts";
import { MarkSymbols } from "./MarkSymbols";
import { ServerLookBanner, ServerLookReview } from "./ServerLook";
import { Switch } from "../ui/Switch";
import { useSentValue } from "./useSentCard";
import { Sym } from "../ui/Sym";
import { ground } from "../ui/ground";

type Scoped = (query: Record<string, string>) => Record<string, string>;

/** A layer's colour: automatic, the palette, or any colour. */
function ColourSwatches({ section, pick }: { section: OptionSection; pick: (hex: string) => void }) {
  const words = useViewer((state) => state.words);
  const worn = (section.value ?? "").toUpperCase() || null;
  const hexes = [...(section.palette ?? [])];
  if (worn && !hexes.includes(worn)) hexes.push(worn);
  return (
    <div className="swatches" role="group" aria-label={section.title}>
      <CommitField
        type="color"
        value={(worn ?? section.automatic ?? "#8E8E93").toLowerCase()}
        aria-label={words.pickColour}
        title={words.pickColour}
        onCommit={(hex) => pick(hex.toUpperCase())}
      />
      <button
        type="button"
        aria-label={words["theme.auto"]}
        title={words["theme.auto"]}
        aria-pressed={!worn}
        data-hex=""
        style={ground(section.automatic)}
        onClick={worn ? () => pick("") : undefined}
      >
        <Sym name="wand.and.stars" />
      </button>
      {hexes.map((hex) => (
        <button
          key={hex}
          type="button"
          aria-label={hex}
          title={hex}
          aria-pressed={hex === worn}
          data-hex={hex}
          style={{ backgroundColor: hex }}
          onClick={hex === worn ? undefined : () => pick(hex)}
        />
      ))}
    </div>
  );
}

/** A number between the slider's two ends, sent once it is let go. */
function Slider({ section, send }: { section: OptionSection; send: (value: string) => void }) {
  const [least, most, step] = section.range ?? [0, 1, 0.1];
  return (
    <div className="field slider">
      <CommitField
        type="range"
        min={least}
        max={most}
        step={step}
        value={section.value ?? String(least)}
        aria-label={section.title}
        onCommit={send}
      />
      <div className="ends">
        <small>{section.ends?.[0]}</small>
        <small>{section.ends?.[1]}</small>
      </div>
    </div>
  );
}

/** 273: the zooms a layer is drawn at, `<from>-<to>`; the two ends never cross. */
function ZoomRange({ section, send }: { section: OptionSection; send: (value: string) => void }) {
  const [least = 0, most = 22] = section.range ?? [];
  const [zooms, sendZooms] = useSentValue(section.value ?? "", send);
  const [from, to] = zooms.split("-").map(Number);
  const lower = from !== undefined && Number.isInteger(from) ? from : least;
  const upper = to !== undefined && Number.isInteger(to) ? to : most;
  const levels = Array.from({ length: most - least + 1 }, (_, index) => least + index);
  const end = (label: string | undefined, value: number, pick: (zoom: number) => string) => (
    <select aria-label={label} value={value} onChange={(event) => sendZooms(pick(Number(event.target.value)))}>
      {levels.map((zoom) => (
        <option key={zoom} value={zoom}>
          {zoom}
        </option>
      ))}
    </select>
  );
  return (
    <div className="row zooms">
      {end(section.ends?.[0], lower, (zoom) => `${zoom}-${Math.max(zoom, upper)}`)}
      <span aria-hidden="true">–</span>
      {end(section.ends?.[1], upper, (zoom) => `${Math.min(lower, zoom)}-${zoom}`)}
    </div>
  );
}

/** LMK-004C: the countries a layer is drawn in; none picked draws it everywhere. */
function ShownIn({ section, send }: { section: OptionSection; send: (value: string) => void }) {
  const words = useViewer((state) => state.words);
  const [query, setQuery] = useState("");
  const [codes, sendCodes] = useSentValue(section.value ?? "", send);
  const picked = pickedCountries(codes);
  const isFull = picked.length >= COUNTRY_LIMIT;
  return (
    <>
      <div className="field">
        <input
          type="search"
          autoComplete="off"
          placeholder={words["search.country"]}
          aria-label={words["search.country"]}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {listedCountries(section.options ?? [], codes, query).map((country) => {
        const isOn = picked.includes(country.id);
        return (
          <div className="row" key={country.id} data-country={country.id}>
            <span className="words">
              {country.detail ? `${country.detail} ` : ""}
              {country.title}
            </span>
            <Switch
              isOn={isOn}
              label={country.title}
              isLocked={!isOn && isFull}
              onChange={(on) => sendCodes(countriesAfter(codes, country.id, on))}
            />
          </div>
        );
      })}
    </>
  );
}

/** The narrowing's values: each drawn or not and, given a palette, its own colour. */
function Values({ section, scoped }: { section: OptionSection; scoped: Scoped }) {
  const words = useViewer((state) => state.words);
  const tint = (value: string, ink: string) => setDrawn(scoped({ valueTint: value, ink }));
  return (
    <>
      <div className="row">
        <span className="words" />
        <button
          type="button"
          className="link"
          data-all={section.value}
          onClick={() => setDrawn(scoped({ allValuesShown: section.value ?? "1" }))}
        >
          {section.label}
        </button>
      </div>
      {(section.items ?? []).map((item) => (
        <div className="row value" key={item.id}>
          {section.palette ? (
            <span className="swatches">
              <CommitField
                type="color"
                value={(item.light || "#8E8E93").toLowerCase()}
                aria-label={item.title}
                title={words.pickColour}
                onCommit={(hex) => tint(item.id, hex.toUpperCase())}
              />
              {item.light ? (
                <button
                  type="button"
                  aria-label={words["theme.auto"]}
                  title={words["theme.auto"]}
                  onClick={() => tint(item.id, "")}
                >
                  <Sym name="wand.and.stars" />
                </button>
              ) : null}
            </span>
          ) : null}
          <span className="words">{item.title}</span>
          <Switch
            isOn={item.isOn}
            label={item.title}
            onChange={(isOn) => setDrawn(scoped({ valueShown: item.id, valueOn: isOn ? "1" : "0" }))}
          />
        </div>
      ))}
    </>
  );
}

/** 69 The signs' key: one country at a time, found by its name, its signs as the phone draws them. */
function SignKey({ section }: { section: OptionSection }) {
  const [country, setCountry] = useState<string | undefined>();
  const [query, setQuery] = useState("");
  const [key, setKey] = useState<RoadSigns | null>(null);
  useEffect(() => {
    let current = true;
    void loadRoadSigns({ country, q: query }).then((read) => {
      if (current && read) setKey(read);
    });
    return () => {
      current = false;
    };
  }, [country, query]);
  return (
    <div className="sign-key" data-country={key?.country ?? ""}>
      <div className="field">
        <input
          type="search"
          value={query}
          placeholder={section.label}
          aria-label={section.label}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="sign-countries" role="group" aria-label={section.title}>
        {(key?.countries ?? []).map((option) => (
          <button
            key={option.id}
            type="button"
            className="chip"
            aria-pressed={option.id === key?.country}
            data-code={option.id}
            onClick={() => setCountry(option.id)}
          >
            {option.title}
          </button>
        ))}
      </div>
      <ul className="sign-grid" aria-label={key?.countryName}>
        {(key?.signs ?? []).map((sign) => (
          <li key={sign.id} data-sign={sign.id}>
            <span className="sign" aria-hidden="true" style={{ backgroundImage: `url("${iconURL(sign.id)}")` }} />
            <span>{sign.title}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** An address, or with `keys` a template whose `{key}` the layer's keys are offered for. */
function TextField({ section, send }: { section: OptionSection; send: (text: string) => void }) {
  const keysID = useId();
  const keys = section.keys;
  return (
    <div className="field">
      <CommitField
        type={keys ? "text" : "url"}
        value={section.value ?? ""}
        aria-label={section.title || section.key}
        spellCheck={false}
        autoCapitalize="off"
        list={keys ? keysID : undefined}
        onCommit={send}
      />
      {keys ? (
        <datalist id={keysID}>
          {keys.map((one) => (
            <option key={one} value={`{${one}}`} />
          ))}
        </datalist>
      ) : null}
    </div>
  );
}

/** 60 The headers a layer sends: a value is set here, never read back, as the phone keeps keys. */
function Headers({ section, scoped }: { section: OptionSection; scoped: Scoped }) {
  const words = useViewer((state) => state.words);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const listID = `headers-${scoped({}).layer ?? ""}`;
  const add = async () => {
    if (!name.trim()) return;
    await setDrawn(scoped({ header: name.trim(), headerValue: value }));
    setName("");
    setValue("");
  };
  return (
    <>
      {(section.items ?? []).map((item) => (
        <div className="row header" key={item.id} data-header={item.id} data-set={item.isOn ? "" : undefined}>
          <span className="words">
            {item.title}
            <small>{item.detail}</small>
          </span>
          <CommitField
            type="password"
            value=""
            autoComplete="off"
            placeholder={words.headerValue}
            aria-label={`${item.title} ${words.headerValue}`}
            onCommit={(text) => setDrawn(scoped({ header: item.id, headerValue: text }))}
          />
          <button
            type="button"
            className="link"
            aria-label={`${words.remove} ${item.title}`}
            onClick={() => setDrawn(scoped({ removeHeader: item.id }))}
          >
            {words.remove}
          </button>
        </div>
      ))}
      <div className="row header-add">
        <input
          list={listID}
          value={name}
          placeholder={words.headerName}
          aria-label={words.headerName}
          autoCapitalize="off"
          spellCheck={false}
          onChange={(event) => setName(event.target.value)}
        />
        <datalist id={listID}>
          {(section.options ?? []).map((option) => (
            <option key={option.id} value={option.id}>
              {option.detail}
            </option>
          ))}
        </datalist>
        <input
          type="password"
          value={value}
          autoComplete="off"
          placeholder={words.headerValue}
          aria-label={words.headerValue}
          onChange={(event) => setValue(event.target.value)}
        />
        <button type="button" className="link" disabled={!name.trim()} onClick={() => void add()}>
          {section.label}
        </button>
      </div>
    </>
  );
}

/** 283 LK1: each link with what it reads and Remove, then the map's other layers to link. */
function Links({ section, scoped }: { section: OptionSection; scoped: Scoped }) {
  const words = useViewer((state) => state.words);
  const layers = section.options ?? [];
  return (
    <>
      {(section.items ?? []).map((item) => (
        <div className="row link" key={item.id} data-link={item.id} data-missing={item.isOn ? undefined : ""}>
          <span className="words">
            {item.title}
            <small>{item.detail}</small>
          </span>
          <button
            type="button"
            className="link"
            aria-label={`${words.remove} ${item.title}`}
            onClick={() => setDrawn(scoped({ removeLink: item.id }))}
          >
            {words.remove}
          </button>
        </div>
      ))}
      {layers.length ? (
        <div className="field">
          <select
            aria-label={section.label}
            value=""
            onChange={(event) => event.target.value && setDrawn(scoped({ addLink: event.target.value }))}
          >
            <option value="">{section.label}</option>
            {layers.map((layer) => (
              <option key={layer.id} value={layer.id}>
                {layer.title}
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </>
  );
}

/** 283 LK4: a colour per value of the value key, (empty) among them, and a value to add. */
function ValueColours({ section, scoped }: { section: OptionSection; scoped: Scoped }) {
  const words = useViewer((state) => state.words);
  const [value, setValue] = useState("");
  const tint = (picked: string, ink: string) => setDrawn(scoped({ valueTint: picked, ink }));
  const add = async () => {
    const picked = value.trim();
    if (!picked) return;
    await tint(picked, section.palette?.[0] ?? "#8E8E93");
    setValue("");
  };
  return (
    <>
      {(section.items ?? []).map((item) => (
        <div className="row value" key={item.id} data-value={item.id}>
          <span className="swatches">
            <CommitField
              type="color"
              value={(item.light || "#8E8E93").toLowerCase()}
              aria-label={item.title}
              title={words.pickColour}
              onCommit={(hex) => tint(item.id, hex.toUpperCase())}
            />
            {item.isOn ? (
              <button
                type="button"
                aria-label={`${words.remove} ${item.title}`}
                title={words.remove}
                onClick={() => tint(item.id, "")}
              >
                <Sym name="xmark" />
              </button>
            ) : null}
          </span>
          <span className="words">{item.title}</span>
        </div>
      ))}
      <div className="row value-add">
        <input
          value={value}
          placeholder={section.label}
          aria-label={section.label}
          autoCapitalize="off"
          spellCheck={false}
          onChange={(event) => setValue(event.target.value)}
        />
        <button type="button" className="link" disabled={!value.trim()} onClick={() => void add()}>
          {section.label}
        </button>
      </div>
    </>
  );
}

type TickItem = NonNullable<OptionSection["items"]>[number];

/** 343: a tick is drawn as the phone last said, since it keeps the last one ticked. */
export function Ticks({ section, onTick }: { section: OptionSection; onTick: (item: TickItem) => void }) {
  const items = section.items ?? [];
  if (!items.length) return null;
  return (
    <div role="group" aria-label={section.title}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className="row"
          aria-pressed={item.isOn}
          data-tick={item.id}
          onClick={() => onTick(item)}
        >
          <span className="words">{item.title}</span>
          <Sym name={item.isOn ? "checkmark.circle.fill" : "circle"} className="tick" />
        </button>
      ))}
    </div>
  );
}

/** 60 Test or Read: the phone asks the address with its keys; the answer is said beside the button. */
function Probe({ section, scoped }: { section: OptionSection; scoped: Scoped }) {
  const words = useViewer((state) => state.words);
  const [asking, setAsking] = useState(false);
  const [tested, setTested] = useState<LayerTest | null>(null);
  const test = async () => {
    setAsking(true);
    setTested(await testLayer(scoped({}).layer ?? ""));
    setAsking(false);
  };
  return (
    <div className="row probe" data-reachable={tested ? String(tested.reachable) : undefined}>
      <span className="words" role="status">
        {asking ? words.testing : (tested?.said ?? "")}
      </span>
      <button type="button" className="link" disabled={asking} onClick={() => void test()}>
        {section.label}
      </button>
    </div>
  );
}

function Section({ section, scoped }: { section: OptionSection; scoped: Scoped }) {
  const key = section.key ?? "";
  const part = useContext(PanelPart);
  // 302 an API server's layer look has no map to open a Details page over, so its layout is laid out here
  const inLook = useViewer((state) => state.serverLook != null);
  if (section.kind === "kinds") {
    return (section.items ?? []).map((item) => (
      <div className="row" key={item.id}>
        <span className="ink" style={{ "--light": item.light, "--dark": item.dark } as CSSProperties} />
        <span className="words">{item.title}</span>
        <Switch
          isOn={item.isOn}
          label={item.title}
          onChange={(isOn) => setDrawn({ kindFamily: section.family ?? "", kind: item.id, shown: isOn ? "1" : "0" })}
        />
      </div>
    ));
  }
  if (section.kind === "connection") {
    return (section.items ?? []).map((item) => (
      <div className="row" key={item.id} data-locked={item.isLocked ? "" : undefined}>
        <span className="words">
          {item.title}
          <small>{item.detail}</small>
        </span>
        <Switch
          isOn={item.isOn}
          label={item.title}
          isLocked={item.isLocked}
          onChange={(isOn) =>
            setDrawn(scoped({ connection: section.family ?? "", group: item.id, allowed: isOn ? "1" : "0" }))
          }
        />
      </div>
    ));
  }
  if (section.kind === "switch") {
    return (
      <div className="row">
        <span className="words">
          {section.label}
          {section.detail ? <small>{section.detail}</small> : null}
        </span>
        <Switch
          isOn={section.isOn === true}
          label={section.label ?? ""}
          isLocked={section.isLocked}
          onChange={(isOn) => setDrawn(scoped({ [key]: isOn ? "1" : "0" }))}
        />
      </div>
    );
  }
  if (section.kind === "choice") {
    return (
      <div className="field">
        <select
          aria-label={section.title || key}
          value={section.value ?? ""}
          onChange={(event) => setDrawn(scoped({ [key]: event.target.value }))}
        >
          {(section.options ?? []).map((option) => (
            <option key={option.id} value={option.id}>
              {option.title}
            </option>
          ))}
        </select>
      </div>
    );
  }
  if (section.kind === "slider") {
    return <Slider section={section} send={(value) => setDrawn(scoped({ [key]: value }))} />;
  }
  if (section.kind === "zooms") {
    return <ZoomRange section={section} send={(value) => setDrawn(scoped({ [key]: value }))} />;
  }
  if (section.kind === "countries") {
    return <ShownIn section={section} send={(value) => setDrawn(scoped({ [key]: value }))} />;
  }
  if (section.kind === "values") return <Values section={section} scoped={scoped} />;
  if (section.kind === "signKey") return <SignKey section={section} />;
  if (section.kind === "headers") return <Headers section={section} scoped={scoped} />;
  if (section.kind === "links") return <Links section={section} scoped={scoped} />;
  if (section.kind === "valueColours") return <ValueColours section={section} scoped={scoped} />;
  if (section.kind === "ticks") {
    const tick = (item: TickItem) => setDrawn(scoped({ [key]: item.id, ticked: item.isOn ? "0" : "1" }));
    return <Ticks section={section} onTick={tick} />;
  }
  if (section.kind === "probe") return <Probe section={section} scoped={scoped} />;
  if (section.kind === "coverage") return <LayerCoverage section={section} scoped={scoped} />;
  if (section.kind === "details") {
    return section.layout ? (
      <>
        {part === "data" ? null : inLook ? (
          <div className="look-details" data-look-details={scoped({}).layer}>
            <DetailsLayoutPanel layout={section.layout} scoped={scoped} />
          </div>
        ) : (
          <OpenDetails layout={section.layout} />
        )}
        {section.layout.assets && part !== "styling" ? <OpenAssets layout={section.layout} /> : null}
      </>
    ) : null;
  }
  if (section.kind === "text")
    return <TextField section={section} send={(text) => setDrawn(scoped({ [key]: text }))} />;
  if (section.kind === "symbols")
    return <MarkSymbols section={section} pick={(name) => setDrawn(scoped({ [key]: name }))} />;
  if (section.kind === "colour") {
    return <ColourSwatches section={section} pick={(hex) => setDrawn(scoped({ [key]: hex }))} />;
  }
  return (section.styles ?? []).map((style) => (
    <div className="row" key={style.id}>
      <span className="words">
        {style.name}
        <small>{section.options?.find((option) => option.id === style.variant)?.detail ?? ""}</small>
      </span>
      <select
        aria-label={style.name}
        value={style.variant}
        onChange={(event) => setDrawn({ railVariant: event.target.value, railStyle: style.id })}
      >
        {(section.options ?? []).map((option) => (
          <option key={option.id} value={option.id}>
            {option.title}
          </option>
        ))}
      </select>
    </div>
  ));
}

/** 95 The layer's Details layout opens as W16's page of its own. */
function OpenDetails({ layout }: { layout: DetailsLayout }) {
  const words = useViewer((state) => state.words);
  const layerID = useContext(PanelLayer);
  const mapID = useViewer((state) => state.mapID);
  // 260 blocks and buttons whose rules can hide them
  const ruled =
    layout.sections
      .flatMap((section) => section.blocks)
      .filter((block) => (block.showWhen ?? block.settings?.button?.showWhen)?.rules.length).length +
    (layout.actions?.items.filter((item) => item.button?.showWhen?.rules.length).length ?? 0);
  const line =
    ruled && layout.words.blocksWithRules
      ? `${layout.words.used} · ${layout.words.blocksWithRules.replace("{count}", String(ruled))}`
      : layout.words.used;
  return (
    <button
      type="button"
      className="row add open-details"
      data-layer-details={layerID}
      onClick={() => mapID && go({ screen: "details", map: mapID, layer: layerID })}
    >
      <Sym name="rectangle.and.text.magnifyingglass" />
      <span className="words">
        {words.details}
        <small>{line}</small>
      </span>
      <Sym name="chevron.forward" />
    </button>
  );
}

/** 260 A1: the Data row for the layer's pictures, with how many and how many are not used. */
function OpenAssets({ layout }: { layout: DetailsLayout }) {
  const layerID = useContext(PanelLayer);
  const mapID = useViewer((state) => state.mapID);
  const assets = layout.assets ?? [];
  const used = assetUses(layout);
  const unused = assets.filter((asset) => !used.has(asset.name)).length;
  const line = (layout.words.assetsTotals ?? "")
    .replace("{count}", String(assets.length))
    .replace("{unused}", String(unused));
  return (
    <button
      type="button"
      className="row add open-assets"
      data-layer-assets={layerID}
      onClick={() => mapID && go({ screen: "assets", map: mapID, layer: layerID })}
    >
      <Sym name="photo.on.rectangle" />
      <span className="words">
        {layout.words.assets}
        <small>{line}</small>
      </span>
      <Sym name="chevron.forward" />
    </button>
  );
}

const PanelLayer = createContext("");
/** 251: the tab a panel stands on, so the Details section splits into its two rows. */
const PanelPart = createContext<LayerPart | undefined>(undefined);

/** 168, 291: a point layer's panel, titled Map content, one aspect of its look at a time. */
function MapMarkers({ id, kind, sections }: { id: string; kind: string; sections: OptionSection[] }) {
  const words = useViewer((state) => state.words);
  const offered = aspectsOffered(kind, sections);
  const [picked, pick] = useState<Aspect>("colour");
  const aspect = offered.includes(picked) ? picked : (offered[0] ?? "colour");
  const mark = markOf(sections);
  const shown = offeredSections(kind, sections).filter((one) => one.aspect === aspect);
  const retitled = (one: OptionSection) =>
    one.aspect === "colour" && (one.key === "colourMode" || (one.key === "tint" && !one.title))
      ? { ...one, title: words[colourTitleKey(mark)] }
      : one;
  return (
    <div className="map-markers" data-map-markers={id}>
      <h3 className="title">{words.mapMarkers}</h3>
      <div className="chips" role="tablist" aria-label={words.mapMarkers}>
        {offered.map((each) => (
          <button
            key={each}
            type="button"
            role="tab"
            aria-selected={each === aspect}
            data-aspect={each}
            className={each === aspect ? "picked" : undefined}
            onClick={() => pick(each)}
          >
            {words[ASPECT_WORDS[each]]}
          </button>
        ))}
      </div>
      <Sections id={id} sections={shown.map(retitled)} />
    </div>
  );
}

function Sections({ id, sections }: { id: string; sections: OptionSection[] }) {
  return sections.map((section, index) => (
    <div key={`${section.key ?? ""}${index}`} style={{ display: "contents" }}>
      {section.title ? (
        <div className="field">
          <label>{section.title}</label>
        </div>
      ) : null}
      <Section section={section} scoped={(query) => (section.layerScoped ? { layer: id, ...query } : query)} />
      <div className="foot-note">{section.footnote}</div>
    </div>
  ));
}

/** Edit layer's road, rail, history, name and ski panels, as the phone lists them. */
export function OptionsPanel({
  id,
  sections: all,
  kind = "",
  serverLook,
  part,
}: {
  id: string;
  sections: OptionSection[];
  kind?: string;
  serverLook?: ServerLookAsk;
  /** 251: the tab shown; left out, every section stands in one column as on an older phone. */
  part?: LayerPart;
}) {
  const [reviewing, setReviewing] = useState(false);
  const own = part ? inPart(all, part) : all;
  // 3725: light or dark is the row that opens to its cards, so long as the phone sorts its sections
  const appearance = part ? own.find(isAppearance) : undefined;
  const sections = appearance ? own.filter((one) => one !== appearance) : own;
  const marked = drawsPoints(sections);
  const plain = sections.filter((one) => !one.aspect);
  const review = serverLook && reviewing;
  if (part && !own.length && !serverLook) return null;
  return (
    <PanelLayer.Provider value={id}>
      <PanelPart.Provider value={part}>
        <div className="card options" data-options={id}>
          {review ? (
            <ServerLookReview id={id} look={serverLook} close={() => setReviewing(false)} />
          ) : (
            <>
              {serverLook ? <ServerLookBanner look={serverLook} review={() => setReviewing(true)} /> : null}
              {appearance ? <AppearanceRow section={appearance} layer={id} /> : null}
              <Sections id={id} sections={marked ? plain : offeredSections(kind, sections)} />
              {marked ? <MapMarkers id={id} kind={kind} sections={sections} /> : null}
            </>
          )}
        </div>
      </PanelPart.Provider>
    </PanelLayer.Provider>
  );
}
