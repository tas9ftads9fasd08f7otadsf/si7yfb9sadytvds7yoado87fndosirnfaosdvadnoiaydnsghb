"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import { type AvalancheCardSpec, listedParts, movedPart, shownParts, switchedPart } from "@/lib/avalanche";
import type { DetailsLayout, LayoutBlock, LayoutButton, PlaceCardSpec, WeatherCardSpec } from "@/lib/types";
import { readRecipe, withPDF } from "@/lib/request-recipe";
import { cardNames, keyOf, shownKey, storedKey, unitWritten, withKey, withUnit } from "@/lib/weather";
import { useViewer } from "@/store/viewer";
import { CommitField } from "../ui/CommitField";
import { KeyChips } from "./KeyChips";
import { Sym } from "../ui/Sym";
import { AssetChooser, PictureFields } from "./DetailsPicture";
import { useSentCard as useSent } from "./useSentCard";
import { RulesRow } from "./DetailsRules";
import { Translations } from "./DetailsTranslations";

type Send = (query: Record<string, string>) => void;
type Place = Record<string, string>;

function useSentCard<T>(listed: T, place: Place, details: string, send: Send): [T, (changed: T) => void] {
  const [card, remember] = useSent(listed, place);
  const set = (changed: T) => {
    remember(changed);
    send({ details, ...place, card: JSON.stringify(changed) });
  };
  return [card, set];
}

const flag = (on: boolean) => (on ? "1" : "0");

/** 313 The first sample point's values, which the Use key chips show beside their keys. */
export const sampleValues = (layout: DetailsLayout) => layout.samples?.[0]?.properties;

function Choice({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: string;
  options: { id: string; title: string }[];
  onPick: (id: string) => void;
}) {
  return (
    <select aria-label={label} value={value} onChange={(event) => onPick(event.target.value)}>
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.title}
        </option>
      ))}
    </select>
  );
}

/** Moves at the click and settles on what the phone then says, as `Switch` does; 111 a row with W16's switch. */
function Check({
  label,
  isOn,
  disabled,
  onChange,
}: {
  label: string;
  isOn: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.checked = isOn;
  }, [isOn]);
  return (
    <div className="check switch-row">
      <span className="words">{label}</span>
      <span className="switch">
        <input
          ref={box}
          type="checkbox"
          role="switch"
          aria-label={label}
          defaultChecked={isOn}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span />
      </span>
    </div>
  );
}

/** The marks offered, the one worn first; blank is the app's own. */
function SymbolChoice({
  label,
  value,
  layout,
  none,
  onPick,
}: {
  label: string;
  value?: string | null;
  layout: DetailsLayout;
  none: string;
  onPick: (symbol: string) => void;
}) {
  const symbols = [...new Set([...(value ? [value] : []), ...(layout.symbols ?? [])])];
  // 111 W16: the marks as a row of tiles, the app's own first
  return (
    <div className="symbol-tiles" role="group" aria-label={label}>
      <button
        type="button"
        aria-pressed={!value}
        aria-label={none}
        title={none}
        data-symbol=""
        onClick={() => value && onPick("")}
      >
        <Sym name={layout.header?.layerSymbol ?? "app"} />
      </button>
      {symbols.map((symbol) => (
        <button
          type="button"
          key={symbol}
          aria-pressed={symbol === value}
          aria-label={symbol}
          title={symbol}
          data-symbol={symbol}
          onClick={() => symbol !== value && onPick(symbol)}
        >
          <Sym name={symbol} />
        </button>
      ))}
    </div>
  );
}

