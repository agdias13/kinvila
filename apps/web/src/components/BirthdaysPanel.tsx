import { useEffect, useState, type FormEvent } from "react";
import { isValidMonthDay, upcomingBirthdays, type Birthday, type BirthdayOccurrence, type DayState } from "@kinvila/core";
import { api } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { AddMore, DeleteButton, Empty, inputClass, PillButton, Row, RowText } from "./ui.tsx";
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

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const ok = await run(() =>
      api.addBirthday({ name: name.trim(), month, day: dayNumber, ...(year === "" ? {} : { year: yearNumber }) }),
    );
    if (ok) {
      setName("");
      setDay("");
      setYear("");
      onAdded();
    }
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
      <PillButton type="submit" disabled={!ready}>
        <PlusIcon size={16} />
        {t.birthdays.add}
      </PillButton>
    </form>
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
  // The ones the mailbox is announcing come first, under their own heading: they are what its "+1" counts.
  const announced = new Set(state.birthdays.map((o) => o.birthday.id));
  const soon = upcoming.filter((o) => announced.has(o.birthday.id));
  const later = upcoming.filter((o) => !announced.has(o.birthday.id));
  const rows = (list: BirthdayOccurrence[]) => (
      <List>
        {list.map((o) => (
          <Row key={o.birthday.id} className={o.daysAway === 0 ? "bg-gold!" : ""}>
            <RowText
              meta={[
                t.birthdays.date(t.birthdays.months[o.birthday.month - 1]!, o.birthday.day),
                whenText(o, t),
                ...(o.turning !== undefined ? [t.birthdays.turning(o.turning)] : []),
              ].join(" · ")}
            >
              {o.birthday.name}
            </RowText>
            <DeleteButton
              label={t.birthdays.remove(o.birthday.name)}
              onClick={async () => {
                await run(() => api.deleteBirthday(o.birthday.id));
                load();
              }}
            />
          </Row>
        ))}
      </List>
  );
  const heading = "m-0 text-sm font-extrabold tracking-wide text-ink-soft uppercase";
  return (
    <>
      <AddMore label={t.birthdays.add}>
        <AddBirthday run={run} onAdded={load} />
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
