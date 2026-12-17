import { useState, type FormEvent } from "react";
import { EFFORT_ENERGY, type DayState, type Effort } from "@kinvila/core";
import { api, type NewReminder } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { OwnerBadge, OwnerPicker, showsFor } from "./People.tsx";
import { AddMore, DeleteButton, Empty, inputClass, PillButton, Row, RowText } from "./ui.tsx";
import { useT } from "../i18n/index.ts";

const EFFORTS: Effort[] = ["easy", "medium", "hard"];
type Kind = "now" | "date" | "repeat";

function AddReminder({ run, person }: { run: Dashboard["run"]; person?: string | undefined }) {
  const t = useT();
  const [text, setText] = useState("");
  const [owner, setOwner] = useState<string | undefined>(person);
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
      ...(owner ? { memberId: owner } : {}),
      ...(kind === "date" ? { dueOn } : {}),
      ...(kind === "repeat" ? { everyDays: days } : {}),
    };
    if (await run(() => api.addReminder(reminder))) setText("");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3">
      <input
        aria-label={t.reminders.label}
        placeholder={t.reminders.placeholder}
        value={text}
        maxLength={200}
        onChange={(e) => setText(e.target.value)}
        className={inputClass}
      />
      {person === undefined ? <OwnerPicker label={t.reminders.whose} value={owner} onChange={setOwner} /> : null}
      <div className="flex flex-wrap gap-2">
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          {t.reminders.effort}
          <select value={effort} onChange={(e) => setEffort(e.target.value as Effort)} className={inputClass}>
            {EFFORTS.map((key) => (
              <option key={key} value={key}>
                {t.reminders.efforts[key]} (+{EFFORT_ENERGY[key]})
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          {t.reminders.when}
          <select value={kind} onChange={(e) => setKind(e.target.value as Kind)} className={inputClass}>
            <option value="now">{t.reminders.todayOnce}</option>
            <option value="date">{t.reminders.onDate}</option>
            <option value="repeat">{t.reminders.repeats}</option>
          </select>
        </label>
      </div>
      {kind === "date" ? (
        <label className="flex flex-col text-sm font-extrabold text-ink-soft">
          {t.reminders.date}
          <input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={inputClass} />
        </label>
      ) : null}
      {kind === "repeat" ? (
        <label className="flex flex-col text-sm font-extrabold text-ink-soft">
          {t.reminders.everyDays}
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
        {t.reminders.add}
      </PillButton>
    </form>
  );
}

export function RemindersPanel({ state, run, person }: { state: DayState; run: Dashboard["run"]; person?: string | undefined }) {
  const t = useT();
  const reminders = state.reminders.filter((r) => showsFor(r, person));
  return (
    <>
      {reminders.length === 0 ? <Empty>{t.reminders.empty}</Empty> : null}
      <List>
        {reminders.map((reminder) => (
          <Row key={reminder.id}>
            <RowText
              meta={[
                t.reminders.efforts[reminder.effort],
                t.reminders.energy(EFFORT_ENERGY[reminder.effort]),
                ...(reminder.everyDays ? [t.reminders.every(reminder.everyDays)] : []),
              ].join(" · ")}
            >
              {reminder.text}
            </RowText>
            {person === undefined ? <OwnerBadge memberId={reminder.memberId} /> : null}
            <PillButton onClick={() => run(() => api.completeReminder(reminder.id))}>{t.common.done}</PillButton>
            <DeleteButton
              label={t.common.remove(reminder.text)}
              onClick={() => run(() => api.deleteReminder(reminder.id))}
            />
          </Row>
        ))}
      </List>
      {person === undefined ? (
        <AddReminder run={run} />
      ) : (
        <AddMore label={t.reminders.addOne}>
          <AddReminder run={run} person={person} />
        </AddMore>
      )}
    </>
  );
}
