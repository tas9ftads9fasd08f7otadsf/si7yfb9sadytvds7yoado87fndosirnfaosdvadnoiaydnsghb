import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Device, RepositoryOrigin, SharedMap } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { RepositoryDetails, RepositoryPill } from "./RepositoryOrigin";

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

  // 332 the details row lists host, repository, branch and file, and links to the file in a new tab
  it("lists the origin in the details and links to the file on its host", () => {
    shown(map(gitlab));
    const { container } = render(<RepositoryDetails />);
    expect(container.querySelector("[data-repository-host]")?.textContent).toBe("GitLab");
    expect(container.querySelector("[data-repository-name]")?.textContent).toBe("transit/rail");
    expect(container.querySelector("[data-repository-branch]")?.textContent).toBe("release 2");
    expect(container.querySelector("[data-repository-path]")?.textContent).toBe("maps/rail.mapson");
    expect(container.querySelector("[data-changed-here]")?.textContent).toBe("Changed here");
    const link = screen.getByRole("link", { name: "Open on GitLab" });
    expect(link.getAttribute("href")).toBe("https://git.example.org/transit/rail/-/blob/release%202/maps/rail.mapson");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getByText("Sending changes back to the repository is done in the app on the phone.")).toBeTruthy();
  });

  it("links a github.com map to its blob page", () => {
    shown(map(github));
    render(<RepositoryDetails />);
    expect(screen.getByRole("link", { name: "Open on GitHub" }).getAttribute("href")).toBe(
      "https://github.com/hikers/tatras/blob/main/maps/tatras.mapson",
    );
    expect(document.querySelector("[data-changed-here]")).toBeNull();
  });

  // 332 a map from no repository shows nothing new
  it("shows nothing for a map without a repository", () => {
    shown(map());
    const { container } = render(
      <>
        <RepositoryPill shared={map()} />
        <RepositoryDetails />
      </>,
    );
    expect(container.textContent).toBe("");
  });
});
