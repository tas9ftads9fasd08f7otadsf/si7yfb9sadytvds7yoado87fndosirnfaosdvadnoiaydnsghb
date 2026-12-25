"use client";

import type { Portable, RepositoryOrigin, SharedMap } from "@/lib/types";
import { originOf, repositoryPlace } from "@/lib/repository";
import { filledIn } from "@/lib/words";
import { useViewer } from "@/store/viewer";
import { Sym } from "./ui/Sym";

const hostWord = (words: Record<string, string | undefined>, origin: RepositoryOrigin) =>
  origin.host === "github" ? words.repositoryGitHub : words.repositoryGitLab;

/** 332 A map card's line saying which repository the map came from, and a mark once edited here. */
export function RepositoryPill({ shared }: { shared: SharedMap }) {
  const words = useViewer((state) => state.words);
  const origin = shared.repository;
  if (!origin) return null;
  const host = hostWord(words, origin);
  return (
    <>
      <span className="pill-tag plain" data-repository={origin.host}>
        {filledIn(filledIn(words.repositoryFrom ?? "", "host", host ?? ""), "name", origin.name)}
      </span>
      {origin.changedHere ? (
        <span className="pill-tag busy" data-changed-here>
          {words.repositoryChangedHere}
        </span>
      ) : null}
    </>
  );
}

/** 371 Edit map's card of a repository map: its host, repository, branch and file, and whether it differs. */
export function RepositoryCard({ portable }: { portable: Portable }) {
  const words = useViewer((state) => state.words);
  const device = useViewer((state) => state.device);
  const origin = originOf(portable, device);
  if (!origin) return null;
  const host = hostWord(words, origin);
  return (
    <>
      <h2 className="title">{words.originTitle}</h2>
      <div className="card" id="repositoryOrigin" data-changed={origin.changedHere}>
        <div className="field">
          <label>{words.repositoryHost}</label>
          <span data-repository-host>{host}</span>
        </div>
        <div className="field">
          <label>{words.repository}</label>
          <span data-repository-name>{origin.name}</span>
        </div>
        <div className="field">
          <label>{words.repositoryBranch}</label>
          <span data-repository-branch>{origin.branch}</span>
        </div>
        <div className="field">
          <label>{words.repositoryPath}</label>
          <span data-repository-path>{origin.path}</span>
        </div>
        <div className="field" data-repository-state>
          <span>
            <Sym name={origin.changedHere ? "pencil" : "checkmark"} />{" "}
            {origin.changedHere ? words.repositoryChangedHere : words.originSame}
          </span>
        </div>
        {origin.url ? (
          <div className="field">
            <a
              href={origin.url}
              target="_blank"
              rel="noopener noreferrer"
              title={repositoryPlace(origin)}
              data-repository-link
            >
              {filledIn(words.repositoryOpen ?? "", "host", host ?? "")}
            </a>
          </div>
        ) : null}
      </div>
      <div className="foot-note">{origin.changedHere ? words.originChangedNote : words.originSameNote}</div>
    </>
  );
}
