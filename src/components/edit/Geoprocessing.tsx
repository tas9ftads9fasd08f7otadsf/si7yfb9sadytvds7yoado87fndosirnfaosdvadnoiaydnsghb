"use client";

import type { GPInput, GPTask } from "@/lib/types";
import { pickGPTask, runGP, typeGP, useViewer } from "@/store/viewer";
import { Sym } from "../ui/Sym";
import { Switch } from "../ui/Switch";

function TaskLine({ task, isPicked, isRunning }: { task: GPTask; isPicked: boolean; isRunning: boolean }) {
  const lines = (
    <span className="words">
      {task.title}
      <small>{task.refusal ?? task.line}</small>
    </span>
  );
  if (task.refusal) return <div className="row dimmed">{lines}</div>;
  return (
    <button
      type="button"
      className={isPicked ? "row picked" : "row"}
      aria-pressed={isPicked}
      data-gp-task={task.name}
      disabled={isRunning}
      onClick={() => pickGPTask(task.name)}
    >
      {lines}
      <Sym name={isPicked ? "checkmark.circle.fill" : "circle"} />
    </button>
  );
}

function TaskInput({ input, typed, isRunning }: { input: GPInput; typed?: string; isRunning: boolean }) {
  const value = typed ?? input.value;
  const id = `gpInput_${input.name}`;
  const label = (
    <label htmlFor={id}>
      {input.title}
      {input.required ? ` · ${input.placeholder}` : ""}
    </label>
  );
  if (input.kind === "toggle")
    return (
      <div className="row" data-gp-input={input.name}>
        <span className="words">{input.title}</span>
        <Switch
          isOn={value.toLowerCase() === "true"}
          label={input.title}
          isLocked={isRunning}
          onChange={(isOn) => typeGP(input.name, isOn ? "true" : "false")}
        />
      </div>
    );
  if (input.choices.length) {
    const offered = !value || input.choices.includes(value) ? input.choices : [value, ...input.choices];
    return (
      <div className="field">
        {label}
        <select id={id} value={value} disabled={isRunning} onChange={(event) => typeGP(input.name, event.target.value)}>
          {!input.required || !value ? <option value="">{input.placeholder}</option> : null}
          {offered.map((choice) => (
            <option key={choice} value={choice}>
              {choice}
            </option>
          ))}
        </select>
      </div>
    );
  }
  return (
    <div className="field">
      {label}
      <input
        type="text"
        id={id}
        autoComplete="off"
        placeholder={input.placeholder}
        aria-required={input.required}
        disabled={isRunning}
        value={value}
        onChange={(event) => typeGP(input.name, event.target.value)}
      />
    </div>
  );
}

/** 412 The app's Add layer for a GPServer: its tasks, the picked one's fields and its run. */
export function Geoprocessing() {
  const words = useViewer((state) => state.words);
  const read = useViewer((state) => state.gpRead);
  if (!read) return null;
  const { listing, running } = read;
  const task = listing.tasks.find((each) => each.name === read.task && !each.refusal);
  return (
    <>
      <h2 className="title">{listing.name}</h2>
      <div className="foot-note">{listing.headline}</div>
      <h2 className="title">{listing.title}</h2>
      <div className="list" id="gpTasks">
        {listing.tasks.map((each) => (
          <TaskLine key={each.name} task={each} isPicked={each.name === task?.name} isRunning={running} />
        ))}
      </div>
      <div className="foot-note">{listing.footnote}</div>
      {task ? (
        <>
          <h2 className="title">{task.title}</h2>
          {task.summary ? <div className="foot-note">{task.summary}</div> : null}
          <div className="card options" id="gpFields">
            {task.pointNote ? <div className="foot-note">{task.pointNote}</div> : null}
            {task.inputs.map((input) => (
              <TaskInput
                key={`${task.name} ${input.name}`}
                input={input}
                typed={read.values[input.name]}
                isRunning={running}
              />
            ))}
          </div>
          <button type="button" className="action" id="runGP" disabled={running} onClick={runGP}>
            <Sym name={running ? "clock" : "plus"} />
            {running ? listing.running : words.add}
          </button>
        </>
      ) : null}
      {read.failed ? (
        <div className="foot-note" id="gpFailed" role="alert">
          {read.failed}
        </div>
      ) : null}
    </>
  );
}
