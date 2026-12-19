"use client";

import type { RepositoryOrigin, SharedMap } from "@/lib/types";
import { filledIn } from "@/lib/words";
import { shownMapOf, useViewer } from "@/store/viewer";

// Stand-ins for src/lib/repository.ts, swapped at merge.
const encoded = (path: string) => path.split("/").map(encodeURIComponent).join("/");

function repositoryLink(origin: RepositoryOrigin): string {
  const file = `${origin.name}/${origin.host === "github" ? "blob" : "-/blob"}/${encodeURIComponent(origin.branch)}`;
  const base = origin.host === "github" ? "https://github.com" : (origin.address ?? "https://gitlab.com").replace(/\/+$/, "");
  return `${/^https?:\/\//.test(base) ? base : `https://${base}`}/${file}/${encoded(origin.path)}`;
}

const repositoryPlace = (origin: RepositoryOrigin) => `${origin.name} · ${origin.branch} · ${origin.path}`;

const hostWord = (words: Record<string, string | undefined>, origin: RepositoryOrigin) =>
  (origin.host === "github" ? words.repositoryGitHub : words.repositoryGitLab);

/** 332 A map card's line saying which repository the map came from, and a mark once edited here. */
export function RepositoryPill({ shared }: { shared: SharedMap }) {
  const words = useViewer((state) => state.words);
  const origin = shared.repository;
  if (!origin) return null;
  const host = hostWord(words, origin);
  return (
    <>
      <span className="pill-tag plain" data-repository={origin.host}>
        {filledIn(filledIn(words.repositoryFrom ?? "", "host", host ?? ""), "name", origin.name)}</span>
      {origin.changedHere ? <span className="pill-tag busy" data-changed-here>{words.repositoryChangedHere}</span> : null}
    </>
  );
}

/** 332 Edit map's row of host, repository, branch and file, linked to the file on its host. */
export function RepositoryDetails() {
  const words = useViewer((state) => state.words);
  const origin = useViewer((state) => shownMapOf(state)?.repository);
  if (!origin) return null;
  const host = hostWord(words, origin);
  return (
    <>
      <h2 className="title">{words.repository}</h2>
      <div className="card" id="repositoryOrigin">
        <div className="field"><label>{words.repositoryHost}</label><span data-repository-host>{host}</span></div>
        <div className="field"><label>{words.repository}</label>
          <span data-repository-name>{origin.name}</span></div>
        <div className="field"><label>{words.repositoryBranch}</label>
          <span data-repository-branch>{origin.branch}</span></div>
        <div className="field"><label>{words.repositoryPath}</label>
          <span data-repository-path>{origin.path}</span></div>
        <div className="field">
          <a href={repositoryLink(origin)} target="_blank" rel="noopener noreferrer" title={repositoryPlace(origin)}
            data-repository-link>{filledIn(words.repositoryOpen ?? "", "host", host ?? "")}</a></div>
        {origin.changedHere ? <div className="field"><span data-changed-here>{words.repositoryChangedHere}</span></div> : null}
      </div>
      <div className="foot-note">{words.repositoryNote}</div>
    </>
  );
}
