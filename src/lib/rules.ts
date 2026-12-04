import type { RuleOp, ShowRule, ShowWhen } from "./types";

/** 260 The operators in the order the picker lists them. */
export const RULE_OPS: RuleOp[] = [
  "is",
  "isNot",
  "contains",
  "startsWith",
  "greaterThan",
  "lessThan",
  "hasValue",
  "isEmpty",
];

/** Operators that need no value to compare with. */
export const VALUELESS_OPS: ReadonlySet<string> = new Set(["hasValue", "isEmpty"]);

const YES_NO: Record<string, boolean> = { yes: true, no: false, true: true, false: false };

const asNumber = (text: string): number | null => {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : null;
};

const asBoolean = (text: string): boolean | null => YES_NO[text.trim().toLowerCase()] ?? null;

const same = (left: string, right: string): boolean => {
  const [a, b] = [asNumber(left), asNumber(right)];
  if (a !== null && b !== null) return a === b;
  const [p, q] = [asBoolean(left), asBoolean(right)];
  if (p !== null && q !== null) return p === q;
  return left.trim().toLowerCase() === right.trim().toLowerCase();
};

// Booleans have no order, so an ordering of two yes/no values is false.
const order = (left: string, right: string): number | null => {
  const [a, b] = [asNumber(left), asNumber(right)];
  if (a !== null && b !== null) return a - b;
  if (asBoolean(left) !== null && asBoolean(right) !== null) return null;
  const [x, y] = [left.trim().toLowerCase(), right.trim().toLowerCase()];
  return x < y ? -1 : x > y ? 1 : 0;
};

/** 260 One rule against a point's keys; a missing key is empty and an unknown operator is false. */
export function ruleHolds(rule: ShowRule, values: Record<string, string>): boolean {
  const held = values[rule.key] ?? "";
  const wanted = rule.value ?? "";
  switch (rule.op) {
    case "is":
      return same(held, wanted);
    case "isNot":
      return !same(held, wanted);
    case "contains":
      return held.toLowerCase().includes(wanted.trim().toLowerCase());
    case "startsWith":
      return held.trim().toLowerCase().startsWith(wanted.trim().toLowerCase());
    case "greaterThan":
      return (order(held, wanted) ?? 0) > 0;
    case "lessThan":
      return (order(held, wanted) ?? 0) < 0;
    case "hasValue":
      return held.trim() !== "";
    case "isEmpty":
      return held.trim() === "";
    default:
      return false;
  }
}

/** What a check on one point says: each rule, whether its rules together hold, and whether the block shows. */
export interface ShowCheck {
  rules: boolean[];
  holds: boolean;
  shows: boolean;
}

/** 260 Whether a block shows for a point; no rules, or no `showWhen`, is always, whatever the mode. */
export function checkShowWhen(showWhen: ShowWhen | null | undefined, values: Record<string, string>): ShowCheck {
  const rules = (showWhen?.rules ?? []).map((rule) => ruleHolds(rule, values));
  if (!showWhen || rules.length === 0) return { rules, holds: true, shows: true };
  // A mode or match this editor does not know hides, as a newer layout would on an older app.
  const match = showWhen.match ?? "all";
  if ((showWhen.mode !== "show" && showWhen.mode !== "hide") || (match !== "all" && match !== "any")) {
    return { rules, holds: false, shows: false };
  }
  const holds = match === "any" ? rules.some(Boolean) : rules.every(Boolean);
  return { rules, holds, shows: showWhen.mode === "hide" ? !holds : holds };
}

/** The `{key}` names a rule may pick: the layer's keys, then any key a rule already names. */
export function ruleKeys(layerKeys: string[], showWhen: ShowWhen | null | undefined): string[] {
  return [...new Set([...layerKeys, ...(showWhen?.rules ?? []).map((rule) => rule.key).filter(Boolean)])];
}

/** A rule's word for a screen reader and a summary: `key operator value`, the operator as worded. */
export function ruleLine(rule: ShowRule, opTitle: string): string {
  return [rule.key, opTitle, VALUELESS_OPS.has(rule.op) ? "" : (rule.value ?? "")].filter(Boolean).join(" · ");
}
