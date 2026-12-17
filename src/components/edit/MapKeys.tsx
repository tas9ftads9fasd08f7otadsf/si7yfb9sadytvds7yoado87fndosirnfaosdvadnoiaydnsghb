"use client";

import { useEffect, useState } from "react";
import { enterMapKeys, loadMapKeys, useMapKeys } from "@/store/mapKeys";
import { useViewer } from "@/store/viewer";
import { Sym } from "../ui/Sym";

/** 326 Edit map's keys a copied map came without, entered here and kept on the phone, never shown again. */
export function MapKeys() {
  const mapID = useViewer((state) => state.mapID);
  const words = useViewer((state) => state.words);
  const keys = useMapKeys((state) => (state.mapID === mapID ? state.keys : null));
  const saving = useMapKeys((state) => state.saving);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (mapID) void loadMapKeys(mapID);
  }, [mapID]);
  if (!keys || (keys.keys.length === 0 && !keys.note && !keys.manual)) return null;
  const filled = Object.values(values).some((value) => value.trim() !== "");
  const save = async () => {
    if (await enterMapKeys(values)) setValues({});
  };
  return (
    <>
      {keys.note || keys.manual ? (
        <>
          <h2 className="title">{words.authorsNote}</h2>
          <div className="card" id="authorsNote">
            {keys.note ? <div className="field">{keys.note}</div> : null}
            {keys.manual ? (
              <div className="field">
                <a id="mapManual" href={keys.manual} target="_blank" rel="noopener noreferrer">
                  <Sym name="book" />
                  {words.openManual}
                </a>
              </div>
            ) : null}
          </div>
        </>
      ) : null}
      {keys.keys.length > 0 ? (
        <>
          <h2 className="title">{words.keysNeeded}</h2>
          <div className="card" id="missingKeys">
            {keys.keys.map((key) => (
              <div className="field" key={key.id}>
                <label htmlFor={`key-${key.id}`}>{key.label}</label>
                <input
                  id={`key-${key.id}`}
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={2000}
                  value={values[key.id] ?? ""}
                  disabled={saving}
                  onChange={(event) => setValues({ ...values, [key.id]: event.target.value })}
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            className="action"
            id="saveKeys"
            disabled={!filled || saving}
            onClick={() => void save()}
          >
            <Sym name="key" />
            {words.save}
          </button>
          <div className="foot-note">{words.keyLeftEmpty}</div>
        </>
      ) : null}
    </>
  );
}
