import { describe, expect, it } from "vitest";
import { readOrigin, repositoryLink, repositoryPlace } from "./repository";
import type { RepositoryOrigin } from "./types";

const origin = (over: Partial<RepositoryOrigin>): RepositoryOrigin => ({
  host: "github",
  name: "acme/maps",
  branch: "main",
  path: "trip.json",
  changedHere: false,
  ...over,
});

describe("332 repository links", () => {
  it("332 links a GitHub file", () => {
    expect(repositoryLink(origin({}))).toBe("https://github.com/acme/maps/blob/main/trip.json");
  });

  it("332 links a gitlab.com file with the dash", () => {
    expect(repositoryLink(origin({ host: "gitlab" }))).toBe("https://gitlab.com/acme/maps/-/blob/main/trip.json");
  });

  it("332 takes a self-hosted address with or without slash and scheme", () => {
    const want = "https://git.example.org/acme/maps/-/blob/main/trip.json";
    for (const address of [
      "git.example.org",
      "git.example.org/",
      "https://git.example.org/",
      "https://git.example.org",
    ]) {
      expect(repositoryLink(origin({ host: "gitlab", address }))).toBe(want);
    }
  });

  it("332 keeps an http scheme and a sub-path address", () => {
    expect(repositoryLink(origin({ host: "gitlab", address: "http://10.0.0.2/git/" }))).toBe(
      "http://10.0.0.2/git/acme/maps/-/blob/main/trip.json",
    );
  });

  it("332 keeps nested group names", () => {
    expect(repositoryLink(origin({ host: "gitlab", name: "group/sub/deep/maps" }))).toBe(
      "https://gitlab.com/group/sub/deep/maps/-/blob/main/trip.json",
    );
  });

  it("332 encodes spaces, unicode and reserved characters per segment", () => {
    expect(repositoryLink(origin({ path: "Alps 2026/Zürich #1?.json", branch: "feature/ü x" }))).toBe(
      "https://github.com/acme/maps/blob/feature/%C3%BC%20x/Alps%202026/Z%C3%BCrich%20%231%3F.json",
    );
  });

  it("332 links the branch's tree for an empty path", () => {
    expect(repositoryLink(origin({ path: "" }))).toBe("https://github.com/acme/maps/tree/main");
    expect(repositoryLink(origin({ host: "gitlab", path: "/" }))).toBe("https://gitlab.com/acme/maps/-/tree/main");
  });
});

describe("332 repository place", () => {
  it("332 joins name, branch and path", () => {
    expect(repositoryPlace(origin({}))).toBe("acme/maps · main · trip.json");
  });

  it("332 leaves out an empty path", () => {
    expect(repositoryPlace(origin({ path: "" }))).toBe("acme/maps · main");
  });

  it("332 keeps unicode and nested names as they are", () => {
    expect(repositoryPlace(origin({ name: "g/s/maps", path: "Zürich 1.json" }))).toBe(
      "g/s/maps · main · Zürich 1.json",
    );
  });
});

describe("readOrigin", () => {
  const sent = { host: "github", repository: "me/maps", branch: "main", path: "a/tatras.mapson", blobSHA: "abc" };
  const read = { host: "github", name: "me/maps", branch: "main", path: "a/tatras.mapson", changedHere: false };

  // 333 a flag left out means not changed
  it("reads a well-formed origin", () => {
    const url = "https://github.com/me/maps/blob/main/a/tatras.mapson";
    expect(readOrigin({ ...sent, url })).toEqual({ ...read, url });
    expect(readOrigin({ ...sent, changedHere: true })?.changedHere).toBe(true);
  });

  // 333 only an http(s) page is linked
  it.each(["javascript:alert(1)", "", 4, undefined])("drops the link %j", (url) => {
    expect(readOrigin({ ...sent, url })).toEqual({ ...read, url: undefined });
  });

  // 333 a map from no repository, an older phone and a malformed origin have none
  it.each([
    undefined,
    null,
    "x",
    3,
    [],
    { ...sent, host: "bitbucket" },
    { ...sent, repository: "" },
    { ...sent, branch: 4 },
    { ...sent, path: " " },
    { ...sent, changedHere: "yes" },
  ])("reads %j as no origin", (raw) => {
    expect(readOrigin(raw)).toBeNull();
  });
});
