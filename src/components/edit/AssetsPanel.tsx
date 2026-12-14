"use client";

import { useEffect, useRef, useState } from "react";
import { backend } from "@backend";
import type { Answer } from "@/backend/types";
import {
  ASSET_FILTERS,
  ASSET_NAME,
  type AssetFilter,
  assetRef,
  assetUses,
  filtered,
  freeName,
  isPictureLink,
  nameFromFile,
  refusedFile,
} from "@/lib/assets";
import type { AssetListing, DetailsLayout, LayerAsset } from "@/lib/types";
import { changeAssets, loadAssets, notice, useViewer } from "@/store/viewer";
import { CommitField } from "../ui/CommitField";
import { Sym } from "../ui/Sym";
import { AddPictureFile, typeOf } from "./AddPictureFile";
import { AssetThumb } from "./AssetThumb";

const said = (text: string | undefined, fields: Record<string, string | number>) =>
  Object.entries(fields).reduce((line, [key, value]) => line.replace(`{${key}}`, String(value)), text ?? "");

/** A link's name: the last part of its path, else its host. */
function nameFromLink(address: string): string {
  try {
    const url = new URL(address.replace(/\{([^}]*)\}/g, "$1"));
    const last = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() ?? "");
    return nameFromFile(last) || nameFromFile(url.hostname);
  } catch {
    return "";
  }
}

/** 260 A2: the layer's pictures as a grid with filters and ways to add; A3: one picture's page. */
export function AssetsPanel({ layout, layerID }: { layout: DetailsLayout; layerID: string }) {
  const { words } = layout;
  const [listing, setListing] = useState<AssetListing | null>(null);
  const [filter, setFilter] = useState<AssetFilter>("all");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void loadAssets(layerID).then((answered) => current && setListing(answered));
    return () => {
      current = false;
    };
  }, [layerID]);
  const assets = listing?.assets ?? layout.assets ?? [];
  const uses = assetUses(layout);
  const shown = filtered(assets, filter, uses);
  const unused = assets.filter((asset) => !uses.has(asset.name)).length;
  const names = assets.map((asset) => asset.name);
  const chosen = assets.find((asset) => asset.name === open) ?? null;
  const done = (answered: AssetListing | null) => {
    if (answered) setListing(answered);
    return answered;
  };
  return (
    <div className="assets-layout">
      <div className="details-pane assets-pane">
        <small className="totals" data-totals>
          {said(words.assetsTotals, { count: assets.length, unused })}
        </small>
        <div className="filters" role="group" aria-label={words.assetsFilter}>
          {ASSET_FILTERS.map((kind) => (
            <button
              type="button"
              key={kind}
              aria-pressed={filter === kind}
              data-filter={kind}
              onClick={() => setFilter(kind)}
            >
              {words[`assets_${kind}`]}
            </button>
          ))}
        </div>
        <div className="asset-grid" role="group" aria-label={words.assets}>
          {shown.map((asset) => {
            const count = uses.get(asset.name)?.length ?? 0;
            return (
              <button
                type="button"
                key={asset.name}
                className="asset-card"
                aria-pressed={asset.name === open}
                data-asset={asset.name}
                onClick={() => setOpen(asset.name)}
              >
                <AssetThumb asset={asset} layerID={layerID} />
                <b>{asset.name}</b>
                <small>{count ? said(words.assetUsed, { count }) : words.assetNotUsed}</small>
              </button>
            );
          })}
        </div>
        {shown.length === 0 ? <p className="empty">{words.assetsNone}</p> : null}
        <div className="add-pictures">
          <AddPictureFile
            layout={layout}
            layerID={layerID}
            listing={listing}
            label={words.addPictureFile ?? ""}
            onAdded={(name, answered) => {
              done(answered);
              setOpen(name);
            }}
          />
          <AddLink
            layout={layout}
            held={names}
            onAdd={async (add) => {
              const answered = done(
                await changeAssets(layerID, (mapID, layer) => backend.addAsset?.(mapID, layer, add)),
              );
              if (answered) setOpen(add.name);
            }}
          />
          {listing?.sets ? (
            <ImportSet
              words={listing.sets}
              onImport={async (address) =>
                done(await changeAssets(layerID, (mapID, layer) => backend.importAssetSet?.(mapID, layer, address)))
              }
            />
          ) : null}
        </div>
      </div>
      <div className="details-pane asset-pane">
        {chosen ? (
          <OneAsset
            key={chosen.name}
            asset={chosen}
            layout={layout}
            layerID={layerID}
            listing={listing}
            used={uses.get(chosen.name) ?? []}
            held={names}
            done={done}
            close={() => setOpen(null)}
            reopen={setOpen}
          />
        ) : (
          <p className="empty">{words.assetPick}</p>
        )}
      </div>
    </div>
  );
}

