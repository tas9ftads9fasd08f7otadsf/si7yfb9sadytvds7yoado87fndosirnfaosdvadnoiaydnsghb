"use client";

import { type FormEvent, useEffect, useState } from "react";
import { type SavedFilter, ALL_SAVED, UNFILED } from "@/lib/saved";
import type { SavedFormat, SavedImportPreview, SavedListing } from "@/lib/types";
import { exportSaved, importSaved, previewSavedImport, useViewer } from "@/store/viewer";

const FORMATS: { id: SavedFormat; title: string; note: "exportKmz" | "exportKml" | "exportGpx" | "exportGeojson" }[] = [
  { id: "kmz", title: "KMZ", note: "exportKmz" },
  { id: "kml", title: "KML", note: "exportKml" },
  { id: "gpx", title: "GPX", note: "exportGpx" },
  { id: "geojson", title: "GeoJSON", note: "exportGeojson" },
];

/** The file types Saved opens, as the app's Files picker takes them. */
export const SAVED_FILES = ".gpx,.kml,.kmz,.geojson,.json";

/** 318 What Export takes: the places ticked, else the folder shown, else everything. */
export function exportScope(filter: SavedFilter, ticked: string[]): { folder?: string; ids?: string[] } {
  if (ticked.length) return { ids: ticked };
  if (filter.folder !== ALL_SAVED && filter.folder !== UNFILED) return { folder: filter.folder };
  return {};
}

/** 318 Export as, as the app's sheet: a format with what it cannot carry, then the download. */
export function SavedExportForm({
  filter,
  ticked,
  onDone,
}: {
  filter: SavedFilter;
  ticked: string[];
  onDone: () => void;
}) {
  const words = useViewer((state) => state.words);
  const [format, setFormat] = useState<SavedFormat>("kmz");
  const [busy, setBusy] = useState(false);
  const chosen = FORMATS.find((each) => each.id === format) ?? FORMATS[0]!;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    await exportSaved(format, exportScope(filter, ticked));
    setBusy(false);
    onDone();
  };
  return (
    <form className="password saved-form" id="savedExportForm" aria-label={words.exportSaved} onSubmit={submit}>
      <div className="chips" role="group" aria-label={words.exportAs}>
        {FORMATS.map((each) => (
          <button
            type="button"
            key={each.id}
            data-format={each.id}
            className={each.id === format ? "picked" : undefined}
            aria-pressed={each.id === format}
            onClick={() => setFormat(each.id)}
          >
            {each.title}
          </button>
        ))}
      </div>
      <small id="savedExportNote">{words[chosen.note]}</small>
      <div className="buttons">
        <button type="button" className="action" onClick={onDone}>
          {words.cancel}
        </button>
        <button type="submit" className="action" id="savedExportYes" disabled={busy}>
          {words.exportSaved}
        </button>
      </div>
    </form>
  );
}

/** 318 Import into a folder, as the app's sheet: what the file holds, where it goes, then Import. */
export function SavedImportForm({
  file,
  saved,
  into: first,
  onDone,
}: {
  file: File;
  saved: SavedListing;
  into: string;
  onDone: () => void;
}) {
  const words = useViewer((state) => state.words);
  const [into, setInto] = useState(first);
  const [folderName, setFolderName] = useState("");
  const [keepFolders, setKeepFolders] = useState(false);
  const [preview, setPreview] = useState<SavedImportPreview | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const stem = file.name.replace(/\.[^.]*$/, "");
  useEffect(() => {
    let current = true;
    void previewSavedImport({ file, into, keepFolders }).then((told) => {
      if (!current) return;
      setPreview(told);
      setFailed(!told);
    });
    return () => {
      current = false;
    };
  }, [file, into, keepFolders]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    if (await importSaved({ file, into, folderName, keepFolders })) onDone();
    else setBusy(false);
  };
  return (
    <form
      className="password saved-form saved-import"
      id="savedImportForm"
      aria-label={preview?.title ?? words.importSaved}
      aria-busy={!preview && !failed}
      onSubmit={submit}
    >
      {preview ? <b>{preview.title}</b> : null}
      {preview ? <span id="savedImportCounts">{preview.summary}</span> : null}
      <label className="field">
        <small>{words.folder}</small>
        <select id="savedImportInto" value={into} onChange={(event) => setInto(event.target.value)}>
          <option value="new">{words.newFolder}</option>
          {saved.folders
            .filter((each) => each.canEdit !== false)
            .map((each) => (
              <option key={each.id} value={each.id}>
                {each.name}
              </option>
            ))}
          <option value="unfiled">{words.unfiledSaved}</option>
        </select>
      </label>
      {into === "new" ? (
        <input
          type="text"
          id="savedImportName"
          aria-label={words.name}
          value={folderName}
          placeholder={stem}
          autoComplete="off"
          onChange={(event) => setFolderName(event.target.value)}
        />
      ) : null}
      {preview?.keepFolders ? (
        <label className="check">
          <input
            type="checkbox"
            id="savedImportKeepFolders"
            checked={keepFolders}
            onChange={(event) => setKeepFolders(event.target.checked)}
          />
          {preview.keepFolders}
        </label>
      ) : null}
      {preview?.skippedNote ? <small id="savedImportSkipped">{preview.skippedNote}</small> : null}
      <div className="buttons">
        <button type="button" className="action" onClick={onDone}>
          {words.cancel}
        </button>
        <button
          type="submit"
          className="action"
          id="savedImportYes"
          disabled={busy || !preview || preview.importable === 0}
        >
          {words.importSaved}
        </button>
      </div>
    </form>
  );
}
