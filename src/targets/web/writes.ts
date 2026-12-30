import type { CKBatchResult, CKDatabase, CKError, CKSave, ZoneID } from "./cloud";
import { bytesOfText, CHANGE_SCHEMA_VERSION, isTextBytes, typeOfField } from "./mirror";
import type { CoreRow, CoreWrite } from "./records";

/** A row was changed on the server since it was read: its change tag no longer fits. */
export class Conflict extends Error {
  constructor() {
    super("A row changed since it was read");
  }
}

/** One write to a zone: rows to save, each with the row it was read as, and rows to delete. */
export interface Plan {
  save: { write: CoreWrite; row?: CoreRow }[];
  remove: CoreRow[];
}

/** A row that changed, or appeared, since it was read; `ATOMIC_ERROR` only says another record of the batch failed. */
const CONFLICTS = ["CONFLICT", "EXISTS"];

/** A history row as the app writes one: its own id, time and schema version beside the core's fields. */
export function stamped(history: CoreWrite, now: Date = new Date()): CoreWrite {
  return {
    ...history,
    fields: {
      id: crypto.randomUUID().toUpperCase(),
      updatedAt: now.getTime(),
      schemaVersion: CHANGE_SCHEMA_VERSION,
      ...history.fields,
    },
  };
}

/** VWS-008C CloudKit takes 1 MB a record and 2 MB a request, so bytes past these travel as files. */
export const RECORD_BYTES = 900_000;
export const BATCH_BYTES = 1_300_000;

/** The fields the schema has a `_ckAsset` twin for, holding text. */
const FILEABLE: ReadonlySet<string> = new Set(["payload", "settings", "styleJSON", "layerJSON"]);

const encoder = new TextEncoder();
const weight = (value: unknown) => (typeof value === "string" ? encoder.encode(value).length : 0);

/** What a record would hold inline: the row's own fields, under the written ones. */
function inlineBytes({ write, row }: Plan["save"][number], files: ReadonlySet<string>): number {
  const kept = Object.entries(row?.fields ?? {}).filter(([name]) => !row?.assets?.includes(name));
  const merged = { ...Object.fromEntries(kept), ...write.fields };
  return Object.entries(merged).reduce((all, [name, value]) => all + (files.has(name) ? 0 : weight(value)), 0);
}

/** VWS-008C The fields of each save that go as files, the heaviest first, until both limits hold. */
export function filedFields(saves: Plan["save"], names: string[][]): Set<string>[] {
  const files = saves.map(() => new Set<string>());
  const fileable = (at: number) =>
    names[at]!.filter((name) => FILEABLE.has(name) && !files[at]!.has(name))
      .map((name) => ({ at, name, bytes: weight(saves[at]!.write.fields[name]) }))
      .filter((each) => each.bytes > 0);
  const fileHeaviest = (among: ReturnType<typeof fileable>) => {
    const heaviest = among.sort((one, other) => other.bytes - one.bytes)[0];
    if (heaviest) files[heaviest.at]!.add(heaviest.name);
    return Boolean(heaviest);
  };
  saves.forEach((save, at) => {
    while (inlineBytes(save, files[at]!) > RECORD_BYTES && fileHeaviest(fileable(at)));
  });
  const sent = () =>
    saves.reduce(
      (all, { write }, at) =>
        all + names[at]!.reduce((sum, name) => sum + (files[at]!.has(name) ? 0 : weight(write.fields[name])), 0),
      0,
    );
  while (sent() > BATCH_BYTES && fileHeaviest(saves.flatMap((_, at) => fileable(at))));
  return files;
}

/** The value as CloudKit holds a field of this type: text in BYTES is base64, a Bool is 0 or 1. */
function valueOf(name: string, type: string, value: unknown) {
  if (type === "BYTES") return typeof value === "string" && isTextBytes(name) ? bytesOfText(value) : value;
  if (type === "REFERENCE") return { recordName: String(value), action: "DELETE_SELF" };
  return typeof value === "boolean" ? Number(value) : value;
}

/** The fields a write changes; the rest of a row is left as the server has it. */
export function changedFields(write: CoreWrite, row?: CoreRow): string[] {
  return Object.keys(write.fields).filter(
    (name) => !row || JSON.stringify(write.fields[name] ?? null) !== JSON.stringify(row.fields[name] ?? null),
  );
}

/** A write as a CloudKit record: `CD_` names, each field in its type, or as a file CloudKit JS uploads. */
export function recordOf(
  write: CoreWrite,
  row: CoreRow | undefined,
  names: string[],
  files: ReadonlySet<string> = new Set(),
): CKSave {
  const fields: CKSave["fields"] = {};
  for (const name of names) {
    const type = typeOfField(write.entity, name);
    if (!type) throw new Error(`The mirror has no field ${name} on ${write.entity}`);
    const value = write.fields[name] ?? null;
    if (files.has(name)) {
      fields[`CD_${name}`] = { value: null };
      fields[`CD_${name}_ckAsset`] = { value: new Blob([String(value)]) };
      continue;
    }
    fields[`CD_${name}`] = value === null ? { value: null } : { value: valueOf(name, type, value), type };
    if (row?.assets?.includes(name)) fields[`CD_${name}_ckAsset`] = { value: null };
  }
  if (!row) fields.CD_entityName = { value: write.entity, type: "STRING" };
  return {
    recordName: write.id,
    recordType: `CD_${write.entity}`,
    ...(row ? { recordChangeTag: row.tag } : {}),
    fields,
  };
}

const codeOf = (error: CKError) => error.ckErrorCode ?? error.serverErrorCode ?? "";

/** A batch that failed is a conflict when a record changed meanwhile, else its first real cause. */
function check(saved: CKBatchResult) {
  if (!saved.hasErrors && !saved.errors?.length) return;
  const errors = saved.errors ?? [];
  if (errors.some((each) => CONFLICTS.includes(codeOf(each)))) throw new Conflict();
  const cause = errors.find((each) => codeOf(each) !== "ATOMIC_ERROR") ?? errors[0];
  throw new Error(cause?.reason ?? (cause ? codeOf(cause) : "CloudKit refused the change"));
}

/**
 * Saves and deletes the plan in one atomic batch to one zone, with the tags the rows were read at, which the server
 * checks for deletes as for updates; the new tags by record name.
 */
export async function write(db: CKDatabase, zone: ZoneID, plan: Plan): Promise<Map<string, string>> {
  const tags = new Map<string, string>();
  const batch = db.newRecordsBatch({ zoneID: zone, atomic: true });
  let operations = 0;
  const changed = plan.save
    .map((save) => ({ save, names: changedFields(save.write, save.row) }))
    .filter(({ save, names }) => names.length > 0 || !save.row);
  const files = filedFields(
    changed.map((each) => each.save),
    changed.map((each) => each.names),
  );
  for (const [at, { save, names }] of changed.entries()) {
    const { write: each, row } = save;
    const record = recordOf(each, row, names, files[at]);
    if (row) batch.update(record);
    else batch.create(record);
    operations += 1;
  }
  for (const row of plan.remove) {
    batch.delete({ recordName: row.id, recordChangeTag: row.tag });
    operations += 1;
  }
  if (operations === 0) return tags;
  let saved: CKBatchResult;
  try {
    saved = await batch.commit();
  } catch (error) {
    // A request refused as a whole is a CKError that is thrown.
    if (CONFLICTS.includes(codeOf(error as CKError))) throw new Conflict();
    throw error;
  }
  check(saved);
  for (const each of saved.records ?? [])
    if (each.recordName && each.recordChangeTag) tags.set(each.recordName, each.recordChangeTag);
  return tags;
}
