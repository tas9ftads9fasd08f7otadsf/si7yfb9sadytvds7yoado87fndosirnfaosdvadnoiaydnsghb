"use client";

import { type FormEvent, useRef, useState } from "react";
import { type SavedFilter, UNFILED } from "@/lib/saved";
import type { SavedListing } from "@/lib/types";
import { filledIn } from "@/lib/words";
import {
  addSavedFolder,
  deleteSaved,
  deleteSavedFolder,
  moveSaved,
  renameSavedFolder,
  useViewer,
} from "@/store/viewer";
import { SAVED_FILES, SavedExportForm, SavedImportForm } from "./SavedFiles";
import { Sym } from "./ui/Sym";

type Asking = null | "new" | "rename" | "deleteFolder" | "deleteSelected" | "export" | "import";

/** 308 A folder's name, asked for as the phone's sheet asks it: one field, Cancel and the button. */
function NameForm({
  id,
  initial,
  confirm,
  onDone,
  onCancel,
}: {
  id: string;
  initial: string;
  confirm: string;
  onDone: (name: string) => Promise<boolean>;
  onCancel: () => void;
}) {
  const words = useViewer((state) => state.words);
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    if (!(await onDone(name.trim()))) setBusy(false);
  };
  return (
    <form className="password saved-form" id={id} onSubmit={submit}>
      <input
        type="text"
        id={`${id}-name`}
        aria-label={words.name}
        value={name}
        autoFocus
        autoComplete="off"
        placeholder={words.name}
        onChange={(event) => setName(event.target.value)}
      />
      <div className="buttons">
        <button type="button" className="action" onClick={onCancel}>
          {words.cancel}
        </button>
        <button type="submit" className="action" id={`${id}-yes`} disabled={busy || !name.trim()}>
          {confirm}
        </button>
      </div>
    </form>
  );
}

