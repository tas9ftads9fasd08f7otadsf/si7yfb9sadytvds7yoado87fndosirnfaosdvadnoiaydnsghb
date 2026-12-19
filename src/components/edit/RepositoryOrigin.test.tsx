import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { Portable } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { RepositoryOrigin } from "./RepositoryOrigin";

const origin = {
  host: "gitlab",
  repository: "g/s/maps",
  branch: "dev",
  path: "m/a.mapson",
  blobSHA: "1",
  changedHere: false,
  url: "https://gitlab.com/g/s/maps/-/blob/dev/m/a.mapson",
};
const repoMap: Portable = { id: "a", name: "Tatras", origin };

describe("Edit map's From a repository", () => {
  beforeEach(() => {
    resetViewer();
    useViewer.setState({ mapID: "a", portable: repoMap });
  });

  // 333 a repository map shows where it came from, and that it matches the repository
  it("names the repository, branch and path of an unchanged map", () => {
    render(<RepositoryOrigin portable={repoMap} />);
    expect(screen.getByRole("heading", { name: "From a repository" })).toBeTruthy();
    expect(screen.getByText("g/s/maps")).toBeTruthy();
    expect(document.querySelector("[data-origin-branch]")?.textContent).toBe("Branch: dev");
    expect(document.querySelector("[data-origin-path]")?.textContent).toBe("File: m/a.mapson");
    expect(screen.getByText("Same as in the repository")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open in the repository" }).getAttribute("href")).toBe(origin.url);
  });

  // 333 the flag already set shows changed here, and that sending is the app's
  it("says changed here when the flag is set", () => {
    render(<RepositoryOrigin portable={{ ...repoMap, origin: { ...origin, changedHere: true } }} />);
    expect(screen.getByText("Changed here")).toBeTruthy();
    expect(screen.getByText(/Send them back to the repository from the app/)).toBeTruthy();
    expect(document.querySelector("#repositoryOrigin")?.getAttribute("data-changed")).toBe("true");
  });

  // 333 a map from no repository, and a malformed origin, show nothing
  it("renders nothing for a plain map or a malformed origin", () => {
    const { container, rerender } = render(<RepositoryOrigin portable={{ id: "a", name: "Tatras" }} />);
    expect(container.innerHTML).toBe("");
    rerender(<RepositoryOrigin portable={{ id: "a", name: "T", origin: { host: "github" } }} />);
    expect(container.innerHTML).toBe("");
  });

  // 333 an edit that replaces the shown map sets the flag in the store, and the card follows
  it("follows an edit: the store flags the changed map and the card says so", () => {
    const Shown = () => <RepositoryOrigin portable={useViewer((state) => state.portable)!} />;
    render(<Shown />);
    expect(screen.getByText("Same as in the repository")).toBeTruthy();
    act(() => useViewer.setState({ portable: { ...repoMap, name: "High Tatras" } }));
    expect(screen.getByText("Changed here")).toBeTruthy();
  });

  // 333 a non-repository map is not given an origin by an edit
  it("does not invent an origin on an edit of a plain map", () => {
    useViewer.setState({ portable: { id: "a", name: "Tatras" } });
    act(() => useViewer.setState({ portable: { id: "a", name: "Other" } }));
    expect(useViewer.getState().portable?.origin).toBeUndefined();
  });
});
