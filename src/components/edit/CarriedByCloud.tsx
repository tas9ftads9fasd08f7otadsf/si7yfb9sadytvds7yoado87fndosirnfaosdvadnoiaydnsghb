"use client";

import type { CloudRow } from "@/lib/types";
import { change } from "@/store/viewer";
import { Switch } from "../ui/Switch";

/** 408 Edit map's iCloud section, heading Sharing as on the phone. */
export function CarriedByCloud({ row }: { row: CloudRow }) {
  return (
    <>
      <h2 className="title">iCloud</h2>
      <div className="list" id="mapICloud">
        <div className="row">
          <div className="words">
            {row.title}
            <small>{row.detail}</small>
          </div>
          {row.isOn !== undefined ? (
            <Switch
              isOn={row.isOn}
              label={row.title}
              onChange={(carried) => void change({ kind: "iCloud", carried })}
            />
          ) : row.value ? (
            <span>{row.value}</span>
          ) : null}
        </div>
      </div>
    </>
  );
}
