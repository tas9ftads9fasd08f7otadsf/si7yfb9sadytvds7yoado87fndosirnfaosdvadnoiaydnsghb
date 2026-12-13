"use client";

import { useState } from "react";
import { pickedAsset } from "@/lib/assets";
import type { DetailPicture, DetailsLayout, LayoutBlock } from "@/lib/types";
import { Sym } from "../ui/Sym";
import { AddPictureFile } from "./AddPictureFile";
import { AssetThumb } from "./AssetThumb";
import { useSentCard } from "./useSentCard";

type Send = (query: Record<string, string>) => void;
type Source = "asset" | "byValue" | "fromData";

const sourceOf = (picture?: DetailPicture | null): Source =>
  picture?.asset !== undefined ? "asset" : picture?.byValue ? "byValue" : "fromData";

/** 260 The Picture block's settings: where the picture comes from, its look and the choosing. */
export function PictureFields({
  block,
  place,
  layout,
  layerID,
  send,
}: {
  block: LayoutBlock;
  place: Record<string, string>;
  layout: DetailsLayout;
  layerID: string;
  send: Send;
}) {
  const { words } = layout;
  const assets = layout.assets ?? [];
  const [{ picture, look }, remember] = useSentCard(
    { picture: block.settings?.picture, look: block.settings?.look ?? "wide" },
    place,
  );
  const source = sourceOf(picture);
  // The phone keeps what it is sent whole, so every change carries the rest of the picture.
  const set = (
    next: Source,
    fields: Partial<{ asset: string; key: string; map: Record<string, string>; otherwise: string }>,
    lookNow = look,
  ) => {
    const asset = fields.asset ?? picture?.asset ?? "";
    const key = fields.key ?? picture?.byValue?.key ?? "";
    const map = fields.map ?? picture?.byValue?.map ?? {};
    const otherwise = fields.otherwise ?? picture?.byValue?.otherwise ?? picture?.fromData?.otherwise ?? "";
    remember({
      picture:
        next === "asset"
          ? { asset }
          : next === "byValue"
            ? { byValue: { key, map, otherwise } }
            : { fromData: { otherwise } },
      look: lookNow,
    });
    send({
      details: "picture",
      ...place,
      source: next,
      asset,
      key,
      map: JSON.stringify(map),
      otherwise,
      look: lookNow,
    });
  };
  const from = (next: Source) => {
    if (next === source) return;
    if (next === "asset") return set(next, { asset: assets[0]?.name ?? "" });
    if (next === "byValue") return set(next, { key: layout.keys[0] ?? "", map: {}, otherwise: "" });
    set(next, { otherwise: "" });
  };
  const looks = layout.choices?.pictureLooks ?? [];
  return (
    <div className="block-fields picture-fields" data-part="picture" data-source={source}>
      <select aria-label={words.pictureFrom} value={source} onChange={(event) => from(event.target.value as Source)}>
        <option value="asset" disabled={!assets.length && source !== "asset"}>
          {words.fromAsset}
        </option>
        <option value="byValue" disabled={!assets.length && source !== "byValue"}>
          {words.fromValue}
        </option>
        <option value="fromData">{words.fromData}</option>
      </select>
      {source === "asset" ? (
        <AssetChooser
          label={words.pictureAsset ?? ""}
          layout={layout}
          layerID={layerID}
          chosen={picture?.asset}
          onPick={(asset) => set("asset", { asset })}
        />
      ) : null}
      {source === "byValue" && picture?.byValue ? (
        <ByValue
          byValue={picture.byValue}
          layout={layout}
          layerID={layerID}
          onChange={(change) => set("byValue", change)}
        />
      ) : null}
      {source === "fromData" ? (
        <>
          <small>{words.fromDataNote}</small>
          <AssetSelect
            label={words.pictureOtherwiseData ?? ""}
            assets={assets.map((asset) => asset.name)}
            none={words.pictureNone ?? ""}
            value={picture?.fromData?.otherwise ?? ""}
            onPick={(otherwise) => set("fromData", { otherwise })}
          />
        </>
      ) : null}
      <select aria-label={words.look} value={look} onChange={(event) => set(source, {}, event.target.value)}>
        {looks.map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.title}
          </option>
        ))}
      </select>
    </div>
  );
}

