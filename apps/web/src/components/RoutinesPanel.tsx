import { useState, type FormEvent } from "react";
import {
  DEFAULT_PUNCHES_TO_COMPLETE,
  ENERGY_GAIN,
  MAX_PUNCHES_TO_COMPLETE,
  MIN_PUNCHES_TO_COMPLETE,
  type DayState,
} from "@kinvila/core";
import { api } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon, StarIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { OwnerBadge, OwnerPicker, showsFor, useSingleOwner } from "./People.tsx";
import { AddMore, DeleteButton, Empty, inputClass, PillButton } from "./ui.tsx";
import { useT } from "../i18n/index.ts";

type RoutineCard = DayState["routines"][number];

/** One routine as a punch card: a hole for each time it was done. */
function PunchCard({ routine, run, badge }: { routine: RoutineCard; run: Dashboard["run"]; badge: boolean }) {
  const t = useT();
  const holes = Array.from({ length: routine.punchesToComplete }, (_, i) => i < routine.punches);
  // Today's punch can be undone unless it just completed a card.
  const canUndo = routine.punchedToday && routine.punches > 0;
  const facts = [
    t.routines.punched(routine.punches, routine.punchesToComplete),
    routine.streak > 1 ? t.routines.streak(routine.streak) : null,
    routine.cardsCompleted > 0 ? t.routines.cardsDone(routine.cardsCompleted) : null,
  ].filter(Boolean);

  return (
    <li className="flex flex-col gap-2 rounded-[14px] border-2 border-dashed border-ink bg-sand px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 font-bold break-words">{routine.text}</span>
        {badge ? <OwnerBadge memberId={routine.memberId} /> : null}
        <DeleteButton label={t.common.remove(routine.text)} onClick={() => run(() => api.deleteRoutine(routine.id))} />
      </div>
      <div
        role="img"
        aria-label={t.routines.holesPunched(routine.punches, routine.punchesToComplete)}
        className="flex flex-wrap items-center gap-1.5"
      >
        {holes.map((punched, i) => (
          <span
            key={i}
            className={`size-5 rounded-full border-2 ${
              punched ? "border-ink bg-ink shadow-[inset_0_2px_0_rgba(0,0,0,0.45)]" : "border-ink/45 bg-cream"
            }`}
          />
        ))}
        <span className="ml-1 text-gold [&_svg]:stroke-ink" title={t.routines.fullCard}>
          <StarIcon size={20} />
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 text-sm font-bold text-ink-soft">{facts.join(" · ")}</span>
        {canUndo ? <PillButton onClick={() => run(() => api.unpunchRoutine(routine.id))}>{t.common.undo}</PillButton> : null}
        {routine.punchedToday ? (
          <span className="flex min-h-11 items-center px-2 text-sm font-extrabold text-ink-soft">{t.routines.punchedToday}</span>
        ) : (
          <PillButton onClick={() => run(() => api.punchRoutine(routine.id))}>
            {t.routines.punch(ENERGY_GAIN.routinePunch)}
          </PillButton>
        )}
      </div>
    </li>
  );
}

function AddRoutine({ run, person }: { run: Dashboard["run"]; person?: string | undefined }) {
  const t = useT();
  const [text, setText] = useState("");
  // A routine is one person's own habit, so it always has an owner.
  const [owner, setOwner] = useSingleOwner(person);
  const [holes, setHoles] = useState(String(DEFAULT_PUNCHES_TO_COMPLETE));
  const count = Number(holes);
  const ready = text.trim() !== "" && Number.isInteger(count) && count >= MIN_PUNCHES_TO_COMPLETE && count <= MAX_PUNCHES_TO_COMPLETE;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    if (await run(() => api.addRoutine(text.trim(), count, owner))) setText("");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3">
      <input
        aria-label={t.routines.label}
        placeholder={t.routines.placeholder}
        value={text}
        maxLength={200}
        onChange={(e) => setText(e.target.value)}
        className={inputClass}
      />
      {person === undefined ? <OwnerPicker label={t.routines.whose} value={owner} onChange={setOwner} everyone={false} /> : null}
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          {t.routines.holes(MIN_PUNCHES_TO_COMPLETE, MAX_PUNCHES_TO_COMPLETE)}
          <input
            type="number"
            min={MIN_PUNCHES_TO_COMPLETE}
            max={MAX_PUNCHES_TO_COMPLETE}
            value={holes}
            onChange={(e) => setHoles(e.target.value)}
            className={inputClass}
          />
        </label>
        <PillButton type="submit" disabled={!ready}>
          <PlusIcon size={16} />
          {t.common.add}
        </PillButton>
      </div>
    </form>
  );
}

export function RoutinesPanel({ state, run, person }: { state: DayState; run: Dashboard["run"]; person?: string | undefined }) {
  const t = useT();
  const routines = state.routines.filter((r) => showsFor(r, person));
  return (
    <>
      {routines.length === 0 ? (
        <Empty>{person === undefined ? t.routines.empty : t.routines.emptyShort}</Empty>
      ) : null}
      <List>
        {routines.map((routine) => (
          <PunchCard key={routine.id} routine={routine} run={run} badge={person === undefined} />
        ))}
      </List>
      {person === undefined ? (
        <AddRoutine run={run} />
      ) : (
        <AddMore label={t.routines.addOne}>
          <AddRoutine run={run} person={person} />
        </AddMore>
      )}
    </>
  );
}
