"use client";

import { useState } from "react";
import { checkShowWhen, ruleKeys, ruleLine, RULE_OPS, VALUELESS_OPS } from "@/lib/rules";
import type { DetailsLayout, ShowRule, ShowWhen } from "@/lib/types";
import { useViewer } from "@/store/viewer";
import { CommitField } from "../ui/CommitField";
import { Sym } from "../ui/Sym";
import { useSentCard } from "./useSentCard";

type Send = (query: Record<string, string>) => void;

type Mode = "always" | "show" | "hide";

const modeOf = (showWhen?: ShowWhen | null): Mode =>
  showWhen?.mode === "show" || showWhen?.mode === "hide" ? showWhen.mode : "always";

/** 260 The title the phone gave an operator, else its id. */
const opTitle = (layout: DetailsLayout, op: string) =>
  layout.choices?.ruleOps?.find((choice) => choice.id === op)?.title ?? op;

/** 260 A key's first sample value among the layer's points, to say what it looks like. */
const sampleOf = (layout: DetailsLayout, key: string) =>
  layout.samples?.map((point) => point.properties[key]).find((value) => value) ?? "";

/** 260 The Rules row of a block or button: its summary opens D4's Show when panel in the pane. */
export function RulesRow({
  showWhen,
  layout,
  place,
  send,
}: {
  showWhen?: ShowWhen | null;
  layout: DetailsLayout;
  place: Record<string, string>;
  send: Send;
}) {
  const { words } = layout;
  const [open, setOpen] = useState(false);
  const mode = modeOf(showWhen);
  const count = showWhen?.rules.length ?? 0;
  const modeTitle: Record<Mode, string> = {
    always: words.showAlways ?? "",
    show: words.showOnlyWhen ?? "",
    hide: words.showHideWhen ?? "",
  };
  const summary =
    mode === "always"
      ? modeTitle.always
      : `${modeTitle[mode]} · ${(words.rulesCount ?? "").replace("{count}", String(count))}`;
  return (
    <div className="rules" data-part="rules">
      <button
        type="button"
        className="rules-row part-card small"
        aria-expanded={open}
        aria-label={`${words.rules}: ${summary}`}
        onClick={() => setOpen(!open)}
      >
        <span className="tile">
          <Sym name="eye" />
        </span>
        <span className="words">
          <b>{words.rules}</b>
          <small>{summary}</small>
        </span>
        <Sym name={open ? "chevron.down" : "chevron.forward"} />
      </button>
      {open ? <ShowWhenPanel showWhen={showWhen} layout={layout} place={place} send={send} /> : null}
    </div>
  );
}

