import type { Device, Portable, RepositoryOrigin } from "./types";

const segments = (text: string) =>
  text
    .split("/")
    .filter(Boolean)
    .map((part) => encodeURIComponent(part));

function hostBase(origin: RepositoryOrigin): string {
  if (origin.host === "github") return "https://github.com";
  const address = origin.address?.trim();
  if (!address) return "https://gitlab.com";
  const withScheme = /^https?:\/\//i.test(address) ? address : `https://${address}`;
  return withScheme.replace(/\/+$/, "");
}

/** 332 The https address of the map's file on its host; the branch's tree when the path is empty. */
export function repositoryLink(origin: RepositoryOrigin): string {
  const dash = origin.host === "github" ? [] : ["-"];
  const kind = segments(origin.path).length > 0 ? "blob" : "tree";
  const parts = [...segments(origin.name), ...dash, kind, ...segments(origin.branch), ...segments(origin.path)];
  return `${hostBase(origin)}/${parts.join("/")}`;
}

/** 332 `owner/name · branch · path` as data; an empty path is left out. */
export function repositoryPlace(origin: RepositoryOrigin): string {
  return [origin.name, origin.branch, origin.path].filter((part) => part !== "").join(" · ");
}

const text = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

/** 333 The `origin` a phone sent beside a map, or null for none or one with a part missing or of the wrong kind. */
export function readOrigin(raw: unknown): RepositoryOrigin | null {
  if (!raw || typeof raw !== "object") return null;
  const one = raw as Record<string, unknown>;
  if (one.host !== "github" && one.host !== "gitlab") return null;
  if (!text(one.repository) || !text(one.branch) || !text(one.path)) return null;
  if (one.changedHere !== undefined && typeof one.changedHere !== "boolean") return null;
  const url = typeof one.url === "string" && /^https?:\/\//i.test(one.url) ? one.url : undefined;
  return {
    host: one.host,
    name: one.repository,
    branch: one.branch,
    path: one.path,
    changedHere: one.changedHere === true,
    url,
  };
}

/** 371 Where a map came from: its own `origin`, which each edit's answer renews, else the device listing's. */
export function originOf(portable: Portable, device: Device | null): RepositoryOrigin | null {
  const listed = device?.maps.find((each) => each.id === portable.id)?.repository;
  const own = readOrigin(portable.origin);
  if (!own && !listed) return null;
  return { ...(own ?? listed!), url: own?.url ?? (listed && repositoryLink(listed)) };
}

/** 332 The device with the map marked as edited here, if it comes from a repository. */
export function markChangedHere(device: Device, mapID: string): Device {
  const hit = device.maps.find((each) => each.id === mapID);
  if (!hit?.repository || hit.repository.changedHere) return device;
  const maps = device.maps.map((each) =>
    each === hit ? { ...each, repository: { ...hit.repository!, changedHere: true } } : each,
  );
  return { ...device, maps };
}
