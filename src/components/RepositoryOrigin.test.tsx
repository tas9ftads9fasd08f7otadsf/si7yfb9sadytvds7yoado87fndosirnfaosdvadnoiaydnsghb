import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Device, Portable, RepositoryOrigin, SharedMap } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { RepositoryCard, RepositoryPill } from "./RepositoryOrigin";

const github: RepositoryOrigin = {
  host: "github",
  name: "hikers/tatras",
  branch: "main",
  path: "maps/tatras.mapson",
  changedHere: false,
};
const gitlab: RepositoryOrigin = {
  host: "gitlab",
  address: "https://git.example.org",
  name: "transit/rail",
  branch: "release 2",
  path: "maps/rail.mapson",
  changedHere: true,
};
const map = (repository?: RepositoryOrigin): SharedMap => ({ id: "a", name: "Tatras", layers: [], repository });

const shown = (shared: SharedMap) => {
  const device: Device = { name: "iPad", maps: [shared] };
  useViewer.setState({ mapID: "a", device });
};

describe("a repository map's origin", () => {
  beforeEach(resetViewer);
  afterEach(cleanup);

  // 332 the card says the host and the repository
  it("names the host and repository on the card, with no mark while unchanged", () => {
    const { container } = render(<RepositoryPill shared={map(github)} />);
    expect(container.querySelector("[data-repository=github]")?.textContent).toBe("From GitHub · hikers/tatras");
    expect(container.querySelector("[data-changed-here]")).toBeNull();
  });

  // 332 the mark shows once the map was edited here
  it("marks a map changed here", () => {
    const { container } = render(<RepositoryPill shared={map(gitlab)} />);
    expect(container.querySelector("[data-repository=gitlab]")?.textContent).toBe("From GitLab · transit/rail");
    expect(container.querySelector("[data-changed-here]")?.textContent).toBe("Changed here");
  });

  // 332 a map from no repository shows nothing new
  it("shows no line for a map without a repository", () => {
    const { container } = render(<RepositoryPill shared={map()} />);
    expect(container.textContent).toBe("");
  });
});

const origin = {
  host: "github",
  repository: "hikers/tatras",
  branch: "dev",
  path: "maps/own.mapson",
  blobSHA: "1",
  changedHere: false,
  url: "https://github.com/hikers/tatras/blob/dev/maps/own.mapson",
};
const plain: Portable = { id: "a", name: "Tatras" };
const said = (part: string) => document.querySelector(`[data-repository-${part}]`)?.textContent?.trim();
const link = () => document.querySelector("[data-repository-link]");

describe("Edit map's repository card", () => {
  beforeEach(resetViewer);
  afterEach(cleanup);

  // 371 a phone sending the listing's `repository` alone: every part, the state and a link in a new tab
  it("reads the device listing where the map carries no origin", () => {
    shown(map(gitlab));
    render(<RepositoryCard portable={plain} />);
    expect(screen.getByRole("heading", { name: "From a repository" })).toBeTruthy();
    expect(["host", "name", "branch", "path", "state"].map(said)).toEqual([
      "GitLab",
      "transit/rail",
      "release 2",
      "maps/rail.mapson",
      "Changed here",
    ]);
    expect(screen.getByText(/Send them back to the repository from the app/)).toBeTruthy();
    const opened = screen.getByRole("link", { name: "Open on GitLab" });
    expect(opened.getAttribute("href")).toBe(
      "https://git.example.org/transit/rail/-/blob/release%202/maps/rail.mapson",
    );
    expect(opened.getAttribute("target")).toBe("_blank");
    expect(opened.getAttribute("rel")).toBe("noopener noreferrer");
  });

  // 371 a phone sending the map's `origin` alone
  it("reads the map's origin where the listing says nothing", () => {
    shown(map());
    render(<RepositoryCard portable={{ ...plain, origin }} />);
    expect(["host", "name", "branch", "path", "state"].map(said)).toEqual([
      "GitHub",
      "hikers/tatras",
      "dev",
      "maps/own.mapson",
      "Same as in the repository",
    ]);
    expect(screen.getByText("Nothing here differs from the repository's file.")).toBeTruthy();
    expect(link()?.getAttribute("href")).toBe(origin.url);
  });

  // 371 of both, the map's own origin wins: each edit's answer renews it before the listing is read again
  it("prefers the map's origin to a listing behind it", () => {
    shown(map(github));
    render(<RepositoryCard portable={{ ...plain, origin: { ...origin, changedHere: true } }} />);
    expect(said("branch")).toBe("dev");
    expect(said("state")).toBe("Changed here");
    expect(document.querySelector("#repositoryOrigin")?.getAttribute("data-changed")).toBe("true");
  });

  // 371 a malformed origin is none, and one without an address links nowhere unless the listing can say
  it("falls back from a malformed origin, and links only to an address it knows", () => {
    shown(map(github));
    const { rerender } = render(<RepositoryCard portable={{ ...plain, origin: { host: "github" } }} />);
    expect(said("path")).toBe("maps/tatras.mapson");
    act(() => shown(map()));
    rerender(<RepositoryCard portable={{ ...plain, origin: { ...origin, url: "javascript:alert(1)" } }} />);
    expect(said("path")).toBe("maps/own.mapson");
    expect(link()).toBeNull();
  });

  // 371 neither field, or another map's
  it("shows nothing for a map from no repository", () => {
    shown(map());
    const { container, rerender } = render(<RepositoryCard portable={plain} />);
    expect(container.innerHTML).toBe("");
    act(() => shown(map(github)));
    rerender(<RepositoryCard portable={{ id: "b", name: "Fatra" }} />);
    expect(container.innerHTML).toBe("");
  });

  // 371 the page flagged any re-read map that differed; the phone's word stands when it took the repository's
  it("believes the phone when a map that differs says it is the repository's", () => {
    const Shown = () => <RepositoryCard portable={useViewer((state) => state.portable)!} />;
    useViewer.setState({ mapID: "a", portable: { ...plain, origin } });
    render(<Shown />);
    act(() => useViewer.setState({ portable: { ...plain, name: "High Tatras", origin: { ...origin, blobSHA: "2" } } }));
    expect(said("state")).toBe("Same as in the repository");
    act(() => useViewer.setState({ portable: { ...plain, name: "Low", origin: { ...origin, changedHere: true } } }));
    expect(said("state")).toBe("Changed here");
  });
});
