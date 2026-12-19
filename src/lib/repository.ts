import type { Device, RepositoryOrigin } from "./types";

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

/** 332 The device with the map marked as edited here, if it comes from a repository. */
export function markChangedHere(device: Device, mapID: string): Device {
  const hit = device.maps.find((each) => each.id === mapID);
  if (!hit?.repository || hit.repository.changedHere) return device;
  const maps = device.maps.map((each) =>
    each === hit ? { ...each, repository: { ...hit.repository!, changedHere: true } } : each,
  );
  return { ...device, maps };
}
