import { useState, type FormEvent } from "react";
import { EFFORT_ENERGY, type DayState, type Effort } from "@kinvila/core";
import { api, type NewReminder } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { OwnerBadge, OwnerPicker, showsFor } from "./People.tsx";
import { AddMore, DeleteButton, Empty, EnergyGain, inputClass, PillButton, Row, RowText } from "./ui.tsx";
import { useT } from "../i18n/index.ts";

const EFFORTS: Effort[] = ["easy", "medium", "hard"];
type Kind = "now" | "date" | "repeat" | "weekly";
const WEEK = [0, 1, 2, 3, 4, 5, 6];

function AddReminder({ run, person }: { run: Dashboard["run"]; person?: string | undefined }) {
  const t = useT();
  const [text, setText] = useState("");
  const [owner, setOwner] = useState<string | undefined>(person);
  const [effort, setEffort] = useState<Effort>("easy");
  const [kind, setKind] = useState<Kind>("now");
  const [dueOn, setDueOn] = useState("");
  const [everyDays, setEveryDays] = useState("7");
  const [weekdays, setWeekdays] = useState<number[]>([]);

  const days = Number(everyDays);
  const ready =
    text.trim() !== "" &&
    (kind === "now" || (kind === "date" && dueOn !== "") || (kind === "repeat" && Number.isInteger(days) && days >= 1) || (kind === "weekly" && weekdays.length > 0));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const reminder: NewReminder = {
      text: text.trim(),
      effort,
      ...(owner ? { memberId: owner } : {}),
      ...(kind === "date" ? { dueOn } : {}),
      ...(kind === "repeat" ? { everyDays: days } : {}),
      ...(kind === "weekly" ? { weekdays } : {}),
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
            <option value="weekly">{t.reminders.weekly}</option>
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
          <span className="mt-1 font-semibold">{t.reminders.everyDaysHint}</span>
        </label>
      ) : null}
      {kind === "weekly" ? (
        <div role="group" aria-label={t.reminders.whichDays} className="flex flex-col gap-1 text-sm font-extrabold text-ink-soft">
          {t.reminders.whichDays}
          <div className="grid grid-cols-7 gap-1">
            {WEEK.map((day) => {
              const on = weekdays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  aria-label={t.reminders.weekdayLong[day]}
                  onClick={() => setWeekdays(on ? weekdays.filter((other) => other !== day) : [...weekdays, day])}
                  className={`min-h-11 cursor-pointer rounded-[12px] border-2 border-ink px-0 text-sm font-extrabold text-ink ${on ? "bg-gold" : "bg-white hover:bg-sand"}`}
                >
                  {t.reminders.weekdayShort[day]}
                </button>
              );
            })}
          </div>
          <span className="font-semibold">{t.reminders.weekdaysHint}</span>
        </div>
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
              meta={
                <>
                  {t.reminders.efforts[reminder.effort]} · <EnergyGain amount={EFFORT_ENERGY[reminder.effort]} />
                  {[
                    ...(reminder.everyDays ? [t.reminders.every(reminder.everyDays)] : []),
                    ...(reminder.weekdays
                      ? [reminder.weekdays.length === 7 ? t.reminders.everyDay : reminder.weekdays.map((day) => t.reminders.weekdayShort[day]).join(", ")]
                      : []),
                  ].map((part) => ` · ${part}`)}
                </>
              }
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
