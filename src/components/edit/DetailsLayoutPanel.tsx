"use client";

import { type DragEvent, useId, useState } from "react";
import { type BlockPlace, dropPlace, gapAt, placeOf } from "@/lib/block-drag";
import type { DetailsLayout, LayoutBlock } from "@/lib/types";
import { setLayout, useViewer } from "@/store/viewer";
import { CommitField } from "../ui/CommitField";
import { DragHandle, isDragging } from "../ui/DragHandle";
import { MarkTile } from "../ui/MarkTile";
import { Sym } from "../ui/Sym";
import { DetailsPreview } from "./DetailsPreview";
import { KeyChips } from "./KeyChips";
import "./rules-assets.css";
import {
  ActionsFields,
  BlockSettingsFields,
  CopyField,
  HeaderFields,
  ResetField,
  TapsFields,
  headerPicture,
} from "./DetailsSettings";
import { Translations } from "./DetailsTranslations";

type Send = (query: Record<string, string>) => void;
type Place = BlockPlace;

const at = ({ section, block }: Place, handle: string) => ({
  section: String(section),
  block: String(block),
  was: handle,
});
const atPlace = (section: number, block: number, handle: string) => at({ section, block }, handle);

/** A text block's words, heading and style, or an image block's link, sent once typed. */
export function BlockFields({
  block,
  place,
  words,
  takes,
  keys = [],
  values,
  send,
}: {
  block: LayoutBlock;
  place: Place;
  words: Record<string, string>;
  takes?: boolean;
  /** 313 The layer's keys and a sample's values, for the Use key chips. */
  keys?: string[];
  values?: Record<string, string>;
  send: Send;
}) {
  const edit = (fields: Record<string, string>) =>
    send({
      details: "edit",
      ...at(place, block.handle),
      kind: block.kind,
      value: block.value ?? "",
      title: block.heading ?? "",
      style: block.style ?? "",
      ...fields,
    });
  if (block.kind === "image") {
    // 260 a picture from an asset or by value reads no link
    if (block.settings?.picture && !block.settings.picture.fromData) return null;
    return (
      <>
        <CommitField
          type="url"
          value={block.value ?? ""}
          aria-label={words.link}
          spellCheck={false}
          autoCapitalize="off"
          onCommit={(value) => value.trim() && edit({ value })}
        />
        <KeyChips
          label={words.link ?? ""}
          text={block.value ?? ""}
          keys={keys}
          words={words}
          values={values}
          onPick={(value) => edit({ value })}
        />
      </>
    );
  }
  if (block.kind !== "text") return null;
  return (
    <div className="block-fields">
      <CommitField
        value={block.heading ?? ""}
        aria-label={words.heading}
        placeholder={words.heading}
        onCommit={(title) => edit({ title })}
      />
      <Translations
        label={`${block.name} ${place.section + 1}.${place.block + 1}`}
        base={block.heading}
        held={block.headingTranslations}
        takes={takes}
        send={(language, text) =>
          send({ details: "translation", target: "text", ...at(place, block.handle), language, text })
        }
      />
      <CommitField
        multiline
        value={block.value ?? ""}
        aria-label={words.value}
        spellCheck={false}
        onCommit={(value) => value.trim() && edit({ value })}
      />
      <KeyChips
        label={words.value ?? ""}
        text={block.value ?? ""}
        keys={keys}
        words={words}
        values={values}
        onPick={(value) => edit({ value })}
      />
      <select
        aria-label={block.name}
        value={block.style ?? "box"}
        onChange={(event) => edit({ style: event.target.value })}
      >
        {["plain", "box", "warning"].map((style) => (
          <option key={style} value={style}>
            {words[style]}
          </option>
        ))}
      </select>
    </div>
  );
}