/** 80: a row's mark among the phone's groups, the one worn first when no group lists it. */
function RowIcon({
  label,
  worn,
  groups,
  onPick,
}: {
  label: string;
  worn?: string;
  groups: NonNullable<DetailsLayout["symbolGroups"]>;
  onPick: (symbol: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const swatch = (name: string) => (
    <button
      key={name}
      type="button"
      aria-label={name}
      title={name}
      aria-pressed={name === worn}
      data-symbol={name}
      onClick={() => {
        setOpen(false);
        if (name !== worn) onPick(name);
      }}
    >
      <Sym name={name} />
    </button>
  );
  const listed = groups.some((group) => group.symbols.includes(worn ?? ""));
  return (
    <div className="row-icon">
      <button
        type="button"
        className="icon-button"
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Sym name={worn || "info.circle"} />
      </button>
      {open ? (
        <div className="row-icon-groups" role="group" aria-label={label}>
          {worn && !listed ? <div className="swatches">{swatch(worn)}</div> : null}
          {groups.map((group) => (
            <div key={group.title}>
              <small>{group.title}</small>
              <div className="swatches" role="group" aria-label={group.title}>
                {group.symbols.map(swatch)}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** 287 A header icon naming one of the layer's pictures, `{key}`s and all. */
export const HEADER_PICTURE = "asset:";

/** The picture's name a header icon holds, or undefined for a symbol. */
export const headerPicture = (symbol?: string | null): string | undefined =>
  symbol?.startsWith(HEADER_PICTURE) ? symbol.slice(HEADER_PICTURE.length).trim() : undefined;

/** The header's title template and icon, both sent each time as the phone stores both. */
export function HeaderFields({ layout, layerID, send }: { layout: DetailsLayout; layerID: string; send: Send }) {
  const { words } = layout;
  const header = layout.header;
  if (!header) return null;
  const set = (fields: Record<string, string>) =>
    send({ details: "header", title: header.title ?? "", symbol: header.symbol ?? "", ...fields });
  const assets = layout.assets ?? [];
  const picture = headerPicture(header.symbol);
  // 287 TestFlight AJsB: a phone that sends the words takes a picture for the header
  const offersPicture = words.headerPicture !== undefined && (assets.length > 0 || picture !== undefined);
  return (
    <div className="layout-header block-fields" data-part="header">
      <span className="words">{words.header}</span>
      <CommitField
        value={header.title ?? ""}
        aria-label={`${words.header} ${words.heading}`}
        placeholder={words.layerIcon}
        spellCheck={false}
        onCommit={(title) => set({ title })}
      />
      <KeyChips
        label={`${words.header} ${words.heading}`}
        text={header.title ?? ""}
        keys={layout.keys}
        words={words}
        values={sampleValues(layout)}
        onPick={(title) => set({ title })}
      />
      <Translations
        label={words.header ?? ""}
        base={header.title}
        held={header.titleTranslations}
        takes={layout.takesTranslations}
        send={(language, text) => send({ details: "translation", target: "header", language, text })}
      />
      {offersPicture ? (
        <select
          aria-label={`${words.header} ${words.icon}`}
          value={picture === undefined ? "icon" : "picture"}
          onChange={(event) =>
            set({ symbol: event.target.value === "picture" ? HEADER_PICTURE + (assets[0]?.name ?? "") : "" })
          }
        >
          <option value="icon">{words.icon}</option>
          <option value="picture">{words.headerPicture}</option>
        </select>
      ) : null}
      {picture === undefined ? (
        <SymbolChoice
          label={`${words.header} ${words.icon}`}
          value={header.symbol}
          layout={layout}
          none={words.layerIcon ?? ""}
          onPick={(symbol) => set({ symbol })}
        />
      ) : (
        <>
          <AssetChooser
            label={words.pictureAsset ?? ""}
            layout={layout}
            layerID={layerID}
            chosen={picture}
            onPick={(name) => set({ symbol: HEADER_PICTURE + name })}
          />
          <CommitField
            value={picture}
            aria-label={`${words.header} ${words.assetName}`}
            placeholder="danger-{danger}"
            spellCheck={false}
            onCommit={(name) => name.trim() && set({ symbol: HEADER_PICTURE + name.trim() })}
          />
          <small>{words.headerPictureNote}</small>
        </>
      )}
      <small>{words.headerTitleNote}</small>
    </div>
  );
}

/** 342 A request button's recipe as the app's editor has it: only one that reads is sent. */
function RecipeFields({
  recipe,
  field,
  words,
  onSend,
}: {
  recipe: string;
  field: string;
  words: Record<string, string>;
  onSend: (recipe: string) => void;
}) {
  const [draft, setDraft] = useState({ of: recipe, text: recipe });
  const text = draft.of === recipe ? draft.text : recipe;
  const read = readRecipe(text);
  const take = (written: string) => {
    setDraft({ of: recipe, text: written });
    const taken = readRecipe(written);
    if (taken) onSend(JSON.stringify(taken));
  };
  return (
    <>
      <CommitField
        multiline
        rows={10}
        className="recipe"
        value={text}
        aria-label={field}
        placeholder={words.requestExample}
        spellCheck={false}
        autoCapitalize="off"
        onCommit={take}
      />
      {read ? null : (
        <small className="warning" role="alert">
          {words.requestProblem}
        </small>
      )}
      <Check
        label={words.requestPDF ?? ""}
        isOn={read?.asPDF === true}
        disabled={!read}
        onChange={(on) => read && take(JSON.stringify(withPDF(read, on), null, 2))}
      />
      <small>{words.requestPDFNote}</small>
    </>
  );
}

/** A custom button as Button settings sets it, wherever it stands. */
export function ButtonFields({
  button,
  place,
  layout,
  send,
}: {
  button: LayoutButton;
  place: Place;
  layout: DetailsLayout;
  send: Send;
}) {
  const { words } = layout;
  const shared = useViewer((state) => state.words);
  const choices = layout.choices ?? {};
  const kinds = [...(choices.buttonKinds ?? []), ...(choices.requestKind ?? [])];
  // 342 a phone turns a kind it does not take into a link, so none of these fields may be sent
  const isTaken = kinds.some((kind) => kind.id === button.action);
  const set = (fields: Record<string, string>) =>
    send({
      details: "button",
      ...place,
      label: button.label,
      symbol: button.symbol ?? "",
      look: button.look,
      action: button.action,
      template: button.template ?? "",
      subject: button.subject ?? "",
      body: button.body ?? "",
      hides: flag(button.hides),
      ...fields,
    });
  const standsAt = place.button ? "withActions" : "belowRows";
  const field = kinds.find((kind) => kind.id === button.action)?.detail ?? words.link;
  const translations = (
    <Translations
      label={button.label || words.label || ""}
      base={button.label}
      held={button.labelTranslations}
      takes={layout.takesTranslations}
      send={(language, text) => send({ details: "translation", target: "button", ...place, language, text })}
    />
  );
  const placeChoice = (
    <Choice
      label={words.place ?? ""}
      value={standsAt}
      options={[
        { id: "withActions", title: words.withActions ?? "" },
        { id: "belowRows", title: words.belowRows ?? "" },
      ]}
      onPick={(picked) => {
        if (picked !== standsAt) send({ details: "buttonPlace", ...place });
      }}
    />
  );
  const rules = layout.takesRules ? (
    <RulesRow showWhen={button.showWhen} layout={layout} place={place} send={send} />
  ) : null;
  if (!isTaken) {
    return (
      <div className="block-fields button-fields" data-button={button.id}>
        <small>{shared.buttonInApp}</small>
        {translations}
        {placeChoice}
        {rules}
      </div>
    );
  }
  return (
    <div className="block-fields button-fields" data-button={button.id}>
      <CommitField
        value={button.label}
        aria-label={words.label}
        placeholder={words.label}
        onCommit={(label) => label.trim() && set({ label })}
      />
      {translations}
      <SymbolChoice
        label={words.icon ?? ""}
        value={button.symbol}
        layout={layout}
        none="link"
        onPick={(symbol) => set({ symbol })}
      />
      <Choice
        label={words.look ?? ""}
        value={button.look}
        options={choices.buttonLooks ?? []}
        onPick={(look) => set({ look })}
      />
      {placeChoice}
      <Choice
        label={words.whenTapped ?? ""}
        value={button.action}
        options={kinds}
        onPick={(action) => set({ action })}
      />
      {button.action === "request" ? (
        <RecipeFields
          key={button.id}
          recipe={button.recipe ?? ""}
          field={field ?? ""}
          words={words}
          onSend={(recipe) => set({ recipe })}
        />
      ) : (
        <>
          <CommitField
            value={button.template ?? ""}
            aria-label={field}
            placeholder={field}
            spellCheck={false}
            autoCapitalize="off"
            onCommit={(template) => set({ template })}
          />
          <KeyChips
            label={field ?? ""}
            text={button.template ?? ""}
            keys={layout.keys}
            words={words}
            values={sampleValues(layout)}
            onPick={(template) => set({ template })}
          />
        </>
      )}
      {button.action === "email" ? (
        <CommitField value={button.subject ?? ""} aria-label={words.subject} onCommit={(subject) => set({ subject })} />
      ) : null}
      {button.action === "email" || button.action === "message" ? (
        <CommitField multiline value={button.body ?? ""} aria-label={words.body} onCommit={(body) => set({ body })} />
      ) : null}
      <Check label={words.hidesButton ?? ""} isOn={button.hides} onChange={(on) => set({ hides: flag(on) })} />
      {rules}
    </div>
  );
}

/** The row of buttons under the header: on or off, in order, how they read, and custom ones. */
export function ActionsFields({ layout, send }: { layout: DetailsLayout; send: Send }) {
  const shared = useViewer((state) => state.words);
  const { words } = layout;
  const actions = layout.actions;
  if (layout.actions === undefined) return null;
  if (!actions) {
    return (
      <div className="layout-actions row" data-part="actions">
        <span className="words">{words.actions}</span>
        <button type="button" className="link" onClick={() => send({ details: "addActions" })}>
          {words.addActions}
        </button>
      </div>
    );
  }
  const placed = actions.items.filter((item) => item.isOn).length;
  const move = (id: string, to: number) => send({ details: "moveAction", item: id, to: String(to) });
  const look = (fields: Record<string, string>) =>
    send({ details: "actionsLook", labels: actions.labels, highlight: flag(actions.highlightsFirst), ...fields });
  return (
    <div className="layout-actions" data-part="actions">
      <div className="row">
        <span className="words">{words.actions}</span>
      </div>
      {actions.items.map((item, place) => (
        <div className="layout-block" key={item.id} data-action={item.id}>
          <div className="row">
            {item.button ? (
              <span className="words">
                {item.name} <small>{item.note}</small>
              </span>
            ) : (
              <Check
                label={item.name}
                isOn={item.isOn}
                onChange={(on) => send({ details: "action", name: item.id, on: flag(on) })}
              />
            )}
            {item.isOn ? (
              <>
                <button
                  type="button"
                  aria-label={`${shared.moveUp} ${item.name}`}
                  disabled={place === 0}
                  onClick={() => move(item.id, place - 1)}
                >
                  <Sym name="chevron.up" />
                </button>
                <button
                  type="button"
                  aria-label={`${shared.moveDown} ${item.name}`}
                  disabled={place >= placed - 1}
                  onClick={() => move(item.id, place + 1)}
                >
                  <Sym name="chevron.down" />
                </button>
              </>
            ) : null}
            {item.button ? (
              <button
                type="button"
                aria-label={`${shared.remove} ${item.name}`}
                onClick={() => send({ details: "removeButton", button: item.id })}
              >
                <Sym name="minus.circle" />
              </button>
            ) : null}
          </div>
          {item.button ? (
            <ButtonFields button={item.button} place={{ button: item.id }} layout={layout} send={send} />
          ) : null}
        </div>
      ))}
      <div className="block-fields">
        <button type="button" className="link" onClick={() => send({ details: "addButton" })}>
          {words.addButton}
        </button>
        <Choice
          label={words.buttonsShow ?? ""}
          value={actions.labels}
          options={layout.choices?.labels ?? []}
          onPick={(labels) => look({ labels })}
        />
        <Check
          label={words.highlight ?? ""}
          isOn={actions.highlightsFirst}
          onChange={(on) => look({ highlight: flag(on) })}
        />
        <button type="button" className="link" onClick={() => send({ details: "removeActions" })}>
          {words.removeActions}
        </button>
      </div>
    </div>
  );
}

/** 288 3478: lays the map's other layers from the same source out like this one, asked twice as the app asks. */
export function CopyField({ layout, send }: { layout: DetailsLayout; send: Send }) {
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);
  const { copy } = layout;
  if (!copy) return null;
  return (
    <div className="layout-copy" data-part="copy">
      <button
        type="button"
        className="pill"
        data-confirm={asking}
        onClick={() => {
          if (asking) {
            send({ details: "copy" });
            setCopied(true);
          }
          setAsking(!asking);
        }}
      >
        {asking ? copy.confirm : copy.button}
      </button>
      <small>{copied ? copy.done : copy.note}</small>
    </div>
  );
}

/** 309: puts the layer's own layout back, asked twice as the app's Reset asks. */
export function ResetField({ layout, send }: { layout: DetailsLayout; send: Send }) {
  const [asking, setAsking] = useState(false);
  const { reset } = layout;
  if (!reset) return null;
  return (
    <div className="layout-reset" data-part="reset">
      <button
        type="button"
        className="pill danger"
        data-confirm={asking}
        onClick={() => {
          if (asking) send({ details: "reset" });
          setAsking(!asking);
        }}
      >
        {asking ? reset.confirm : reset.button}
      </button>
      <small>{reset.note}</small>
    </div>
  );
}

/** 114: TestFlight ANfx, which of the layer's shapes a tap opens the sheet on. */
export function TapsFields({ layout, send }: { layout: DetailsLayout; send: Send }) {
  const { words, taps } = layout;
  if (!taps?.length) return null;
  return (
    <div className="layout-taps" data-part="taps" role="group" aria-label={words.taps}>
      <span className="words">{words.taps}</span>
      {taps.map((tap) => (
        <Check
          key={tap.kind}
          label={tap.name}
          isOn={tap.isOn}
          onChange={(on) => send({ details: "taps", kind: tap.kind, on: flag(on) })}
        />
      ))}
      <small>{words.tapsNote}</small>
    </div>
  );
}

/** A block's own settings beyond its words, and the Rules row every block but a button has. */
export function BlockSettingsFields({
  block,
  place,
  layout,
  layerID = "",
  send,
}: {
  block: LayoutBlock;
  place: Place;
  layout: DetailsLayout;
  layerID?: string;
  send: Send;
}) {
  const rules = layout.takesRules && block.kind !== "button";
  return (
    <>
      <KindFields block={block} place={place} layout={layout} layerID={layerID} send={send} />
      {rules ? <RulesRow showWhen={block.showWhen} layout={layout} place={place} send={send} /> : null}
    </>
  );
}

function KindFields({
  block,
  place,
  layout,
  layerID,
  send,
}: {
  block: LayoutBlock;
  place: Place;
  layout: DetailsLayout;
  layerID: string;
  send: Send;
}) {
  const shared = useViewer((state) => state.words);
  const { words } = layout;
  const settings = block.settings;
  const groups = layout.symbolGroups?.length ? layout.symbolGroups : undefined;
  if (!settings) return null;
  const set = (fields: Record<string, string>) => send({ details: "blockSettings", ...place, ...fields });
  // 309 Get in touch reads the point's own keys, which Set its keys turns into rows to point elsewhere
  if (block.kind === "app" && settings.partKeys?.length) {
    return (
      <div className="block-fields part-keys">
        <ul>
          {settings.partKeys.map((row) => (
            <li key={row.index}>
              <span>{row.title}</span> <code>{row.value}</code>
            </li>
          ))}
        </ul>
        <button type="button" className="pill" onClick={() => send({ details: "partRows", ...place })}>
          {words.setKeys}
        </button>
        <small>{words.partKeysNote}</small>
      </div>
    );
  }
  if (block.kind === "text") {
    return (
      <div className="block-fields">
        <Check label={words.textIcon ?? ""} isOn={settings.icon === true} onChange={(on) => set({ icon: flag(on) })} />
        <Check
          label={words.hidesText ?? ""}
          isOn={settings.hides !== false}
          onChange={(on) => set({ hides: flag(on) })}
        />
      </div>
    );
  }
  // 212: off, a point without a picture keeps the picture's frame (rikimaps 3865)
  if (block.kind === "image") {
    return (
      <div className="block-fields">
        {layout.assets ? (
          <PictureFields block={block} place={place} layout={layout} layerID={layerID} send={send} />
        ) : null}
        <Check
          label={words.hidesText ?? ""}
          isOn={settings.hides !== false}
          onChange={(on) => set({ hides: flag(on) })}
        />
      </div>
    );
  }
  if (block.kind === "rows") {
    return (
      <div className="block-fields">
        {(settings.rows ?? []).map((row) => (
          <Fragment key={row.index}>
            <div className="row layout-row" data-row={row.index}>
              {groups ? (
                <RowIcon
                  label={`${words.icon} ${row.index + 1}`}
                  worn={row.symbol}
                  groups={groups}
                  onPick={(symbol) =>
                    send({
                      details: "editRow",
                      ...place,
                      row: String(row.index),
                      title: row.title,
                      value: row.value,
                      symbol,
                    })
                  }
                />
              ) : null}
              <CommitField
                value={row.title}
                aria-label={`${words.name} ${row.index + 1}`}
                onCommit={(title) =>
                  title.trim() &&
                  send({ details: "editRow", ...place, row: String(row.index), title, value: row.value })
                }
              />
              <CommitField
                value={row.value}
                aria-label={`${words.value} ${row.index + 1}`}
                spellCheck={false}
                onCommit={(value) =>
                  value.trim() &&
                  send({ details: "editRow", ...place, row: String(row.index), title: row.title, value })
                }
              />
              <button
                type="button"
                aria-label={`${shared.remove} ${row.title}`}
                onClick={() => send({ details: "removeRow", ...place, row: String(row.index) })}
              >
                <Sym name="minus.circle" />
              </button>
            </div>
            <KeyChips
              label={`${words.value} ${row.index + 1}`}
              text={row.value}
              keys={layout.keys}
              words={words}
              values={sampleValues(layout)}
              onPick={(value) =>
                send({ details: "editRow", ...place, row: String(row.index), title: row.title, value })
              }
            />
            <Translations
              label={row.title || `${words.name} ${row.index + 1}`}
              base={row.title}
              held={row.titleTranslations}
              takes={layout.takesTranslations}
              send={(language, text) =>
                send({ details: "translation", target: "row", ...place, row: String(row.index), language, text })
              }
            />
          </Fragment>
        ))}
        <AddRow
          words={words}
          keys={layout.keys}
          groups={groups}
          onAdd={(title, value, symbol) =>
            send({
              details: "addRow",
              ...place,
              title,
              value,
              ...(symbol ? { symbol } : {}),
            })
          }
        />
        <Choice
          label={words.nameAndValue ?? ""}
          value={settings.look ?? "nameAboveValue"}
          options={layout.choices?.rowLooks ?? []}
          onPick={(look) => set({ look })}
        />
        <Check
          label={words.rowIcons ?? ""}
          isOn={settings.icons !== false}
          onChange={(on) => set({ icons: flag(on) })}
        />
        <Check
          label={words.hidesRows ?? ""}
          isOn={settings.hidesEmpty !== false}
          onChange={(on) => set({ hidesEmpty: flag(on) })}
        />
        {(layout.choices?.rowsLinks?.length ?? 0) > 1 ? (
          <Choice
            label={words.showFor ?? ""}
            value={settings.link ?? ""}
            options={layout.choices?.rowsLinks ?? []}
            onPick={(link) => set({ rowsLink: link })}
          />
        ) : null}
        {settings.link ? (
          <CommitField
            type="number"
            min={1}
            max={50}
            value={String(settings.shownRows ?? 5)}
            aria-label={words.shownRows}
            onCommit={(shown) => set({ shownRows: String(Math.min(50, Math.max(1, Number(shown) || 5))) })}
          />
        ) : null}
      </div>
    );
  }
  if (block.kind === "connectionCard") {
    return (
      <div className="block-fields">
        <small>{words.card}</small>
        {(layout.choices?.cardParts ?? []).map((part) => (
          <CommitField
            key={part.id}
            value={settings.card?.[part.id] ?? ""}
            aria-label={part.title}
            placeholder={`{${part.id}}`}
            spellCheck={false}
            autoCapitalize="off"
            onCommit={(line) => set({ [part.id]: line })}
          />
        ))}
        <CommitField
          type="number"
          min={0}
          max={3600}
          step={30}
          value={String(settings.live ?? 0)}
          aria-label={words.liveFor}
          onCommit={(live) => set({ live: String(Math.max(0, Number(live) || 0)) })}
        />
      </div>
    );
  }
  if (block.kind === "placeCard" && settings.place) {
    return <PlaceCardFields card={settings.place} place={place} layout={layout} send={send} />;
  }
  if (block.kind === "weatherCard" && settings.weather) {
    return <WeatherCardFields card={settings.weather} place={place} layout={layout} send={send} />;
  }
  if (block.kind === "avalancheCard" && settings.avalanche) {
    return <AvalancheCardFields card={settings.avalanche} place={place} layout={layout} send={send} />;
  }
  if (block.kind === "button" && settings.button) {
    return <ButtonFields button={settings.button} place={place} layout={layout} send={send} />;
  }
  return null;
}

function AddRow({
  words,
  keys,
  groups,
  onAdd,
}: {
  words: Record<string, string>;
  keys: string[];
  groups?: DetailsLayout["symbolGroups"];
  onAdd: (title: string, value: string, symbol: string) => void;
}) {
  const [symbol, setSymbol] = useState("");
  const submit = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const title = String(data.get("title") ?? "").trim();
    const value = String(data.get("value") ?? "").trim();
    if (!title || !value) return;
    onAdd(title, value, symbol);
    setSymbol("");
    form.reset();
  };
  return (
    <form
      className="row add-row"
      onSubmit={(event) => {
        event.preventDefault();
        submit(event.currentTarget);
      }}
    >
      {groups ? (
        <RowIcon label={words.icon ?? ""} worn={symbol || undefined} groups={groups} onPick={setSymbol} />
      ) : null}
      <input name="title" aria-label={`${words.addRow} ${words.name}`} placeholder={words.name} />
      <input
        name="value"
        aria-label={`${words.addRow} ${words.value}`}
        placeholder={keys[0] ? `{${keys[0]}}` : ""}
        spellCheck={false}
        autoCapitalize="off"
      />
      <button type="submit">{words.addRow}</button>
    </form>
  );
}

/** The core's `DetailPlaceCard.closesSoonDefault`, stored as none. */
const CLOSES_SOON = 30;

/** 288 3667: the place card's keys and Closes soon as the app's `DetailPlaceCardSettings`, sent back whole. */
function PlaceCardFields({
  card: listed,
  place,
  layout,
  send,
}: {
  card: PlaceCardSpec;
  place: Place;
  layout: DetailsLayout;
  send: Send;
}) {
  const { words } = layout;
  const keysID = useId();
  const hints = layout.choices?.placeHints ?? [];
  const [card, set] = useSentCard(listed, place, "placeCard", send);
  return (
    <div className="block-fields place-fields">
      <small>{words.card}</small>
      {(layout.choices?.placeParts ?? []).map((part) => {
        const held = card[part.id as keyof PlaceCardSpec];
        const key = typeof held === "string" ? held : "";
        return (
          <div className="row layout-row" key={part.id} data-part={part.id}>
            <span className="words">{part.title}</span>
            <CommitField
              value={shownKey(key)}
              aria-label={part.title}
              placeholder={hints.find((hint) => hint.id === part.id)?.title ?? "{key}"}
              list={keysID}
              spellCheck={false}
              autoCapitalize="off"
              onCommit={(line) => set({ ...card, [part.id]: storedKey(line) || null })}
            />
            <small>{key ? part.detail : words.noKeyShown}</small>
          </div>
        );
      })}
      <small>{words.weatherKeysNote}</small>
      <datalist id={keysID}>
        {layout.keys.map((key) => (
          <option key={key} value={`{${key}}`} />
        ))}
      </datalist>
      <CommitField
        type="number"
        min={0}
        max={120}
        step={15}
        value={String(card.closesSoonMinutes ?? CLOSES_SOON)}
        aria-label={words.closesSoon}
        onCommit={(minutes) => {
          const read = Math.round(Number(minutes));
          const held = minutes.trim() && Number.isFinite(read) ? Math.min(120, Math.max(0, read)) : CLOSES_SOON;
          set({ ...card, closesSoonMinutes: held === CLOSES_SOON ? null : held });
        }}
      />
      <small>{words.closesSoonNote}</small>
    </div>
  );
}

/** 234 The weather card's settings as the app's `DetailWeatherCardSettings`, sent back whole. */
function WeatherCardFields({
  card: listed,
  place,
  layout,
  send,
}: {
  card: WeatherCardSpec;
  place: Place;
  layout: DetailsLayout;
  send: Send;
}) {
  const { words } = layout;
  const keysID = useId();
  const quantities = layout.choices?.weatherQuantities ?? [];
  const units = layout.choices?.weatherUnits ?? [];
  const charts = layout.choices?.weatherCharts;
  const order = quantities.map((quantity) => quantity.id);
  const [card, set] = useSentCard(listed, place, "weatherCard", send);
  return (
    <div className="block-fields weather-fields">
      <small>{words.card}</small>
      {cardNames(card, order).map((name) => {
        const listed = quantities.find((quantity) => quantity.id === name);
        const usual = listed?.detail ?? "";
        const other = units.find((unit) => unit.id === usual)?.title;
        const held = card.values.find((value) => value.quantity === name);
        const title = listed?.title ?? name;
        return (
          <div className="row layout-row" key={name} data-quantity={name}>
            <span className="words">{title}</span>
            <CommitField
              value={shownKey(keyOf(card, name))}
              aria-label={title}
              placeholder="{key}"
              list={keysID}
              spellCheck={false}
              autoCapitalize="off"
              onCommit={(line) => set(withKey(card, name, storedKey(line), order))}
            />
            {held && other ? (
              <select
                aria-label={`${words.unit} ${title}`}
                value={held.unit ?? usual}
                onChange={(event) => set(withUnit(card, name, event.target.value, usual))}
              >
                {[usual, other].map((unit) => (
                  <option key={unit} value={unit}>
                    {unitWritten(unit)}
                  </option>
                ))}
              </select>
            ) : (
              <small>{unitWritten(usual)}</small>
            )}
          </div>
        );
      })}
      <div className="row layout-row" data-quantity="measured">
        <span className="words">{words.measured}</span>
        <CommitField
          value={shownKey(card.timeKey)}
          aria-label={words.measured}
          placeholder="{key}"
          list={keysID}
          spellCheck={false}
          autoCapitalize="off"
          onCommit={(line) => set({ ...card, timeKey: storedKey(line) || null })}
        />
      </div>
      <small>{words.weatherKeysNote}</small>
      <datalist id={keysID}>
        {layout.keys.map((key) => (
          <option key={key} value={`{${key}}`} />
        ))}
      </datalist>
      <CommitField
        type="number"
        min={30}
        max={1440}
        step={30}
        value={String(card.oldAfterMinutes ?? WEATHER_OLD_AFTER)}
        aria-label={words.oldAfter}
        onCommit={(minutes) => {
          const read = Math.round(Number(minutes) || WEATHER_OLD_AFTER);
          set({ ...card, oldAfterMinutes: read === WEATHER_OLD_AFTER ? null : Math.min(1440, Math.max(30, read)) });
        }}
      />
      <small>{words.oldAfterNote}</small>
      {charts ? (
        <Choice
          label={words.charts ?? ""}
          value={card.charts ?? "none"}
          options={charts}
          onPick={(picked) => set({ ...card, charts: picked })}
        />
      ) : null}
    </div>
  );
}

/** AVB-010C The bulletin card's parts, texts and link as the app's `DetailAvalancheCardSettings`. */
function AvalancheCardFields({
  card: listed,
  place,
  layout,
  send,
}: {
  card: AvalancheCardSpec;
  place: Place;
  layout: DetailsLayout;
  send: Send;
}) {
  const { words } = layout;
  const site = useViewer((state) => state.words);
  const offered = layout.choices?.avalancheParts ?? [];
  const all = offered.map((part) => part.id);
  const [card, set] = useSentCard(listed, place, "avalancheCard", send);
  const shown = shownParts(card, all);
  return (
    <div className="block-fields avalanche-fields">
      <small>{words.avalancheParts}</small>
      {listedParts(card, all).map((part) => {
        const title = offered.find((each) => each.id === part)?.title ?? part;
        const at = shown.indexOf(part);
        return (
          <div className="row layout-row" key={part} data-part={part}>
            <Check label={title} isOn={at >= 0} onChange={(on) => set(switchedPart(card, part, on, all))} />
            {at >= 0 ? (
              <span className="order">
                <button
                  type="button"
                  aria-label={`${site.moveUp} ${title}`}
                  disabled={at === 0}
                  onClick={() => set(movedPart(card, part, -1, all))}
                >
                  <Sym name="chevron.up" />
                </button>
                <button
                  type="button"
                  aria-label={`${site.moveDown} ${title}`}
                  disabled={at === shown.length - 1}
                  onClick={() => set(movedPart(card, part, 1, all))}
                >
                  <Sym name="chevron.down" />
                </button>
              </span>
            ) : null}
          </div>
        );
      })}
      <small>{words.avalanchePartsNote}</small>
      <Choice
        label={words.avalancheTexts ?? ""}
        value={card.texts === "open" ? "open" : "folded"}
        options={[
          { id: "folded", title: words.avalancheFolded ?? "" },
          { id: "open", title: words.avalancheOpen ?? "" },
        ]}
        onPick={(picked) => set({ ...card, texts: picked === "open" ? "open" : null })}
      />
      <small>{words.avalancheTextsNote}</small>
      <CommitField
        value={card.link ?? ""}
        aria-label={words.avalancheLink}
        placeholder="https://…"
        spellCheck={false}
        autoCapitalize="off"
        onCommit={(line) => set({ ...card, link: line.trim() || null })}
      />
      <KeyChips
        label={words.avalancheLink ?? ""}
        text={card.link ?? ""}
        keys={layout.keys}
        words={words}
        values={sampleValues(layout)}
        onPick={(link) => set({ ...card, link })}
      />
      <small>{words.avalancheLinkNote}</small>
    </div>
  );
}

/** The core's `DetailWeatherCard.oldAfterDefault`, stored as none. */
const WEATHER_OLD_AFTER = 180;