function AssetSelect({
  label,
  assets,
  none,
  value,
  onPick,
}: {
  label: string;
  assets: string[];
  none: string;
  value: string;
  onPick: (name: string) => void;
}) {
  return (
    <select aria-label={label} value={value} onChange={(event) => onPick(event.target.value)}>
      <option value="">{none}</option>
      {value && !assets.includes(value) ? <option value={value}>{value}</option> : null}
      {assets.map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
    </select>
  );
}

/** 260 D3: this layer's pictures as tiles, one picked, and a new one added into the layer. */
export function AssetChooser({
  label,
  layout,
  layerID,
  chosen,
  onPick,
}: {
  label: string;
  layout: DetailsLayout;
  layerID: string;
  chosen?: string;
  onPick: (name: string) => void;
}) {
  const { words } = layout;
  const assets = layout.assets ?? [];
  return (
    <div className="asset-chooser" role="group" aria-label={label}>
      <div className="asset-tiles">
        {assets.map((asset) => (
          <button
            type="button"
            key={asset.name}
            aria-pressed={asset.name === chosen}
            data-asset={asset.name}
            onClick={() => asset.name !== chosen && onPick(asset.name)}
          >
            <AssetThumb asset={asset} layerID={layerID} />
            <small>{asset.name}</small>
          </button>
        ))}
        {chosen && !assets.some((asset) => asset.name === chosen) ? (
          <button type="button" aria-pressed data-asset={chosen} data-missing>
            <span className="asset-thumb">
              <Sym name="photo" />
            </span>
            <small>{chosen}</small>
          </button>
        ) : null}
      </div>
      <AddPictureFile
        layout={layout}
        layerID={layerID}
        label={words.addPictureFile ?? ""}
        onAdded={(name) => onPick(name)}
      />
    </div>
  );
}

/** 260 A key's value picks an asset, and Anything else takes the rest. */
function ByValue({
  byValue,
  layout,
  layerID,
  onChange,
}: {
  byValue: NonNullable<DetailPicture["byValue"]>;
  layout: DetailsLayout;
  layerID: string;
  onChange: (change: { key?: string; map?: Record<string, string>; otherwise?: string }) => void;
}) {
  const { words } = layout;
  const names = (layout.assets ?? []).map((asset) => asset.name);
  const [value, setValue] = useState("");
  const [asset, setAsset] = useState("");
  const keys = [...new Set([...layout.keys, ...(byValue.key ? [byValue.key] : [])])];
  const entries = Object.entries(byValue.map);
  const add = () => {
    const text = value.trim();
    const name = asset || names[0] || "";
    if (!text || !name) return;
    onChange({ map: { ...byValue.map, [text]: name } });
    setValue("");
  };
  const points = (layout.samples ?? []).map((point) => ({
    caption: point.caption,
    shown: pickedAsset({ byValue }, point.properties),
  }));
  return (
    <div className="by-value" data-layer={layerID}>
      <select
        aria-label={words.pictureKey}
        value={byValue.key}
        onChange={(event) => onChange({ key: event.target.value })}
      >
        {keys.map((key) => (
          <option key={key} value={key}>
            {key}
          </option>
        ))}
      </select>
      {entries.map(([text, name]) => (
        <div className="row layout-row" key={text} data-value={text}>
          <span className="words">{text}</span>
          <AssetSelect
            label={`${words.pictureAsset} ${text}`}
            assets={names}
            none={words.pictureNone ?? ""}
            value={name}
            onPick={(picked) => {
              const map = { ...byValue.map };
              if (picked) map[text] = picked;
              else delete map[text];
              onChange({ map });
            }}
          />
          <button
            type="button"
            aria-label={`${words.removeValue} ${text}`}
            onClick={() => {
              const map = { ...byValue.map };
              delete map[text];
              onChange({ map });
            }}
          >
            <Sym name="minus.circle" />
          </button>
        </div>
      ))}
      <div className="row layout-row add-value">
        <input
          aria-label={words.pictureValue}
          placeholder={words.pictureValue}
          value={value}
          spellCheck={false}
          autoCapitalize="off"
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && add()}
        />
        <select
          aria-label={words.pictureAsset}
          value={asset || names[0] || ""}
          onChange={(event) => setAsset(event.target.value)}
        >
          {names.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <button type="button" className="link" disabled={!value.trim()} onClick={add}>
          {words.addValue}
        </button>
      </div>
      <AssetSelect
        label={words.pictureOtherwise ?? ""}
        assets={names}
        none={words.pictureNone ?? ""}
        value={byValue.otherwise ?? ""}
        onPick={(otherwise) => onChange({ otherwise })}
      />
      {points.length ? (
        <ul className="picks" aria-label={words.pictureChecks}>
          {points.map((point, index) => (
            <li key={index} data-shows={point.shown ?? ""}>
              <small>{point.caption}</small> <b>{point.shown ?? words.pictureNone}</b>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
