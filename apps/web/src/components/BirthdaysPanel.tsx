import { useEffect, useState, type FormEvent } from "react";
import { isValidMonthDay, upcomingBirthdays, type Birthday, type BirthdayOccurrence, type CalendarBirthdaysResponse, type DayState } from "@kinvila/core";
import { api } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { GiftIcon, PlusIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { AddLine, AddMore, DeleteButton, EditBox, EditButton, Empty, inputClass, PillButton, useOneAtATime, RowText } from "./ui.tsx";
import { useT, type Strings } from "../i18n/index.ts";

export function whenText(o: BirthdayOccurrence, t: Strings): string {
  if (o.daysAway === 0) return t.birthdays.today;
  if (o.daysAway === 1) return t.birthdays.tomorrow;
  return t.birthdays.inDays(o.daysAway);
}

function AddBirthday({ run, onAdded }: { run: Dashboard["run"]; onAdded: () => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [month, setMonth] = useState(1);
  const [day, setDay] = useState("");
  const [year, setYear] = useState("");
  const dayNumber = Number(day);
  const yearNumber = Number(year);
  const validYear = year === "" || (Number.isInteger(yearNumber) && yearNumber >= 1900 && yearNumber <= 2100);
  const ready = name.trim() !== "" && day !== "" && isValidMonthDay(month, dayNumber) && validYear;

  const [busy, once] = useOneAtATime();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    void once(async () => {
      const ok = await run(() =>
        api.addBirthday({ name: name.trim(), month, day: dayNumber, ...(year === "" ? {} : { year: yearNumber }) }),
      );
      if (ok) {
        setName("");
        setDay("");
        setYear("");
        onAdded();
      }
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3">
      <input
        aria-label={t.birthdays.name}
        placeholder={t.birthdays.placeholder}
        value={name}
        maxLength={200}
        onChange={(e) => setName(e.target.value)}
        className={inputClass}
      />
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-[2] flex-col text-sm font-extrabold text-ink-soft">
          {t.birthdays.month}
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={inputClass}>
            {t.birthdays.months.map((label, i) => (
              <option key={label} value={i + 1}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          {t.birthdays.day}
          <input type="number" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} className={inputClass} />
        </label>
      </div>
      <label className="flex flex-col text-sm font-extrabold text-ink-soft">
        {t.birthdays.year}
        <input
          type="number"
          min={1900}
          max={2100}
          value={year}
          onChange={(e) => setYear(e.target.value)}
          className={inputClass}
        />
      </label>
      <PillButton type="submit" disabled={!ready || busy}>
        <PlusIcon size={16} />
        {t.birthdays.add}
      </PillButton>
    </form>
  );
}

const noteClass = "m-0 text-sm font-bold text-ink-soft";
const boxClass = "flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3";

/** Importing birthdays: first which calendars to look in, then which of the birthdays found to add. */
function FromCalendar({ run, onAdded }: { run: Dashboard["run"]; onAdded: () => void }) {
  const t = useT();
  const [calendars, setCalendars] = useState<{ id: string; name: string }[] | null>(null);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [found, setFound] = useState<CalendarBirthdaysResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, once] = useOneAtATime();
  useEffect(() => {
    let current = true;
    api.settings().then(
      (settings) => current && setCalendars(settings.calendars),
      (e: Error) => current && setError(e.message),
    );
    return () => {
      current = false;
    };
  }, []);

  if (found) return <FoundBirthdays found={found} run={run} onAdded={onAdded} onBack={() => setFound(null)} />;
  if (!calendars) return error ? <p role="alert" className={`${boxClass} m-0 font-bold`}>{error}</p> : null;
  if (calendars.length === 0) return <p className={`${boxClass} m-0 font-bold`}>{t.birthdays.fromCalendarNoCalendar}</p>;

  const chosen = calendars.filter((c) => !left.has(c.id));
  const toggle = (id: string) => {
    const next = new Set(left);
    if (!next.delete(id)) next.add(id);
    setLeft(next);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (chosen.length === 0) return;
    setError(null);
    void once(async () => {
      try {
        setFound(await api.calendarBirthdays(chosen.map((c) => c.id)));
      } catch (e) {
        setError((e as Error).message);
      }
    });
  };
  return (
    <form onSubmit={submit} className={boxClass}>
      <p className={noteClass}>{t.birthdays.fromCalendarWhich}</p>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {calendars.map((c) => (
          <li key={c.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[12px] px-2 font-bold hover:bg-sand">
              <input type="checkbox" checked={!left.has(c.id)} disabled={busy} onChange={() => toggle(c.id)} className="size-5 shrink-0 accent-leaf" />
              <span className="min-w-0 break-words">{c.name}</span>
            </label>
          </li>
        ))}
      </ul>
      {error ? <p role="alert" className="m-0 font-bold">{error}</p> : null}
      <PillButton type="submit" disabled={busy || chosen.length === 0}>
        {busy ? t.birthdays.fromCalendarLooking : t.birthdays.fromCalendarLook}
      </PillButton>
    </form>
  );
}

/** The birthdays found in the chosen calendars, all checked, to add together. */
function FoundBirthdays({ found, run, onAdded, onBack }: { found: CalendarBirthdaysResponse; run: Dashboard["run"]; onAdded: () => void; onBack: () => void }) {
  const t = useT();
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
  const [added, setAdded] = useState<number | null>(null);
  const [busy, once] = useOneAtATime();
  if (added !== null) return <p role="status" className={`${boxClass} m-0 font-bold`}>{t.birthdays.fromCalendarAdded(added)}</p>;

  const fresh = found.birthdays.filter((b) => !b.known);
  const known = found.birthdays.length - fresh.length;
  const chosen = fresh.filter((_, i) => !skipped.has(i));
  const toggle = (i: number) => {
    const next = new Set(skipped);
    if (!next.delete(i)) next.add(i);
    setSkipped(next);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (chosen.length === 0) return;
    void once(async () => {
      let count = 0;
      const ok = await run(async () => {
        const answer = await api.importBirthdays(chosen.map(({ name, month, day }) => ({ name, month, day })));
        count = answer.added;
      });
      if (!ok) return;
      setAdded(count);
      onAdded();
    });
  };
  return (
    <form onSubmit={submit} className={boxClass}>
      {fresh.length === 0 ? <p className="m-0 font-bold">{t.birthdays.fromCalendarNone}</p> : <p className={noteClass}>{t.birthdays.fromCalendarPick}</p>}
      {fresh.length > 0 ? (
        <ul className="m-0 flex max-h-72 list-none flex-col gap-1 overflow-y-auto p-0">
          {fresh.map((b, i) => (
            <li key={`${b.month}-${b.day}-${b.name}`}>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[12px] px-2 hover:bg-sand">
                <input type="checkbox" checked={!skipped.has(i)} onChange={() => toggle(i)} className="size-5 shrink-0 accent-leaf" />
                <RowText meta={t.birthdays.date(t.birthdays.months[b.month - 1]!, b.day)}>{b.name}</RowText>
              </label>
            </li>
          ))}
        </ul>
      ) : null}
      {known > 0 ? <p className={noteClass}>{t.birthdays.fromCalendarKnown(known)}</p> : null}
      {found.failed.length > 0 ? <p className={noteClass}>{t.events.failed(found.failed)}</p> : null}
      <div className="flex flex-wrap gap-2">
        {fresh.length > 0 ? (
          <PillButton type="submit" disabled={busy || chosen.length === 0}>
            <PlusIcon size={16} />
            {t.birthdays.fromCalendarAdd(chosen.length)}
          </PillButton>
        ) : null}
        <PillButton onClick={onBack} disabled={busy}>
          {t.common.back}
        </PillButton>
      </div>
    </form>
  );
}

/** A birthday opened for changes: the name and the date; or removing it. */
function EditBirthday({ birthday, run, onDone, onClose }: { birthday: Birthday; run: Dashboard["run"]; onDone: () => void; onClose: () => void }) {
  const t = useT();
  const [name, setName] = useState(birthday.name);
  const [month, setMonth] = useState(birthday.month);
  const [day, setDay] = useState(String(birthday.day));
  const [year, setYear] = useState(birthday.year ? String(birthday.year) : "");
  const dayNumber = Number(day);
  const yearNumber = Number(year);
  const validYear = year === "" || (Number.isInteger(yearNumber) && yearNumber >= 1900 && yearNumber <= 2100);
  const canSave = name.trim() !== "" && day !== "" && isValidMonthDay(month, dayNumber) && validYear;
  const after = async (work: () => Promise<unknown>) => {
    const ok = await run(work);
    if (ok) onDone();
    return ok;
  };
  return (
    <EditBox
      canSave={canSave}
      onClose={onClose}
      onSave={() => after(() => api.editBirthday(birthday.id, { name: name.trim(), month, day: dayNumber, year: year === "" ? null : yearNumber }))}
      onDelete={() => after(() => api.deleteBirthday(birthday.id))}
    >
      <input aria-label={t.birthdays.name} value={name} maxLength={200} autoFocus onChange={(e) => setName(e.target.value)} className={inputClass} />
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-[2] flex-col text-sm font-extrabold text-ink-soft">
          {t.birthdays.month}
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={inputClass}>
            {t.birthdays.months.map((label, i) => (
              <option key={label} value={i + 1}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          {t.birthdays.day}
          <input type="number" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} className={inputClass} />
        </label>
      </div>
      <label className="flex flex-col text-sm font-extrabold text-ink-soft">
        {t.birthdays.year}
        <input type="number" min={1900} max={2100} value={year} onChange={(e) => setYear(e.target.value)} className={inputClass} />
      </label>
    </EditBox>
  );
}

/** One person's birthday, with their gift ideas behind the gift button. */
function BirthdayRow({
  occurrence: o,
  onIdeas,
  onEdit,
}: {
  occurrence: BirthdayOccurrence;
  onIdeas: (ideas: string[]) => void;
  onEdit: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ideas = o.birthday.ideas ?? [];
  return (
    <li className={`flex flex-col gap-2 rounded-[14px] border-2 border-ink px-3 py-2 ${o.daysAway === 0 ? "bg-gold" : "bg-sand"}`}>
      <div className="flex items-center gap-2">
        <RowText
          meta={[
            t.birthdays.date(t.birthdays.months[o.birthday.month - 1]!, o.birthday.day),
            whenText(o, t),
            ...(o.turning !== undefined ? [t.birthdays.turning(o.turning)] : []),
          ].join(" · ")}
        >
          {o.birthday.name}
        </RowText>
        <button
          type="button"
          aria-expanded={open}
          aria-label={t.birthdays.ideasOf(o.birthday.name, ideas.length)}
          title={t.birthdays.ideasOf(o.birthday.name, ideas.length)}
          onClick={() => setOpen(!open)}
          className="relative flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-sand-deep hover:text-ink aria-expanded:bg-cream aria-expanded:text-ink"
        >
          <GiftIcon size={20} />
          {ideas.length > 0 ? (
            <span className="absolute top-0.5 right-0.5 flex min-w-4 items-center justify-center rounded-full border-2 border-ink bg-berry px-0.5 text-[10px] leading-3 font-extrabold text-cream">
              {ideas.length}
            </span>
          ) : null}
        </button>
        <EditButton label={t.common.editWhat(o.birthday.name)} onClick={onEdit} />
      </div>
      {open ? (
        <div className="flex flex-col gap-2 rounded-[12px] border-2 border-dashed border-ink/50 bg-cream p-2">
          <span className="text-sm font-extrabold text-ink-soft">{t.birthdays.ideas}</span>
          {ideas.length === 0 ? <span className="text-sm font-bold text-ink-soft">{t.birthdays.noIdeas}</span> : null}
          {ideas.length > 0 ? (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {ideas.map((idea, i) => (
                <li key={`${i}-${idea}`} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 font-bold break-words">{idea}</span>
                  <DeleteButton label={t.common.remove(idea)} onClick={() => onIdeas(ideas.filter((_, j) => j !== i))} />
                </li>
              ))}
            </ul>
          ) : null}
          <AddLine
            label={t.birthdays.ideaLabel(o.birthday.name)}
            placeholder={t.birthdays.ideaPlaceholder}
            onAdd={async (text) => (onIdeas([...ideas, text]), true)}
          />
        </div>
      ) : null}
    </li>
  );
}

export function BirthdaysPanel({ state, run }: { state: DayState; run: Dashboard["run"] }) {
  const t = useT();
  const [all, setAll] = useState<Birthday[] | null>(null);
  const load = () => {
    api.listBirthdays().then(setAll, () => setAll([]));
  };
  useEffect(load, []);

  const upcoming = upcomingBirthdays(all ?? [], state.day, 366);
  const [editing, setEditing] = useState<string | null>(null);
  // The ones the mailbox is announcing come first, under their own heading: they are what its "+1" counts.
  const announced = new Set(state.birthdays.map((o) => o.birthday.id));
  const soon = upcoming.filter((o) => announced.has(o.birthday.id));
  const later = upcoming.filter((o) => !announced.has(o.birthday.id));
  // A change to someone's gift ideas shows at once; the server is told behind it.
  const setIdeas = (id: string, ideas: string[]) => {
    setAll((list) => list?.map((b) => (b.id === id ? { ...b, ideas } : b)) ?? list);
    void run(() => api.setGiftIdeas(id, ideas));
  };
  const rows = (list: BirthdayOccurrence[]) => (
    <List>
      {list.map((o) =>
        editing === o.birthday.id ? (
          <EditBirthday key={o.birthday.id} birthday={o.birthday} run={run} onDone={load} onClose={() => setEditing(null)} />
        ) : (
          <BirthdayRow key={o.birthday.id} occurrence={o} onIdeas={(ideas) => setIdeas(o.birthday.id, ideas)} onEdit={() => setEditing(o.birthday.id)} />
        ),
      )}
    </List>
  );
  const heading = "m-0 text-sm font-extrabold tracking-wide text-ink-soft uppercase";
  return (
    <>
      <AddMore label={t.birthdays.add}>
        <AddBirthday run={run} onAdded={load} />
      </AddMore>
      <AddMore label={t.birthdays.fromCalendar}>
        <FromCalendar run={run} onAdded={load} />
      </AddMore>
      {all !== null && upcoming.length === 0 ? <Empty>{t.birthdays.empty}</Empty> : null}
      {soon.length > 0 ? (
        <>
          <h3 className={heading}>{t.birthdays.soon(soon.length)}</h3>
          {rows(soon)}
        </>
      ) : null}
      {later.length > 0 ? (
        <>
          {soon.length > 0 ? <h3 className={heading}>{t.birthdays.later}</h3> : null}
          {rows(later)}
        </>
      ) : null}
    </>
  );
}
