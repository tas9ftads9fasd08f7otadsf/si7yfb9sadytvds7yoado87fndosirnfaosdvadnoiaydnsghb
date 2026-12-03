"use client";

import { useState } from "react";
import type { APIRead } from "@/lib/types";
import { readingStations, stationShown } from "@/lib/weather";
import { addAPI, readAPI, useViewer } from "@/store/viewer";
import { Stations, withStations } from "./APILayer";
import { Sym } from "../ui/Sym";

const NO_ASK = { cookies: null, cookie: "" };

/** 245 TestFlight ABrh: a network's address, its stations and what they show; no API keys. */
export function StationsLayer({ start }: { start: string }) {
  const words = useViewer((state) => state.words);
  const [address, setAddress] = useState(start);
  const [name, setName] = useState("");
  const [read, setRead] = useState<APIRead | null>(null);
  const [reading, setReading] = useState(false);
  const network = read?.reading ? stationShown(read.reading) : null;
  const ask = async () => {
    setReading(true);
    setRead(withStations(await readAPI(address.trim(), null, NO_ASK)));
    setReading(false);
  };
  return (
    <>
      <h2 className="title">{words.weatherStations}</h2>
      <div className="card" id="stationsCard">
        <div className="field">
          <input
            type="url"
            id="stationsAddress"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://…"
            aria-label={words.apiAddress}
            value={address}
            onChange={(event) => {
              setAddress(event.target.value);
              setRead(null);
            }}
          />
        </div>
      </div>
      <button type="button" className="action" id="readStations" disabled={!address.trim() || reading} onClick={ask}>
        {words.apiRead}
      </button>
      {read?.reading && network ? (
        <>
          <div className="foot-note" id="stationsFound">
            {words.stationsFound.replace("{count}", String(read.points))}
          </div>
          <Stations
            shown={network}
            onShown={(each) => read.reading && setRead({ ...read, reading: readingStations(read.reading, each) })}
          />
          <div className="card">
            <div className="field">
              <label htmlFor="stationsName">{words.name}</label>
              <input
                type="text"
                id="stationsName"
                autoComplete="off"
                placeholder={read.name}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
          </div>
          <button
            type="button"
            className="action"
            id="addStations"
            disabled={!read.points}
            onClick={() => read.reading && void addAPI(address.trim(), read.reading, name.trim() || read.name, NO_ASK)}
          >
            <Sym name="plus" />
            {words.add}
          </button>
        </>
      ) : read ? (
        <div className="foot-note" id="stationsNotNetwork">
          {words.stationsNotNetwork}
        </div>
      ) : null}
    </>
  );
}
