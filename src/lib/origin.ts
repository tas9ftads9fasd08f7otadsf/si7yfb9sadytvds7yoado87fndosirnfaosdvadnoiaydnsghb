/** 333 Where a map came from: the one repository file the app took it from (maps-core's `RepositoryMapOrigin`). */
export interface RepositoryOrigin {
  host: "github" | "gitlab";
  /** "owner/name" on GitHub, "group/sub/name" on GitLab. */
  repository: string;
  branch: string;
  /** The map's file or `.mapspack` folder in the repository. */
  path: string;
  /** The blob (or folder tree) sha the app took; the editor only shows it, the app compares it. */
  blobSHA: string;
  /** Set by an edit, cleared by taking or sending; the phone keeps it. */
  changedHere: boolean;
  /** The file's page on the host; only an http(s) one is linked. */
  url?: string;
}

const text = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

/** 333 The origin a phone sent, or null for none or one with a part missing or of the wrong kind. */
export function readOrigin(raw: unknown): RepositoryOrigin | null {
  if (!raw || typeof raw !== "object") return null;
  const one = raw as Record<string, unknown>;
  if (one.host !== "github" && one.host !== "gitlab") return null;
  if (!text(one.repository) || !text(one.branch) || !text(one.path)) return null;
  if (one.changedHere !== undefined && typeof one.changedHere !== "boolean") return null;
  const url = typeof one.url === "string" && /^https?:\/\//i.test(one.url) ? one.url : undefined;
  return {
    host: one.host,
    repository: one.repository,
    branch: one.branch,
    path: one.path,
    blobSHA: typeof one.blobSHA === "string" ? one.blobSHA : "",
    changedHere: one.changedHere === true,
    url,
  };
}

/** 333 The map as an edit left it: a repository map whose content moved from `before` is changed here. */
export function markedChanged<T extends { id: string; origin?: unknown }>(before: T | null, after: T | null): T | null {
  if (!before || !after || before === after || before.id !== after.id) return after;
  const origin = readOrigin(after.origin);
  if (!origin || origin.changedHere) return after;
  const content = (map: T) => JSON.stringify({ ...map, origin: undefined });
  if (content(before) === content(after)) return after;
  return { ...after, origin: { ...origin, changedHere: true } };
}