/** 308 The Saved tab's folder and selection tools: New folder, Select, a folder's Rename and Delete. */
export function SavedTools({
  saved,
  filter,
  selecting,
  ticked,
  setSelecting,
  setTicked,
}: {
  saved: SavedListing;
  filter: SavedFilter;
  selecting: boolean;
  ticked: ReadonlySet<string>;
  setSelecting: (on: boolean) => void;
  setTicked: (ticked: Set<string>) => void;
}) {
  const words = useViewer((state) => state.words);
  const [asking, setAsking] = useState<Asking>(null);
  const [target, setTarget] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const picking = useRef<HTMLInputElement>(null);
  if (saved.canEdit !== true) return null;
  const folder = saved.folders.find((each) => each.id === filter.folder);
  const choose = (kind: Asking) => setAsking(asking === kind ? null : kind);
  const finish = (ok: boolean) => {
    if (ok) setAsking(null);
    return ok;
  };
  const afterSelection = (ok: boolean) => {
    if (ok) {
      setAsking(null);
      setSelecting(false);
      setTicked(new Set());
      setTarget("");
    }
  };
  const chosen = [...ticked];
  return (
    <>
      <div className="chips saved-tools" id="savedTools">
        <button type="button" id="savedNewFolder" onClick={() => choose("new")}>
          <Sym name="folder.badge.plus" /> {words.newFolder}
        </button>
        <button
          type="button"
          id="savedSelect"
          className={selecting ? "picked" : undefined}
          aria-pressed={selecting}
          onClick={() => {
            setSelecting(!selecting);
            setTicked(new Set());
            setAsking(null);
          }}
        >
          {words.selectSaved}
        </button>
        {folder?.canRename ? (
          <button type="button" id="savedRenameFolder" onClick={() => choose("rename")}>
            {words.rename}
          </button>
        ) : null}
        {folder?.canDelete ? (
          <button type="button" id="savedDeleteFolder" onClick={() => choose("deleteFolder")}>
            {words.deleteFolder}
          </button>
        ) : null}
        {saved.files === true ? (
          <>
            <button type="button" id="savedExport" onClick={() => choose("export")}>
              <Sym name="square.and.arrow.up" /> {words.exportSaved}
            </button>
            <button type="button" id="savedImport" onClick={() => picking.current?.click()}>
              <Sym name="square.and.arrow.down" /> {words.importSavedFile}
            </button>
            <input
              ref={picking}
              type="file"
              hidden
              id="savedImportFile"
              aria-label={words.importSavedFile}
              accept={SAVED_FILES}
              onChange={(event) => {
                const picked = event.target.files?.[0];
                event.target.value = "";
                if (!picked) return;
                setFile(picked);
                setAsking("import");
              }}
            />
          </>
        ) : null}
      </div>
      {asking === "export" ? <SavedExportForm filter={filter} ticked={chosen} onDone={() => setAsking(null)} /> : null}
      {asking === "import" && file ? (
        <SavedImportForm
          key={file.name + file.size + file.lastModified}
          file={file}
          saved={saved}
          into={folder?.canEdit !== false && folder ? folder.id : "new"}
          onDone={() => {
            setAsking(null);
            setFile(null);
          }}
        />
      ) : null}
      {asking === "new" ? (
        <NameForm
          id="savedNewForm"
          initial=""
          confirm={words.add}
          onCancel={() => setAsking(null)}
          onDone={async (name) => finish(await addSavedFolder(name))}
        />
      ) : null}
      {asking === "rename" && folder ? (
        <NameForm
          id="savedRenameForm"
          initial={folder.name}
          confirm={words.done}
          onCancel={() => setAsking(null)}
          onDone={async (name) => finish(name === folder.name || (await renameSavedFolder(folder.id, name)))}
        />
      ) : null}
      {asking === "deleteFolder" && folder ? (
        <form
          className="password confirm-delete"
          id="savedDeleteFolderAsk"
          role="alertdialog"
          aria-label={filledIn(words.deleteFolderAsk, "name", folder.name)}
          onSubmit={(event) => event.preventDefault()}
        >
          <b>{filledIn(words.deleteFolderAsk, "name", folder.name)}</b>
          <div className="buttons">
            <button type="button" className="action" onClick={() => setAsking(null)}>
              {words.cancel}
            </button>
            <button
              type="button"
              className="action"
              id="savedKeepFeatures"
              onClick={async () => finish(await deleteSavedFolder(folder.id, true))}
            >
              {words.keepFeaturesUnfiled}
            </button>
            <button
              type="button"
              className="action danger"
              id="savedDeleteFeatures"
              onClick={async () => finish(await deleteSavedFolder(folder.id, false))}
            >
              <Sym name="trash" />
              {words.deleteFeaturesToo}
            </button>
          </div>
        </form>
      ) : null}
      {selecting ? (
        <div className="saved-selection" id="savedSelection">
          <label className="field">
            <select
              id="savedMoveTo"
              aria-label={words.moveSavedTo}
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            >
              <option value="" disabled>
                {words.moveSavedTo}
              </option>
              <option value={UNFILED}>{words.unfiledSaved}</option>
              {saved.folders
                .filter((each) => each.canEdit !== false)
                .map((each) => (
                  <option key={each.id} value={each.id}>
                    {each.name}
                  </option>
                ))}
            </select>
          </label>
          <div className="buttons">
            <button
              type="button"
              className="action"
              id="savedMove"
              disabled={!chosen.length || !target}
              onClick={async () => afterSelection(await moveSaved(chosen, target === UNFILED ? null : target))}
            >
              {words.moveSaved}
            </button>
            <button
              type="button"
              className="action danger"
              id="savedDeleteSelected"
              disabled={!chosen.length}
              onClick={() => choose("deleteSelected")}
            >
              <Sym name="trash" />
              {words.deleteAction}
            </button>
          </div>
        </div>
      ) : null}
      {asking === "deleteSelected" && chosen.length ? (
        <form
          className="password confirm-delete"
          id="savedDeleteSelectedAsk"
          role="alertdialog"
          aria-label={filledIn(words.deleteSavedAsk, "count", String(chosen.length))}
          onSubmit={(event) => event.preventDefault()}
        >
          <b>{filledIn(words.deleteSavedAsk, "count", String(chosen.length))}</b>
          <span>{words.cannotUndo}</span>
          <div className="buttons">
            <button type="button" className="action" onClick={() => setAsking(null)}>
              {words.cancel}
            </button>
            <button
              type="button"
              className="action danger"
              id="savedDeleteSelectedYes"
              onClick={async () => afterSelection(await deleteSaved(chosen))}
            >
              <Sym name="trash" />
              {words.deleteAction}
            </button>
          </div>
        </form>
      ) : null}
    </>
  );
}
