import { useEffect, useRef, useState, type FormEvent } from "react";
import { EFFORT_ENERGY, type DayState, type Effort, type Reminder } from "@kinvila/core";
import { api, type NewReminder } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { CheckIcon, PlusIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { OwnerButton, OwnerPicker, showsFor } from "./People.tsx";
import { AddMore, DeleteButton, Empty, EnergyGain, inputClass, PillButton, useOneAtATime, Row, RowText } from "./ui.tsx";
import { useT } from "../i18n/index.ts";

const EFFORTS: Effort[] = ["easy", "medium", "hard"];
type Kind = "now" | "date" | "repeat" | "weekly";
const WEEK = [0, 1, 2, 3, 4, 5, 6];

/** `owner` is whose a new reminder is: the person of the card, or the one picked above the panel's list. */
function AddReminder({ run, owner }: { run: Dashboard["run"]; owner?: string | undefined }) {
  const t = useT();
  const [text, setText] = useState("");
  const [effort, setEffort] = useState<Effort>("easy");
  const [kind, setKind] = useState<Kind>("now");
  const [dueOn, setDueOn] = useState("");
  const [everyDays, setEveryDays] = useState("7");
  const [weekdays, setWeekdays] = useState<number[]>([]);

  const days = Number(everyDays);
  const ready =
    text.trim() !== "" &&
    (kind === "now" || (kind === "date" && dueOn !== "") || (kind === "repeat" && Number.isInteger(days) && days >= 1) || (kind === "weekly" && weekdays.length > 0));

  const [busy, once] = useOneAtATime();
  const submit = (e: FormEvent) => {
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
    void once(async () => {
      if (await run(() => api.addReminder(reminder))) setText("");
    });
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
      <PillButton type="submit" disabled={!ready || busy}>
        <PlusIcon size={16} />
        {t.reminders.add}
      </PillButton>
    </form>
  );
}

/** How long a reminder just done shows its tick before it folds away, and how long the folding takes. */
const SHOWN_DONE_MS = 1000;
const LEAVING_MS = 380;

export function RemindersPanel({ state, run, person }: { state: DayState; run: Dashboard["run"]; person?: string | undefined }) {
  const t = useT();
  const [owner, setOwner] = useState<string | undefined>(undefined);
  // What was just done shows at once, before the server answers: a tick, then the reminder folds away.
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms: number, then: () => void) => void timers.current.push(setTimeout(then, ms));
  const without = (set: ReadonlySet<string>, id: string) => new Set([...set].filter((other) => other !== id));
  // A reminder just done is kept in its place until it has folded away, even once the server no longer lists it.
  const held = useRef(new Map<string, { reminder: Reminder; at: number }>());
  const complete = (id: string) => {
    if (ticked.has(id)) return;
    const at = state.reminders.findIndex((r) => r.id === id);
    const reminder = state.reminders[at];
    if (reminder) held.current.set(id, { reminder, at });
    setTicked((set) => new Set(set).add(id));
    later(SHOWN_DONE_MS, () => {
      setLeaving((set) => new Set(set).add(id));
      later(LEAVING_MS, () => {
        // Folded away. If the server still lists it (it has not answered yet), it stays hidden until it does.
        held.current.delete(id);
        setTicked((set) => without(set, id));
        setLeaving((set) => without(set, id));
        if (listedNow.current.some((r) => r.id === id)) setGone((set) => new Set(set).add(id));
        else setGone((set) => new Set(set));
      });
    });
    void run(() => api.completeReminder(id)).then((ok) => {
      if (ok) return;
      // The server said no: the reminder comes back as it was.
      held.current.delete(id);
      setTicked((set) => without(set, id));
      setLeaving((set) => without(set, id));
      setGone((set) => without(set, id));
    });
  };
  // Once the server no longer lists a reminder that folded away, it is forgotten here, so a repeating one shows again when it is next due.
  const listedNow = useRef(state.reminders);
  listedNow.current = state.reminders;
  useEffect(() => {
    const listed = (id: string) => state.reminders.some((r) => r.id === id);
    const keep = (set: ReadonlySet<string>) => (set.size === 0 ? set : new Set([...set].filter((id) => listed(id) || held.current.has(id))));
    setGone((set) => (set.size === 0 ? set : new Set([...set].filter(listed))));
    setTicked(keep);
    setLeaving(keep);
  }, [state.reminders]);
  const listed = [...state.reminders];
  for (const [id, { reminder, at }] of held.current) {
    if (!listed.some((r) => r.id === id)) listed.splice(Math.min(at, listed.length), 0, reminder);
  }
  // In the panel, the person picked above is whose reminders show (with the shared ones) and whose a new one is.
  const reminders = listed.filter((r) => showsFor(r, person ?? owner) && !gone.has(r.id));
  return (
    <>
      {person === undefined ? (
        <>
          <OwnerPicker label={t.reminders.showFor} value={owner} onChange={setOwner} />
          <AddReminder run={run} owner={owner} />
        </>
      ) : null}
      {reminders.length === 0 ? <Empty>{t.reminders.empty}</Empty> : null}
      <List>
        {reminders.map((reminder) => (
          <Row key={reminder.id} done={ticked.has(reminder.id)} className={leaving.has(reminder.id) ? "row-leave" : ""}>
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
            {person === undefined ? (
              <OwnerButton memberId={reminder.memberId} item={reminder.text} onChange={(memberId) => void run(() => api.setReminderOwner(reminder.id, memberId))} />
            ) : null}
            {ticked.has(reminder.id) ? (
              <span role="status" aria-label={t.common.done} className="todo-pop flex size-11 shrink-0 items-center justify-center rounded-[12px] border-2 border-ink bg-leaf text-white">
                <CheckIcon size={20} />
              </span>
            ) : (
              <PillButton onClick={() => complete(reminder.id)}>{t.common.done}</PillButton>
            )}
            <DeleteButton
              label={t.common.remove(reminder.text)}
              onClick={() => run(() => api.deleteReminder(reminder.id))}
            />
          </Row>
        ))}
      </List>
      {person !== undefined ? (
        <AddMore label={t.reminders.addOne}>
          <AddReminder run={run} owner={person} />
        </AddMore>
      ) : null}
    </>
  );
}
