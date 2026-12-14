"use client";

import { useState } from "react";

const NAME_KEY = "riki_name";
const HINT_LENGTH = 18;

/** 313 A key as its chip's title: the name key is said by the phone's word for it. */
export function keyTitle(key: string, words: Record<string, string>): string {
  return key === NAME_KEY && words.keyName ? words.keyName : key;
}

/** 313 A value short enough for a chip, on one line, as the app's FeatureKeyField cuts it. */
export function keyHint(value: string | undefined): string | undefined {
  const line = value?.split(/\r?\n/).join(" ").trim();
  if (!line) return undefined;
  return line.length > HINT_LENGTH ? `${line.slice(0, HINT_LENGTH - 1)}…` : line;
}

/** 313 What a field holds once a key is picked: added after what is written, or alone. */
export function pickedText(text: string, key: string, composes: boolean): string {
  const token = `{${key}}`;
  const current = text.trim();
  return composes && current ? `${current} ${token}` : token;
}

/** 313 Whether a field already reads a key, as the app's chips show it chosen. */
export function readsKey(text: string, key: string, composes: boolean): boolean {
  if (composes) return text.includes(`{${key}}`);
  return text.trim().replace(/^\{(.*)\}$/, "$1") === key;
}

const SHOWN = 8;

/** 313 The app's Use key chips under a field that reads keys, each with the sample's value. */
export function KeyChips({
  label,
  text,
  keys,
  words,
  values,
  composes = true,
  onPick,
}: {
  label: string;
  text: string;
  keys: string[];
  words: Record<string, string>;
  values?: Record<string, string>;
  composes?: boolean;
  onPick: (text: string) => void;
}) {
  const [all, setAll] = useState(false);
  // Two picks before the phone's answer must build on each other, not on the stale listing.
  const [sent, setSent] = useState<{ base: string; text: string } | null>(null);
  const shown = sent && sent.base === text ? sent.text : text;
  const useKey = words.useKey;
  if (!useKey || keys.length === 0) return null;
  const pick = (key: string) => {
    const next = pickedText(shown, key, composes);
    setSent({ base: text, text: next });
    onPick(next);
  };
  const chip = (key: string) => {
    const title = keyTitle(key, words);
    const hint = keyHint(values?.[key]);
    const use = useKey.replace("{key}", title);
    return (
      <button
        type="button"
        key={key}
        className={readsKey(shown, key, composes) ? "picked" : undefined}
        aria-pressed={readsKey(shown, key, composes)}
        aria-label={hint ? `${use}, ${hint}` : use}
        onClick={() => pick(key)}
      >
        {title}
        {hint ? <small> {hint}</small> : null}
      </button>
    );
  };
  const listed = all ? keys : keys.slice(0, SHOWN);
  return (
    <div className="chips key-chips" role="group" aria-label={label}>
      {listed.map(chip)}
      {keys.length > SHOWN ? (
        <button type="button" className="all" aria-expanded={all} onClick={() => setAll(!all)}>
          {words.allKeys ?? "…"}
        </button>
      ) : null}
    </div>
  );
}
