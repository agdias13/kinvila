import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { EFFORT_ENERGY, isDue, nextDue, type DayState, type Effort, type Reminder } from "@kinvila/core";
import { api, type NewReminder, type ReminderWhen } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { CheckIcon, PlusIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { OwnerButton, OwnerPicker, showsFor } from "./People.tsx";
import { AddMore, EditButton, Empty, EnergyGain, inputClass, PillButton, useOneAtATime, Row, RowText } from "./ui.tsx";
import { useT } from "../i18n/index.ts";

const EFFORTS: Effort[] = ["easy", "medium", "hard"];
type Kind = "now" | "date" | "repeat" | "weekly";
const WEEK = [0, 1, 2, 3, 4, 5, 6];

interface Draft {
  text: string;
  effort: Effort;
  kind: Kind;
  dueOn: string;
  everyDays: string;
  weekdays: number[];
}

const blank: Draft = { text: "", effort: "easy", kind: "now", dueOn: "", everyDays: "7", weekdays: [] };

/** A reminder as the form shows it, to change. */
function draftOf(reminder: Reminder): Draft {
  return {
    text: reminder.text,
    effort: reminder.effort,
    kind: reminder.dueOn ? "date" : reminder.everyDays ? "repeat" : reminder.weekdays ? "weekly" : "now",
    dueOn: reminder.dueOn ?? "",
    everyDays: String(reminder.everyDays ?? 7),
    weekdays: reminder.weekdays ?? [],
  };
}

/** The words, effort and when of a reminder: to add one, or to change one. */
function ReminderForm({
  start = blank,
  submit,
  submitLabel,
  clearOnDone = false,
  children,
}: {
  start?: Draft;
  /** Says whether it went through. */
  submit: (draft: Draft) => Promise<boolean>;
  submitLabel: ReactNode;
  clearOnDone?: boolean;
  /** More buttons next to the one that saves. */
  children?: ReactNode;
}) {
  const t = useT();
  const [text, setText] = useState(start.text);
  const [effort, setEffort] = useState<Effort>(start.effort);
  const [kind, setKind] = useState<Kind>(start.kind);
  const [dueOn, setDueOn] = useState(start.dueOn);
  const [everyDays, setEveryDays] = useState(start.everyDays);
  const [weekdays, setWeekdays] = useState<number[]>(start.weekdays);

  const days = Number(everyDays);
  const ready =
    text.trim() !== "" &&
    (kind === "now" || (kind === "date" && dueOn !== "") || (kind === "repeat" && Number.isInteger(days) && days >= 1) || (kind === "weekly" && weekdays.length > 0));

  const [busy, once] = useOneAtATime();
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    void once(async () => {
      if ((await submit({ text: text.trim(), effort, kind, dueOn, everyDays, weekdays })) && clearOnDone) setText("");
    });
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3">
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
      <div className="flex flex-wrap items-center gap-2">
        <PillButton type="submit" disabled={!ready || busy}>
          {submitLabel}
        </PillButton>
        {children}
      </div>
    </form>
  );
}

/** `owner` is whose a new reminder is: the person of the card, or the one picked above the panel's list. */
function AddReminder({ run, owner }: { run: Dashboard["run"]; owner?: string | undefined }) {
  const t = useT();
  const add = (draft: Draft) => {
    const reminder: NewReminder = {
      text: draft.text,
      effort: draft.effort,
      ...(owner ? { memberId: owner } : {}),
      ...(draft.kind === "date" ? { dueOn: draft.dueOn } : {}),
      ...(draft.kind === "repeat" ? { everyDays: Number(draft.everyDays) } : {}),
      ...(draft.kind === "weekly" ? { weekdays: draft.weekdays } : {}),
    };
    return run(() => api.addReminder(reminder));
  };
  return (
    <ReminderForm
      submit={add}
      clearOnDone
      submitLabel={
        <>
          <PlusIcon size={16} />
          {t.reminders.add}
        </>
      }
    />
  );
}