/** 260 Always, Only when or Hide when, All rules or Any rule, the rules, and a check with a point. */
export function ShowWhenPanel({
  showWhen: listed,
  layout,
  place,
  send,
}: {
  showWhen?: ShowWhen | null;
  layout: DetailsLayout;
  place: Record<string, string>;
  send: Send;
}) {
  const { words } = layout;
  const [showWhen, remember] = useSentCard(listed ?? null, place);
  const mode = modeOf(showWhen);
  const rules = showWhen?.rules ?? [];
  const keys = ruleKeys(layout.keys, showWhen);
  // The phone keeps what it is sent whole, so every change carries the rest.
  const set = (changed: { mode?: Mode; match?: "all" | "any"; rules?: ShowRule[] }) => {
    const next = changed.mode ?? mode;
    const match = changed.match ?? showWhen?.match ?? "all";
    const sentRules = changed.rules ?? rules;
    remember(next === "always" ? null : { mode: next, match, rules: sentRules });
    send({
      details: "showWhen",
      ...place,
      mode: next === "always" ? "" : next,
      match,
      rules: JSON.stringify(sentRules),
    });
  };
  const edit = (index: number, change: Partial<ShowRule>) =>
    set({ rules: rules.map((rule, at) => (at === index ? { ...rule, ...change } : rule)) });
  return (
    <div className="show-when block-fields" role="group" aria-label={words.showWhen}>
      <select aria-label={words.showWhen} value={mode} onChange={(event) => set({ mode: event.target.value as Mode })}>
        <option value="always">{words.showAlways}</option>
        <option value="show">{words.showOnlyWhen}</option>
        <option value="hide">{words.showHideWhen}</option>
      </select>
      {mode !== "always" ? (
        <>
          <select
            aria-label={words.rulesMatch}
            value={showWhen?.match === "any" ? "any" : "all"}
            onChange={(event) => set({ match: event.target.value as "all" | "any" })}
          >
            <option value="all">{words.matchAll}</option>
            <option value="any">{words.matchAny}</option>
          </select>
          {rules.map((rule, index) => (
            <div className="rule-row" key={index} data-rule={index}>
              <select
                aria-label={`${words.ruleKey} ${index + 1}`}
                value={rule.key}
                onChange={(event) => edit(index, { key: event.target.value })}
              >
                {rule.key === "" ? <option value="" /> : null}
                {keys.map((key) => (
                  <option key={key} value={key}>
                    {sampleOf(layout, key) ? `${key} · ${sampleOf(layout, key)}` : key}
                  </option>
                ))}
              </select>
              <select
                aria-label={`${words.ruleOp} ${index + 1}`}
                value={rule.op}
                onChange={(event) => edit(index, { op: event.target.value })}
              >
                {RULE_OPS.includes(rule.op as never) ? null : <option value={rule.op}>{rule.op}</option>}
                {RULE_OPS.map((op) => (
                  <option key={op} value={op}>
                    {opTitle(layout, op)}
                  </option>
                ))}
              </select>
              {VALUELESS_OPS.has(rule.op) ? null : (
                <CommitField
                  value={rule.value ?? ""}
                  aria-label={`${words.ruleValue} ${index + 1}`}
                  spellCheck={false}
                  autoCapitalize="off"
                  onCommit={(value) => edit(index, { value })}
                />
              )}
              <button
                type="button"
                aria-label={`${words.removeRule} ${index + 1}`}
                onClick={() => set({ rules: rules.filter((_, at) => at !== index) })}
              >
                <Sym name="minus.circle" />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="link"
            disabled={keys.length === 0}
            onClick={() => set({ rules: [...rules, { key: keys[0] ?? "", op: "is", value: "" }] })}
          >
            {words.addRule}
          </button>
          <RulesCheck showWhen={showWhen} layout={layout} />
        </>
      ) : null}
    </div>
  );
}

/** 260 Check with a point: rule by rule whether this point holds it, and whether the block shows. */
function RulesCheck({ showWhen, layout }: { showWhen?: ShowWhen | null; layout: DetailsLayout }) {
  const shared = useViewer((state) => state.words);
  const { words, samples } = layout;
  const [at, setAt] = useState(0);
  if (!samples?.length || !showWhen?.rules.length) return null;
  const point = samples[Math.min(at, samples.length - 1)];
  if (!point) return null;
  const check = checkShowWhen(showWhen, point.properties);
  return (
    <div className="rules-check" role="group" aria-label={words.checkWithPoint}>
      <div className="row">
        <span className="words">
          <b>{words.checkWithPoint}</b>
          <small>{point.caption}</small>
        </span>
        {samples.length > 1 ? (
          <button type="button" className="link" onClick={() => setAt((at + 1) % samples.length)}>
            {shared.another}
          </button>
        ) : null}
      </div>
      <ul>
        {showWhen.rules.map((rule, index) => (
          <li key={index} data-holds={check.rules[index] ? "yes" : "no"}>
            <Sym name={check.rules[index] ? "checkmark.circle" : "xmark.circle"} />
            <span>
              {ruleLine(rule, opTitle(layout, rule.op))}
              <small> · {check.rules[index] ? words.ruleHolds : words.ruleFails}</small>
            </span>
          </li>
        ))}
      </ul>
      <p className="verdict" data-shows={check.shows ? "yes" : "no"}>
        {check.shows ? words.pointShows : words.pointHides}
      </p>
    </div>
  );
}
