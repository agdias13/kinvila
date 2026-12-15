import { useState, type FormEvent } from "react";
import { EFFORT_ENERGY, type DayState, type Effort } from "@kinvila/core";
import { api, type NewReminder } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { DeleteButton, Empty, inputClass, PillButton, Row, RowText } from "./ui.tsx";

const EFFORT_LABEL: Record<Effort, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
type Kind = "now" | "date" | "repeat";

function AddReminder({ run }: { run: Dashboard["run"] }) {
  const [text, setText] = useState("");
  const [effort, setEffort] = useState<Effort>("easy");
  const [kind, setKind] = useState<Kind>("now");
  const [dueOn, setDueOn] = useState("");
  const [everyDays, setEveryDays] = useState("7");

  const days = Number(everyDays);
  const ready =
    text.trim() !== "" &&
    (kind === "now" || (kind === "date" && dueOn !== "") || (kind === "repeat" && Number.isInteger(days) && days >= 1));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const reminder: NewReminder = {
      text: text.trim(),
      effort,
      ...(kind === "date" ? { dueOn } : {}),
      ...(kind === "repeat" ? { everyDays: days } : {}),
    };
    if (await run(() => api.addReminder(reminder))) setText("");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3">
      <input
        aria-label="New reminder"
        placeholder="Add a reminder"
        value={text}
        maxLength={200}
        onChange={(e) => setText(e.target.value)}
        className={inputClass}
      />
      <div className="flex flex-wrap gap-2">
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          Effort
          <select value={effort} onChange={(e) => setEffort(e.target.value as Effort)} className={inputClass}>
            {(Object.keys(EFFORT_LABEL) as Effort[]).map((key) => (
              <option key={key} value={key}>
                {EFFORT_LABEL[key]} (+{EFFORT_ENERGY[key]})
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          When
          <select value={kind} onChange={(e) => setKind(e.target.value as Kind)} className={inputClass}>
            <option value="now">Today, once</option>
            <option value="date">On a date</option>
            <option value="repeat">Repeats</option>
          </select>
        </label>
      </div>
      {kind === "date" ? (
        <label className="flex flex-col text-sm font-extrabold text-ink-soft">
          Date
          <input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={inputClass} />
        </label>
      ) : null}
      {kind === "repeat" ? (
        <label className="flex flex-col text-sm font-extrabold text-ink-soft">
          Every how many days
          <input
            type="number"
            min={1}
            max={366}
            value={everyDays}
            onChange={(e) => setEveryDays(e.target.value)}
            className={inputClass}
          />
        </label>
      ) : null}
      <PillButton type="submit" disabled={!ready}>
        <PlusIcon size={16} />
        Add reminder
      </PillButton>
    </form>
  );
}

export function RemindersPanel({ state, run }: { state: DayState; run: Dashboard["run"] }) {
  return (
    <>
      {state.reminders.length === 0 ? <Empty>No reminders due today.</Empty> : null}
      <List>
        {state.reminders.map((reminder) => (
          <Row key={reminder.id}>
            <RowText
              meta={`${EFFORT_LABEL[reminder.effort]} · +${EFFORT_ENERGY[reminder.effort]} energy${
                reminder.everyDays ? ` · every ${reminder.everyDays} days` : ""
              }`}
            >
              {reminder.text}
            </RowText>
            <PillButton onClick={() => run(() => api.completeReminder(reminder.id))}>Done</PillButton>
            <DeleteButton
              label={`Delete "${reminder.text}"`}
              onClick={() => run(() => api.deleteReminder(reminder.id))}
            />
          </Row>
        ))}
      </List>
      <AddReminder run={run} />
    </>
  );
}
