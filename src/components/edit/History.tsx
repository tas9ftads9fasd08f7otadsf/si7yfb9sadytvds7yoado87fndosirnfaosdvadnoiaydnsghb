"use client";

import { useEffect, useState } from "react";
import { historyByline } from "@/lib/history";
import type { ChangeRow } from "@/lib/types";
import { loadHistory, restoreChange, useHistory } from "@/store/history";
import { useViewer } from "@/store/viewer";
import { Sym } from "../ui/Sym";

/** 323 Edit map's Changes for a share one may edit: each change with who made it, and Undo as the app has it. */
export function History() {
  const mapID = useViewer((state) => state.mapID);
  const editable = useViewer((state) => state.editToken != null);
  const history = useHistory((state) => (state.mapID === mapID ? state.history : null));
  useEffect(() => {
    if (mapID && editable) void loadHistory(mapID);
  }, [mapID, editable]);
  if (!history?.isShown || history.rows.length === 0) return null;
  return <Changes rows={history.rows} />;
}

function Changes({ rows }: { rows: ChangeRow[] }) {
  const words = useViewer((state) => state.words);
  const restoring = useHistory((state) => state.restoring);
  const [now] = useState(() => Date.now() / 1000);
  return (
    <>
      <div className="title-row">
        <h2 className="title" id="historyTitle">
          {words.historyTitle}
        </h2>
        {restoring ? (
          <span className="foot-note" id="historyWorking">
            {words.confirmOnPhone}
          </span>
        ) : null}
      </div>
      <div className="list" id="history">
        {rows.map((row) => (
          <div className="row" key={row.id} data-change={row.id}>
            <div className="words">
              {row.lines.map((line, index) =>
                index === 0 ? <span key={index}>{line}</span> : <small key={index}>{line}</small>,
              )}
              <small>{historyByline(row, now, document.documentElement.lang || undefined)}</small>
            </div>
            {row.canRestore ? (
              <button
                type="button"
                className="icon-button"
                aria-label={`${words.historyUndo}: ${row.lines[0] ?? ""}`}
                title={words.historyUndo}
                disabled={restoring != null}
                onClick={() => void restoreChange(row.id)}
              >
                <Sym name="arrow.uturn.backward" />
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </>
  );
}
