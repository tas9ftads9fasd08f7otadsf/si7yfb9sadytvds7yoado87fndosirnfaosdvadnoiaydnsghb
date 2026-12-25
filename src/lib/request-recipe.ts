/** 342 A request button's recipe as the core's `DetailRequest` is written; what a newer app adds is kept. */
export interface RequestRecipe {
  steps: object[];
  lookups?: object[] | null;
  asPDF?: boolean | null;
  [newer: string]: unknown;
}

type Held = Record<string, unknown>;

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"];
const STEP_LIMIT = 20;
const LOOKUP_LIMIT = 6;

const isObject = (value: unknown): value is Held =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown) => typeof value === "string";
const maybe = (value: unknown, holds: (value: unknown) => boolean) => value == null || holds(value);
const isListOf = (holds: (value: unknown) => boolean) => (value: unknown) => Array.isArray(value) && value.every(holds);
const hasTexts =
  (...keys: string[]) =>
  (value: unknown) =>
    isObject(value) && keys.every((key) => isText(value[key]));
const isTexts = (value: unknown) => isObject(value) && Object.values(value).every(isText);

const isStep = (step: unknown) =>
  isObject(step) &&
  isText(step.url) &&
  step.url !== "" &&
  maybe(step.method, (method) => isText(method) && METHODS.includes(String(method).toUpperCase())) &&
  maybe(step.headers, isTexts) &&
  maybe(step.form, isTexts) &&
  maybe(step.body, isText) &&
  maybe(step.carry, isListOf(isText)) &&
  maybe(step.take, isListOf(hasTexts("key", "from", "path")));

/** The recipe of a text the phone would take, by `DetailRequest.read`'s rules; else null. */
export function readRecipe(text: string): RequestRecipe | null {
  let read: unknown;
  try {
    read = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(read) || !Array.isArray(read.steps) || !read.steps.every(isStep)) return null;
  if (read.steps.length === 0 || read.steps.length > STEP_LIMIT) return null;
  if (!maybe(read.lookups, isListOf(hasTexts("url", "key", "path")))) return null;
  if (((read.lookups as unknown[] | null | undefined)?.length ?? 0) > LOOKUP_LIMIT) return null;
  if (!maybe(read.asPDF, (wanted) => typeof wanted === "boolean")) return null;
  return read as RequestRecipe;
}

/** The recipe ending in a PDF or not; the wish is written only where it is set. */
export function withPDF(recipe: RequestRecipe, wanted: boolean): RequestRecipe {
  const { asPDF, ...rest } = recipe;
  void asPDF;
  return wanted ? { ...rest, steps: rest.steps, asPDF: true } : { ...rest, steps: rest.steps };
}