/** A reminder opened for changes: everything the form has, and removing it. */
function EditReminder({ reminder, run, onClose }: { reminder: Reminder; run: Dashboard["run"]; onClose: () => void }) {
  const t = useT();
  const save = async (draft: Draft) => {
    const when: ReminderWhen =
      draft.kind === "date"
        ? { dueOn: draft.dueOn }
        : draft.kind === "repeat"
          ? { everyDays: Number(draft.everyDays) }
          : draft.kind === "weekly"
            ? { weekdays: draft.weekdays }
            : { once: true };
    const ok = await run(() => api.editReminder(reminder.id, { text: draft.text, effort: draft.effort, when }));
    if (ok) onClose();
    return ok;
  };
  const [busy, once] = useOneAtATime();
  return (
    <li data-editing className="flex flex-col rounded-[14px] border-2 border-ink bg-sand p-1">
      <ReminderForm start={draftOf(reminder)} submit={save} submitLabel={t.reminders.save}>
        <PillButton onClick={onClose} disabled={busy}>
          {t.common.cancel}
        </PillButton>
        <button
          type="button"
          disabled={busy}
          onClick={() => void once(async () => void ((await run(() => api.deleteReminder(reminder.id))) && onClose()))}
          className="ml-auto min-h-11 cursor-pointer rounded-full px-4 text-sm font-extrabold text-berry hover:bg-sand-deep disabled:opacity-50"
        >
          {t.common.delete}
        </button>
      </ReminderForm>
    </li>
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
  // In the panel there is also the list of every reminder, the ones still ahead too, to look over and change.
  const [view, setView] = useState<"today" | "all">("today");
  const [all, setAll] = useState<Reminder[] | null>(null);
  const showingAll = person === undefined && view === "all";
  useEffect(() => {
    if (!showingAll) return;
    let current = true;
    // Read again whenever the day changes on screen, so a change made here or elsewhere shows.
    void api.allReminders().then(
      (found) => current && setAll(found),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [showingAll, state]);
  // The reminder opened for changes, if any: one at a time.
  const [editing, setEditing] = useState<string | null>(null);
  // In the panel, the person picked above is whose reminders show (with the shared ones) and whose a new one is.
  const reminders = showingAll
    ? (all ?? [])
        .filter((r) => showsFor(r, owner))
        .map((r) => ({ r, next: nextDue(r, state.day) }))
        .sort((a, b) => a.next.localeCompare(b.next) || a.r.text.localeCompare(b.r.text))
        .map(({ r }) => r)
    : listed.filter((r) => showsFor(r, person ?? owner) && !gone.has(r.id));
  const shortDay = (day: string) =>
    new Intl.DateTimeFormat(t.locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  return (
    <>
      {person === undefined ? (
        <>
          <OwnerPicker label={t.reminders.showFor} value={owner} onChange={setOwner} />
          <AddReminder run={run} owner={owner} />
          <div role="group" className="grid grid-cols-2 gap-1 rounded-full border-2 border-ink/40 p-1">
            {(["today", "all"] as const).map((which) => (
              <button
                key={which}
                type="button"
                aria-pressed={view === which}
                onClick={() => (setView(which), setEditing(null))}
                className={`min-h-10 cursor-pointer rounded-full text-sm font-extrabold ${view === which ? "bg-gold text-ink" : "text-ink-soft hover:bg-sand"}`}
              >
                {which === "today" ? t.reminders.today : t.reminders.all}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {reminders.length === 0 && (!showingAll || all !== null) ? <Empty>{showingAll ? t.reminders.allEmpty : t.reminders.empty}</Empty> : null}
      <List>
        {reminders.map((reminder) => {
          if (editing === reminder.id) return <EditReminder key={reminder.id} reminder={reminder} run={run} onClose={() => setEditing(null)} />;
          const dueNow = isDue(reminder, state.day);
          return (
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
                      ...(showingAll ? [dueNow ? t.reminders.dueToday : t.reminders.next(shortDay(nextDue(reminder, state.day)))] : []),
                    ].map((part) => ` · ${part}`)}
                  </>
                }
              >
                {reminder.text}
              </RowText>
              {person === undefined ? (
                <OwnerButton memberId={reminder.memberId} item={reminder.text} onChange={(memberId) => void run(() => api.setReminderOwner(reminder.id, memberId))} />
              ) : null}
              {!dueNow ? null : ticked.has(reminder.id) ? (
                <span role="status" aria-label={t.common.done} className="todo-pop flex size-11 shrink-0 items-center justify-center rounded-[12px] border-2 border-ink bg-leaf text-white">
                  <CheckIcon size={20} />
                </span>
              ) : (
                <PillButton onClick={() => complete(reminder.id)}>{t.common.done}</PillButton>
              )}
              <EditButton label={t.common.editWhat(reminder.text)} onClick={() => setEditing(reminder.id)} />
            </Row>
          );
        })}
      </List>
      {person !== undefined ? (
        <AddMore label={t.reminders.addOne}>
          <AddReminder run={run} owner={person} />
        </AddMore>
      ) : null}
    </>
  );
}
