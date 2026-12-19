import { describe, expect, it } from "vitest";
import { markedChanged, readOrigin } from "./origin";

const origin = {
  host: "github",
  repository: "me/maps",
  branch: "main",
  path: "a/tatras.mapson",
  blobSHA: "abc",
  changedHere: false,
};

describe("readOrigin", () => {
  // 333 a repository map's origin is read whole, with the flag and an http(s) link only
  it("reads a well-formed origin", () => {
    expect(readOrigin({ ...origin, url: "https://github.com/me/maps/blob/main/a/tatras.mapson" })).toEqual({
      ...origin,
      url: "https://github.com/me/maps/blob/main/a/tatras.mapson",
    });
  });

  // 333 a map from no repository, and older phones, send none
  it.each([undefined, null, "x", 3, []])("reads %j as no origin", (raw) => {
    expect(readOrigin(raw)).toBeNull();
  });

  // 333 a malformed origin is no origin, never a half-shown one
  it.each([
    { ...origin, host: "bitbucket" },
    { ...origin, repository: "" },
    { ...origin, branch: 4 },
    { ...origin, path: " " },
    { ...origin, changedHere: "yes" },
  ])("refuses %j", (raw) => {
    expect(readOrigin(raw)).toBeNull();
  });

  // 333 a flag the phone left out means not changed; a link that is not http(s) is dropped; a missing sha is blank
  it("defaults the flag, drops a script link and a missing sha", () => {
    const bare = { host: origin.host, repository: origin.repository, branch: origin.branch, path: origin.path };
    expect(readOrigin({ ...bare, url: "javascript:alert(1)" })).toEqual({
      ...bare,
      blobSHA: "",
      changedHere: false,
      url: undefined,
    });
  });

  // 333 a flag that is already set stays set
  it("keeps changedHere", () => {
    expect(readOrigin({ ...origin, changedHere: true })?.changedHere).toBe(true);
  });
});

describe("markedChanged", () => {
  const before = { id: "a", name: "Tatras", origin };

  // 333 an edit sets the flag
  it("sets changedHere when the content changed", () => {
    const after = markedChanged(before, { id: "a", name: "High Tatras", origin });
    expect(readOrigin(after?.origin)?.changedHere).toBe(true);
    expect(after?.name).toBe("High Tatras");
  });

  // 333 a read that changed nothing is no edit
  it("leaves an unchanged map unflagged", () => {
    const same = { ...before, origin: { ...origin } };
    expect(markedChanged(before, same)).toBe(same);
    expect(readOrigin(same.origin)?.changedHere).toBe(false);
  });

  // 333 already flagged: the phone's own answer stands
  it("keeps an answer that already says changed here", () => {
    const after = { id: "a", name: "New", origin: { ...origin, changedHere: true } };
    expect(markedChanged(before, after)).toBe(after);
  });

  // 333 a map from no repository, a malformed origin, another map or a first load are untouched
  it("does not touch maps without an origin, another map, or a first load", () => {
    const plain = { id: "a", name: "Tatras" };
    const edited = { id: "a", name: "Other" };
    expect(markedChanged(plain, edited)).toBe(edited);
    const bad = { id: "a", name: "X", origin: { host: "github" } };
    expect(markedChanged(before, bad)).toBe(bad);
    const other = { id: "b", name: "Fatra", origin };
    expect(markedChanged(before, other)).toBe(other);
    expect(markedChanged(null, before)).toBe(before);
    expect(markedChanged(before, null)).toBeNull();
  });
});