/** Link to a picture: an `https` address that may hold `{keys}`, named from its last part. */
function AddLink({
  layout,
  held,
  onAdd,
}: {
  layout: DetailsLayout;
  held: string[];
  onAdd: (add: { name: string; url: string; offline?: boolean }) => Promise<void>;
}) {
  const { words } = layout;
  const [address, setAddress] = useState("");
  const [offline, setOffline] = useState(false);
  const keyed = /\{[^}]*\}/.test(address);
  const valid = isPictureLink(address);
  const add = async () => {
    if (!valid) return notice(words.assetBadLink ?? "");
    const name = freeName(nameFromLink(address) || "link", held);
    await onAdd({ name, url: address.trim(), ...(offline && !keyed ? { offline: true } : {}) });
    setAddress("");
  };
  return (
    <form
      className="row add-link"
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      <input
        type="url"
        aria-label={words.addPictureLink}
        placeholder="https://"
        value={address}
        spellCheck={false}
        autoCapitalize="off"
        onChange={(event) => setAddress(event.target.value)}
      />
      {keyed ? null : (
        <label className="check">
          <input type="checkbox" checked={offline} onChange={(event) => setOffline(event.target.checked)} />
          {words.assetOffline}
        </label>
      )}
      <button type="submit" disabled={!address.trim()}>
        {words.addPictureLink}
      </button>
    </form>
  );
}

/** 314 Import a set from a link, as the app's page: the phone fetches it, so the form waits. */
function ImportSet({
  words,
  onImport,
}: {
  words: NonNullable<AssetListing["sets"]>;
  onImport: (address: string) => Promise<AssetListing | null>;
}) {
  const [address, setAddress] = useState("");
  const [fetching, setFetching] = useState(false);
  const run = async () => {
    if (!address.trim() || fetching) return;
    setFetching(true);
    const answered = await onImport(address.trim()).finally(() => setFetching(false));
    if (answered) setAddress("");
  };
  return (
    <form
      className="import-set"
      aria-label={words.title}
      aria-busy={fetching}
      onSubmit={(event) => {
        event.preventDefault();
        void run();
      }}
    >
      <b>{words.title}</b>
      <div className="row">
        <input
          type="url"
          aria-label={words.address}
          placeholder="https://example.org/markers.laysets"
          value={address}
          spellCheck={false}
          autoCapitalize="off"
          disabled={fetching}
          onChange={(event) => setAddress(event.target.value)}
        />
        <button type="submit" disabled={!address.trim() || fetching}>
          {words.commit}
        </button>
      </div>
      <small role="status">{fetching ? words.fetching : words.note}</small>
    </form>
  );
}

