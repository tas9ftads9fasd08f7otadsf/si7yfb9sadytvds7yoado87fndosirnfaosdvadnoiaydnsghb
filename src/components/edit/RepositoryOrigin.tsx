"use client";

import { readOrigin } from "@/lib/origin";
import type { Portable } from "@/lib/types";
import { useViewer } from "@/store/viewer";
import { Sym } from "../ui/Sym";

/** 333 Edit map's From a repository: where a repository map came from and whether it differs; sent from the app. */
export function RepositoryOrigin({ portable }: { portable: Portable }) {
  const words = useViewer((state) => state.words);
  const origin = readOrigin(portable.origin);
  if (!origin) return null;
  return (
    <>
      <h2 className="title">{words.originTitle}</h2>
      <div className="card" id="repositoryOrigin" data-changed={origin.changedHere}>
        <div className="field">
          <strong data-origin-repository>{origin.repository}</strong>
          <small data-origin-branch>
            {words.originBranch}: {origin.branch}
          </small>
          <small data-origin-path>
            {words.originPath}: {origin.path}
          </small>
          <small data-origin-state>
            <Sym name={origin.changedHere ? "pencil" : "checkmark"} />
            <b>{origin.changedHere ? words.originChanged : words.originSame}</b>
          </small>
          <small>{origin.changedHere ? words.originChangedNote : words.originSameNote}</small>
          {origin.url ? (
            <small>
              <a href={origin.url} target="_blank" rel="noopener noreferrer" data-origin-link>
                {words.originOpen}
              </a>
            </small>
          ) : null}
        </div>
      </div>
    </>
  );
}
