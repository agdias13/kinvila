import { useEffect, useState, type FormEvent } from "react";
import { isValidMonthDay, upcomingBirthdays, type Birthday, type BirthdayOccurrence, type DayState } from "@kinvila/core";
import { api } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { DeleteButton, Empty, inputClass, PillButton, Row, RowText } from "./ui.tsx";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function whenText(o: BirthdayOccurrence): string {
  if (o.daysAway === 0) return "today";
  if (o.daysAway === 1) return "tomorrow";
  return `in ${o.daysAway} days`;
}

function AddBirthday({ run, onAdded }: { run: Dashboard["run"]; onAdded: () => void }) {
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
        aria-label="Name"
        placeholder="Whose birthday?"
        value={name}
        maxLength={200}
        onChange={(e) => setName(e.target.value)}
        className={inputClass}
      />
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-[2] flex-col text-sm font-extrabold text-ink-soft">
          Month
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={inputClass}>
            {MONTHS.map((label, i) => (
              <option key={label} value={i + 1}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          Day
          <input type="number" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} className={inputClass} />
        </label>
      </div>
      <label className="flex flex-col text-sm font-extrabold text-ink-soft">
        Birth year (optional)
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
        Add birthday
      </PillButton>
    </form>
  );
}

export function BirthdaysPanel({ state, run }: { state: DayState; run: Dashboard["run"] }) {
  const [all, setAll] = useState<Birthday[] | null>(null);
  const load = () => {
    api.listBirthdays().then(setAll, () => setAll([]));
  };
  useEffect(load, []);

  const upcoming = upcomingBirthdays(all ?? [], state.day, 366);
  return (
    <>
      {all !== null && upcoming.length === 0 ? <Empty>No birthdays saved yet.</Empty> : null}
      <List>
        {upcoming.map((o) => (
          <Row key={o.birthday.id}>
            <RowText
              meta={`${MONTHS[o.birthday.month - 1]} ${o.birthday.day} · ${whenText(o)}${
                o.turning !== undefined ? ` · turning ${o.turning}` : ""
              }`}
            >
              {o.birthday.name}
            </RowText>
            <DeleteButton
              label={`Delete ${o.birthday.name}'s birthday`}
              onClick={async () => {
                await run(() => api.deleteBirthday(o.birthday.id));
                load();
              }}
            />
          </Row>
        ))}
      </List>
      <AddBirthday run={run} onAdded={load} />
    </>
  );
}