function OneAsset({
  asset,
  layout,
  layerID,
  listing,
  used,
  held,
  done,
  close,
  reopen,
}: {
  asset: LayerAsset;
  layout: DetailsLayout;
  layerID: string;
  listing: AssetListing | null;
  used: { title: string; handle: string }[];
  held: string[];
  done: (listing: AssetListing | null) => AssetListing | null;
  close: () => void;
  reopen: (name: string) => void;
}) {
  const { words } = layout;
  const shared = useViewer((state) => state.words);
  const replacing = useRef<HTMLInputElement>(null);
  const ask = (run: (mapID: string, layer: string) => Promise<Answer<AssetListing>> | undefined) =>
    changeAssets(layerID, run).then(done);
  const rename = async (to: string) => {
    const next = to.trim();
    if (next === asset.name) return;
    if (!ASSET_NAME.test(next)) return notice(words.assetBadName ?? "");
    if (held.includes(next)) return notice(words.assetNameTaken ?? "");
    if (await ask((mapID, layer) => backend.renameAsset?.(mapID, layer, asset.name, next))) reopen(next);
  };
  const duplicate = async () => {
    const name = freeName(`${asset.name}-copy`.slice(0, 40), held);
    if (await ask((mapID, layer) => backend.addAsset?.(mapID, layer, { name, copyOf: asset.name }))) reopen(name);
  };
  const remove = async () => {
    if (await ask((mapID, layer) => backend.removeAsset?.(mapID, layer, asset.name))) close();
  };
  const copy = () => {
    void navigator.clipboard?.writeText(assetRef(asset.name));
    notice(shared.copied ?? "");
  };
  const replaceFile = (file: File | undefined) => {
    if (replacing.current) replacing.current.value = "";
    if (!file) return;
    const refused = refusedFile({ type: typeOf(file), size: file.size }, listing?.accepts, listing?.limits.file);
    if (refused) return notice(words[refused] ?? refused);
    void ask((mapID, layer) => backend.replaceAsset?.(mapID, layer, asset.name, { file }));
  };
  return (
    <div className="one-asset" data-asset={asset.name}>
      <div className="pane-title">
        <small>{words.assetOne}</small>
        <b>{asset.name}</b>
      </div>
      <AssetThumb asset={asset} layerID={layerID} />
      <CommitField
        value={asset.name}
        aria-label={words.assetName}
        spellCheck={false}
        autoCapitalize="off"
        onCommit={(to) => void rename(to)}
      />
      <small>{words.assetRenameNote}</small>
      <div className="row copy-ref">
        <code>{assetRef(asset.name)}</code>
        <button type="button" className="link" onClick={copy}>
          {shared.copy}
        </button>
      </div>
      {asset.url !== undefined ? (
        <CommitField
          type="url"
          value={asset.url}
          aria-label={words.assetLink}
          spellCheck={false}
          autoCapitalize="off"
          onCommit={(url) => {
            if (!isPictureLink(url)) return notice(words.assetBadLink ?? "");
            if (url.trim() !== asset.url)
              void ask((mapID, layer) => backend.replaceAsset?.(mapID, layer, asset.name, { url: url.trim() }));
          }}
        />
      ) : (
        <small>
          {said(words.assetBytes, { bytes: asset.bytes ?? 0, width: asset.width ?? 0, height: asset.height ?? 0 })}
        </small>
      )}
      <div className="used-in">
        <b>{words.assetUsedIn}</b>
        {used.length ? (
          <ul>
            {used.map((use) => (
              <li key={use.handle + use.title}>{use.title}</li>
            ))}
          </ul>
        ) : (
          <small>{words.assetNotUsed}</small>
        )}
      </div>
      <div className="buttons">
        <button type="button" className="pill" onClick={() => replacing.current?.click()}>
          <Sym name="arrow.triangle.2.circlepath" />
          {words.assetReplace}
        </button>
        <input
          ref={replacing}
          type="file"
          hidden
          data-replace-file
          aria-label={words.assetReplace}
          accept={(listing?.accepts ?? ["image/png", "image/svg+xml", "image/jpeg"]).join(",")}
          onChange={(event) => replaceFile(event.target.files?.[0])}
        />
        <button type="button" className="pill" onClick={() => void duplicate()}>
          <Sym name="plus.square.on.square" />
          {words.assetDuplicate}
        </button>
        <button type="button" className="pill danger" onClick={() => void remove()}>
          <Sym name="trash" />
          {words.assetDelete}
        </button>
      </div>
      <small>{words.assetDeleteNote}</small>
    </div>
  );
}