/** What a section adds at its foot: a kind the page fills in, or one of the app's parts. */
export function AddContent({ layout, section, send }: { layout: DetailsLayout; section: number; send: Send }) {
  const { words } = layout;
  const keysID = useId();
  const [kind, setKind] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const full = layout.used >= layout.limit;
  const part = layout.parts.find((block) => `app:${block.part}` === kind);
  const needs: Record<string, string[]> = {
    rows: ["title", "value"],
    link: ["label", "value"],
    image: ["value"],
    text: ["title", "value"],
    // 309 an empty card is not kept, so it is added with the key its delay is read from
    connectionCard: ["value"],
  };
  const named: Record<string, string | undefined> = {
    title: kind === "rows" ? words.name : words.heading,
    label: words.label,
    value:
      kind === "connectionCard"
        ? (layout.choices?.cardParts?.[0]?.title ?? words.value)
        : kind === "rows" || kind === "text"
          ? words.value
          : words.link,
  };
  // 234 the card the core offered is added whole, as the app's picker adds it
  const card =
    kind === "weatherCard" && layout.weather
      ? layout.weather
      : kind === "avalancheCard" && layout.avalanche
        ? layout.avalanche
        : null;
  // 288 a place card is added with the keys the app offers, then set in its own settings
  const ready =
    part != null ||
    card != null ||
    kind === "placeCard" ||
    (needs[kind] != null &&
      (fields.value ?? "").trim() !== "" &&
      (kind !== "link" || (fields.label ?? "").trim() !== ""));
  const add = () => {
    const place = String(layout.sections[section]?.blocks.length ?? 0);
    send(
      part
        ? { details: "add", section: String(section), place, kind: "app", part: part.part ?? "" }
        : card
          ? { details: "add", section: String(section), place, kind, card: JSON.stringify(card) }
          : { details: "add", section: String(section), place, kind, ...fields },
    );
    setKind("");
    setFields({});
  };
  return (
    <div className="add-content" data-section={section}>
      <select
        aria-label={words.addContent}
        value={kind}
        onChange={(event) => {
          setKind(event.target.value);
          setFields({});
        }}
      >
        <option value="">{words.addContent}</option>
        {full
          ? null
          : layout.offers.map((offer) => (
              <option key={offer.id} value={offer.id}>
                {offer.title}
              </option>
            ))}
        {layout.parts.length ? (
          <optgroup label={words.fromTheApp}>
            {layout.parts.map((block) => (
              <option key={block.part} value={`app:${block.part}`}>
                {block.name}
              </option>
            ))}
          </optgroup>
        ) : null}
      </select>
      {(needs[kind] ?? []).map((field) => (
        <input
          key={field}
          aria-label={named[field]}
          placeholder={named[field]}
          value={fields[field] ?? ""}
          list={field === "value" ? keysID : undefined}
          spellCheck={false}
          autoCapitalize="off"
          onChange={(event) => setFields({ ...fields, [field]: event.target.value })}
        />
      ))}
      <datalist id={keysID}>
        {layout.keys.map((key) => (
          <option key={key} value={`{${key}}`} />
        ))}
      </datalist>
      {kind ? (
        <button type="button" disabled={!ready} onClick={add}>
          {words.addContent}
        </button>
      ) : null}
    </div>
  );
}

type Picked =
  | { kind: "header" }
  | { kind: "actions" }
  | { kind: "block"; section: number; block: number; handle?: string };

/** 341 The picked block keeps its settings open once it moves, by its buttons or a drag. */
function followed(picked: Picked, sections: DetailsLayout["sections"]): Picked {
  if (picked.kind !== "block") return picked;
  const now = picked.handle === undefined ? null : placeOf(sections, picked, picked.handle);
  const place = now ?? { section: picked.section, block: picked.block };
  const handle = sections[place.section]?.blocks[place.block]?.handle;
  const isSame = place.section === picked.section && place.block === picked.block && handle === picked.handle;
  return isSame ? picked : { kind: "block", ...place, handle };
}

const blockIcon: Record<string, string> = {
  connectionCard: "rectangle.and.text.magnifyingglass",
  rows: "list.bullet",
  placeCard: "fork.knife",
  weatherCard: "thermometer.snowflake",
  avalancheCard: "mountain.2",
  text: "text.alignleft",
  image: "photo",
  button: "arrow.up.forward.square",
  link: "link",
};

