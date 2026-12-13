"use client";

import { type FormEvent, useEffect, useState } from "react";
import { UNFILED } from "@/lib/saved";
import type { SavedChange, SavedRow } from "@/lib/types";
import { filledIn } from "@/lib/words";
import { changeSaved, deleteSaved, loadSavedMarks, moveSaved, useViewer } from "@/store/viewer";
import { MarkSymbols } from "./edit/MarkSymbols";
import { Sym } from "./ui/Sym";

const INK_FALLBACK = "#8e8e93";

/** What the form changes against the row, as the phone's change takes it: empty text empties a field. */
export function savedChangeOf(
  row: SavedRow,
  draft: { name: string; category: string; note: string; symbol: string; ink: string },
): SavedChange {
  const change: SavedChange = {};
  if (draft.name.trim() !== row.name) change.name = draft.name.trim();
  if (draft.category.trim() !== (row.category ?? "")) change.category = draft.category.trim();
  if (draft.note !== (row.note ?? "")) change.note = draft.note;
  if (draft.symbol !== (row.symbol ?? "")) change.symbol = draft.symbol;
  if (draft.ink.toLowerCase() !== (row.ink ?? "").toLowerCase()) change.ink = draft.ink;
  return change;
}

/** 308 The place panel's edit of a saved place: name, category, note, icon and colour, its folder, and Delete. */
export function SavedEditor({ row, onDone }: { row: SavedRow; onDone: () => void }) {
  const words = useViewer((state) => state.words);
  const marks = useViewer((state) => state.savedMarks);
  const folders = useViewer((state) => state.saved?.folders ?? []);
  const [name, setName] = useState(row.name);
  const [category, setCategory] = useState(row.category ?? "");
  const [note, setNote] = useState(row.note ?? "");
  const [symbol, setSymbol] = useState(row.symbol ?? "");
  const [ink, setInk] = useState(row.ink ?? "");
  const [folder, setFolder] = useState(row.folderID ?? UNFILED);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => void loadSavedMarks(), []);
  const change = savedChangeOf(row, { name, category, note, symbol, ink });
  const moved = folder !== (row.folderID ?? UNFILED);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const ok =
      (!Object.keys(change).length || (await changeSaved(row.id, change))) &&
      (!moved || (await moveSaved([row.id], folder === UNFILED ? null : folder)));
    setBusy(false);
    if (ok) onDone();
  };
  const remove = async () => {
    setBusy(true);
    if (await deleteSaved([row.id])) onDone();
    else setBusy(false);
  };
  return (
    <form className="saved-edit" id="savedEditor" onSubmit={save}>
      <label className="field">
        <small>{words.name}</small>
        <input
          type="text"
          id="savedName"
          value={name}
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="field">
        <small>{words.publishCategory}</small>
        <input
          type="text"
          id="savedCategory"
          value={category}
          autoComplete="off"
          onChange={(event) => setCategory(event.target.value)}
        />
      </label>
      <label className="field">
        <small>{words.note}</small>
        <textarea id="savedNote" value={note} rows={3} onChange={(event) => setNote(event.target.value)} />
      </label>
      <label className="field">
        <small>{words.folder}</small>
        <select id="savedFolderOf" value={folder} onChange={(event) => setFolder(event.target.value)}>
          <option value={UNFILED}>{words.unfiledSaved}</option>
          {folders
            .filter((each) => each.canEdit !== false || each.id === row.folderID)
            .map((each) => (
              <option key={each.id} value={each.id}>
                {each.name}
              </option>
            ))}
        </select>
      </label>
      <div className="field">
        <small>{words.icon}</small>
      </div>
      {marks ? <MarkSymbols section={{ ...marks, value: symbol || null }} pick={setSymbol} /> : null}
      <div className="field saved-ink">
        <small>{words.apiColour}</small>
        <input
          type="color"
          id="savedInk"
          aria-label={words.pickColour}
          value={(ink || INK_FALLBACK).toLowerCase()}
          onChange={(event) => setInk(event.target.value)}
        />
        {ink ? (
          <button type="button" className="tool" id="savedInkClear" onClick={() => setInk("")}>
            {words.remove}
          </button>
        ) : null}
      </div>
      <div className="buttons">
        <button type="button" className="action" id="savedEditCancel" onClick={onDone}>
          {words.cancel}
        </button>
        <button
          type="submit"
          className="action"
          id="savedEditSave"
          disabled={busy || !name.trim() || (!moved && !Object.keys(change).length)}
        >
          {words.save}
        </button>
      </div>
      {asking ? (
        <div className="password confirm-delete" id="savedDeleteAsk" role="alertdialog" aria-label={words.deleteAction}>
          <b>{filledIn(words.deleteSavedAsk, "count", "1")}</b>
          <span>{words.cannotUndo}</span>
          <div className="buttons">
            <button type="button" className="action" onClick={() => setAsking(false)}>
              {words.cancel}
            </button>
            <button
              type="button"
              className="action danger"
              id="savedDeleteYes"
              disabled={busy}
              onClick={() => void remove()}
            >
              <Sym name="trash" />
              {words.deleteAction}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="action danger" id="savedDelete" onClick={() => setAsking(true)}>
          <Sym name="trash" />
          {words.deleteAction}
        </button>
      )}
    </form>
  );
}