/** 95 W16's panes: the layout to pick a part in, the picked part's settings, the sheet it makes. */
export function DetailsLayoutPanel({
  layout,
  scoped,
  onSend,
}: {
  layout: DetailsLayout;
  scoped: (query: Record<string, string>) => Record<string, string>;
  /** 296 A layout laid out before its layer exists keeps its steps itself, and has no tapped point to preview. */
  onSend?: Send;
}) {
  const send: Send = (query) => (onSend ? onSend(query) : void setLayout(scoped(query)));
  const [held, setPicked] = useState<Picked>(
    layout.header
      ? { kind: "header" }
      : layout.actions !== undefined
        ? { kind: "actions" }
        : { kind: "block", section: 0, block: 0 },
  );
  const picked = followed(held, layout.sections);
  if (picked !== held) setPicked(picked);
  return (
    <div className="details-layout">
      <div className="details-pane layout-pane">
        <LayoutList layout={layout} picked={picked} pick={setPicked} send={send} />
      </div>
      <div className="details-pane settings-pane">
        <Settings layout={layout} picked={picked} layerID={scoped({}).layer ?? ""} send={send} />
      </div>
      {onSend ? null : (
        <div className="details-pane preview-pane">
          <div className="sheet">
            {layout.samples ? (
              <DetailsPreview layout={layout} layer={scoped({}).layer ?? ""} />
            ) : (
              <p className="empty">{layout.sampleNote}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function LayoutList({
  layout,
  picked,
  pick,
  send,
}: {
  layout: DetailsLayout;
  picked: Picked;
  pick: (picked: Picked) => void;
  send: Send;
}) {
  const shared = useViewer((state) => state.words);
  const { words, sections } = layout;
  const [adding, setAdding] = useState<number | null>(null);
  const [dragged, setDragged] = useState<(Place & { handle: string }) | null>(null);
  const [gap, setGap] = useState<Place | null>(null);
  const movable = sections.length > 1 || (sections[0]?.blocks.length ?? 0) > 1;
  const endDrag = () => {
    setDragged(null);
    setGap(null);
  };
  const gapUnder = (event: DragEvent<HTMLElement>, section: number): Place => ({
    section,
    block: gapAt(
      event.clientY,
      Array.from(event.currentTarget.querySelectorAll(".layout-item"), (row) => row.getBoundingClientRect()),
    ),
  });
  const over = (event: DragEvent<HTMLElement>, section: number) => {
    if (!dragged || !isDragging(event, "text/x-riki-block")) return;
    event.preventDefault();
    const under = gapUnder(event, section);
    const shown = dropPlace(dragged, section, under.block) ? under : null;
    if (shown?.section !== gap?.section || shown?.block !== gap?.block) setGap(shown);
  };
  const dropped = (event: DragEvent<HTMLElement>, section: number) => {
    if (!dragged || !isDragging(event, "text/x-riki-block")) return;
    event.preventDefault();
    endDrag();
    // the layout may have been read again while the block was held
    const from = placeOf(sections, dragged, dragged.handle);
    const to = from && dropPlace(from, section, gapUnder(event, section).block);
    if (from && to) {
      send({
        details: "move",
        ...at(from, dragged.handle),
        toSection: String(to.section),
        toPlace: String(to.block),
      });
    }
  };
  const lineAt = (section: number, place: number) => {
    if (gap?.section !== section) return undefined;
    if (gap.block === place) return "before";
    const count = sections[section]?.blocks.length ?? 0;
    return place === count - 1 && gap.block >= count ? "after" : undefined;
  };
  const isPicked = (kind: Picked["kind"], section = -1, block = -1) =>
    picked.kind === kind && (picked.kind !== "block" || (picked.section === section && picked.block === block));
  const actions = layout.actions?.items.filter((item) => item.isOn) ?? [];
  return (
    <>
      {layout.header ? (
        <button
          type="button"
          className="part-card head"
          aria-pressed={isPicked("header")}
          data-card="header"
          onClick={() => pick({ kind: "header" })}
        >
          <MarkTile
            symbol={
              headerPicture(layout.header.symbol) === undefined
                ? layout.header.symbol || layout.header.layerSymbol
                : layout.header.layerSymbol
            }
          />
          <span className="words">
            <small>{words.header}</small>
            <b>{layout.header.title || words.layerIcon}</b>
          </span>
          <Sym name="chevron.forward" />
        </button>
      ) : null}
      {layout.actions !== undefined ? (
        <button
          type="button"
          className="part-card"
          aria-pressed={isPicked("actions")}
          data-card="actions"
          onClick={() => pick({ kind: "actions" })}
        >
          <span className="tile">
            <Sym name="capsule" />
          </span>
          <span className="words">
            <small>{words.actions}</small>
            <b>{actions.length ? actions.map((item) => item.name).join(" · ") : words.addActions}</b>
          </span>
          <Sym name="chevron.forward" />
        </button>
      ) : null}
      {sections.map((section, index) => (
        <div
          className="layout-section"
          key={index}
          data-section={index}
          data-drop={gap?.section === index && !section.blocks.length ? "into" : undefined}
          onDragOver={(event) => over(event, index)}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setGap(null);
          }}
          onDrop={(event) => dropped(event, index)}
        >
          <div className="section-head">
            <CommitField
              value={section.title ?? ""}
              placeholder={section.name}
              aria-label={words.sectionTitle}
              onCommit={(title) => send({ details: "sectionTitle", section: String(index), title })}
            />
            {sections.length > 1 ? (
              <button
                type="button"
                className="link danger"
                onClick={() => send({ details: "removeSection", section: String(index) })}
              >
                {words.removeSection}
              </button>
            ) : null}
          </div>
          <Translations
            label={`${words.sectionTitle} ${index + 1}`}
            base={section.title}
            held={section.titleTranslations}
            takes={layout.takesTranslations}
            send={(language, text) =>
              send({ details: "translation", target: "section", section: String(index), language, text })
            }
          />
          {section.blocks.map((block, place) => (
            <div
              className="layout-item"
              key={block.handle}
              data-block={block.kind}
              data-handle={block.handle}
              data-drop={lineAt(index, place)}
              data-dragged={dragged?.handle === block.handle || undefined}
            >
              <button
                type="button"
                className="remove"
                aria-label={`${shared.remove} ${block.name}`}
                onClick={() => send({ details: "remove", ...atPlace(index, place, block.handle) })}
              >
                <Sym name="minus" />
              </button>
              <button
                type="button"
                className="part-card small"
                aria-pressed={isPicked("block", index, place)}
                onClick={() => pick({ kind: "block", section: index, block: place, handle: block.handle })}
              >
                <span className="tile">
                  <Sym name={blockIcon[block.kind] ?? "square.text.square"} />
                </span>
                <span className="words">
                  <b>{block.name}</b>
                  <small>{blockLine(block)}</small>
                </span>
              </button>
              <DragHandle
                kind="text/x-riki-block"
                value={block.handle}
                title={`${shared.moveUp} / ${shared.moveDown}`}
                movable={movable}
                onStart={() => setDragged({ section: index, block: place, handle: block.handle })}
                onEnd={endDrag}
                onClick={() => pick({ kind: "block", section: index, block: place, handle: block.handle })}
              />
            </div>
          ))}
          <button
            type="button"
            className="add-content-toggle"
            aria-expanded={adding === index}
            onClick={() => setAdding(adding === index ? null : index)}
          >
            <Sym name="plus" />
            {words.addContent}
          </button>
          {adding === index ? <AddContent layout={layout} section={index} send={send} /> : null}
        </div>
      ))}
      <button type="button" className="add-section" onClick={() => send({ details: "addSection" })}>
        <Sym name="folder.badge.plus" />
        {words.addSection}
      </button>
      <small className="used">{layout.used >= layout.limit ? words.full : words.used}</small>
      <TapsFields layout={layout} send={send} />
      <CopyField layout={layout} send={send} />
      <ResetField layout={layout} send={send} />
    </>
  );
}

const blockLine = (block: LayoutBlock) => block.heading || block.value || "";

function Settings({
  layout,
  picked,
  layerID,
  send,
}: {
  layout: DetailsLayout;
  picked: Picked;
  layerID: string;
  send: Send;
}) {
  const shared = useViewer((state) => state.words);
  const { words, sections } = layout;
  if (picked.kind === "header") {
    return (
      <>
        <PaneTitle title={words.header} />
        <HeaderFields layout={layout} layerID={layerID} send={send} />
      </>
    );
  }
  if (picked.kind === "actions") {
    return (
      <>
        <PaneTitle title={words.actions} />
        <ActionsFields layout={layout} send={send} />
      </>
    );
  }
  const block = sections[picked.section]?.blocks[picked.block];
  if (!block) return <PaneTitle title={words.header} />;
  const { section, block: place } = picked;
  const last = place === (sections[section]?.blocks.length ?? 0) - 1;
  const up =
    place > 0
      ? { section, block: place - 1 }
      : section > 0
        ? { section: section - 1, block: sections[section - 1]?.blocks.length ?? 0 }
        : null;
  const down = !last
    ? { section, block: place + 1 }
    : section < sections.length - 1
      ? { section: section + 1, block: 0 }
      : null;
  const move = (to: { section: number; block: number }) =>
    send({
      details: "move",
      ...atPlace(section, place, block.handle),
      toSection: String(to.section),
      toPlace: String(to.block),
    });
  return (
    <div className="layout-block" data-block={block.kind} data-handle={block.handle}>
      <PaneTitle title={block.name} />
      <div className="buttons">
        <button
          type="button"
          className="pill"
          aria-label={`${shared.moveUp} ${block.name}`}
          disabled={!up}
          onClick={up ? () => move(up) : undefined}
        >
          <Sym name="chevron.up" />
          {shared.moveUp}
        </button>
        <button
          type="button"
          className="pill"
          aria-label={`${shared.moveDown} ${block.name}`}
          disabled={!down}
          onClick={down ? () => move(down) : undefined}
        >
          <Sym name="chevron.down" />
          {shared.moveDown}
        </button>
      </div>
      <BlockFields
        block={block}
        place={{ section, block: place }}
        words={words}
        takes={layout.takesTranslations}
        keys={layout.keys}
        values={layout.samples?.[0]?.properties}
        send={send}
      />
      <BlockSettingsFields
        block={block}
        place={atPlace(section, place, block.handle)}
        layout={layout}
        layerID={layerID}
        send={send}
      />
    </div>
  );
}

function PaneTitle({ title }: { title?: string }) {
  const words = useViewer((state) => state.words);
  return (
    <div className="pane-title">
      <small>{words.settings}</small>
      <b>{title}</b>
    </div>
  );
}
