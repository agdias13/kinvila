import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  DEFAULT_PUNCHES_TO_COMPLETE,
  ENERGY_GAIN,
  MAX_PUNCHES_TO_COMPLETE,
  MIN_PUNCHES_TO_COMPLETE,
  type DayState,
} from "@kinvila/core";
import { api } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { OwnerBadge, OwnerPicker, showsFor, useSingleOwner } from "./People.tsx";
import { EnergyGain, EnergyMark, AddMore, EditBox, EditButton, Empty, inputClass, PillButton, useOneAtATime } from "./ui.tsx";
import { useT } from "../i18n/index.ts";

type RoutineCard = DayState["routines"][number];

/** One routine as a punch card: a hole for each time it was done. */
function PunchCard({ routine, run, badge, onEdit }: { routine: RoutineCard; run: Dashboard["run"]; badge: boolean; onEdit: () => void }) {
  const t = useT();
  // What was just tapped shows at once, before the server answers: the hole is punched (or mended) right away.
  const [tapped, setTapped] = useState<"punch" | "undo" | null>(null);
  // The hole just punched, for its little bounce.
  const [fresh, setFresh] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const punches = Math.min(routine.punchesToComplete, Math.max(0, routine.punches + (tapped === "punch" ? 1 : tapped === "undo" ? -1 : 0)));
  const punchedToday = tapped === null ? routine.punchedToday : tapped === "punch";
  const act = (kind: "punch" | "undo", change: () => Promise<unknown>) => {
    if (tapped) return;
    setTapped(kind);
    clearTimeout(timer.current);
    if (kind === "punch") {
      setFresh(routine.punches);
      timer.current = setTimeout(() => setFresh(null), 700);
    } else {
      setFresh(null);
    }
    // Once the server has answered, the card shows what it says (also when it said no).
    void run(change).then(() => setTapped(null));
  };

  const holes = Array.from({ length: routine.punchesToComplete }, (_, i) => i < punches);
  // Today's punch can be undone unless it just completed a card.
  const canUndo = punchedToday && punches > 0 && tapped !== "punch";
  // The holes already say how far the card is, and the cards done sit beside the star: only the run of days is spelled out.
  const streak = routine.streak > 1 ? t.routines.streak(routine.streak) : "";

  return (
    <li className="flex flex-col gap-2 rounded-[14px] border-2 border-dashed border-ink bg-sand px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 font-bold break-words">{routine.text}</span>
        {badge ? <OwnerBadge memberId={routine.memberId} /> : null}
        <EditButton label={t.common.editWhat(routine.text)} onClick={onEdit} />
      </div>
      <div
        role="img"
        aria-label={[
          t.routines.holesPunched(punches, routine.punchesToComplete),
          routine.cardsCompleted > 0 ? t.routines.cardsDone(routine.cardsCompleted) : "",
        ]
          .filter(Boolean)
          .join(", ")}
        className="flex items-center gap-2"
      >
        {/* The holes wrap among themselves on a long card; the star the card earns stays beside them. */}
        {/* Up to a dozen holes share one line, shrinking a little if the card is narrow; more than that wrap. */}
        <span className={`flex min-w-0 flex-1 items-center gap-1.5 ${holes.length > 12 ? "flex-wrap" : ""}`}>
        {holes.map((punched, i) => (
          <span
            key={i}
            className={`aspect-square rounded-full border-2 ${holes.length > 12 ? "w-5" : "w-5 max-w-5 min-w-0 flex-1 basis-0"} ${
              punched ? "border-ink bg-ink shadow-[inset_0_2px_0_rgba(0,0,0,0.45)]" : "border-ink/45 bg-cream"
            } ${punched && fresh === i ? "punch-new" : ""}`}
          />
        ))}
        </span>
        <span
          className="flex shrink-0 items-center gap-0.5"
          title={routine.cardsCompleted > 0 ? t.routines.cardsDone(routine.cardsCompleted) : t.routines.fullCard}
        >
          <EnergyMark size={20} />
          {routine.cardsCompleted > 0 ? (
            <span data-cards-done className="text-sm font-extrabold text-ink-soft">
              {routine.cardsCompleted}×
            </span>
          ) : null}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 text-sm font-bold text-ink-soft">{streak}</span>
        {canUndo ? <PillButton onClick={() => act("undo", () => api.unpunchRoutine(routine.id))}>{t.common.undo}</PillButton> : null}
        {punchedToday ? (
          <span className="flex min-h-11 items-center px-2 text-sm font-extrabold text-ink-soft">{t.routines.punchedToday}</span>
        ) : (
          <PillButton onClick={() => act("punch", () => api.punchRoutine(routine.id))}>
            {t.routines.punch} <EnergyGain amount={ENERGY_GAIN.routinePunch} />
          </PillButton>
        )}
      </div>
    </li>
  );
}

/** A routine opened for changes: its words and how many holes its card has; or removing it. */
function EditRoutine({ routine, run, onClose }: { routine: RoutineCard; run: Dashboard["run"]; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState(routine.text);
  const [holes, setHoles] = useState(String(routine.punchesToComplete));
  // Never as few holes as are already punched on this card.
  const fewest = Math.max(MIN_PUNCHES_TO_COMPLETE, routine.punches + 1);
  const count = Number(holes);
  const canSave = text.trim() !== "" && Number.isInteger(count) && count >= fewest && count <= MAX_PUNCHES_TO_COMPLETE;
  return (
    <EditBox
      canSave={canSave}
      onClose={onClose}
      onSave={() => run(() => api.editRoutine(routine.id, { text: text.trim(), punchesToComplete: count }))}
      onDelete={() => run(() => api.deleteRoutine(routine.id))}
    >
      <input aria-label={t.routines.label} value={text} maxLength={200} autoFocus onChange={(e) => setText(e.target.value)} className={inputClass} />
      <label className="flex flex-col text-sm font-extrabold text-ink-soft">
        {t.routines.holes(fewest, MAX_PUNCHES_TO_COMPLETE)}
        <input type="number" min={fewest} max={MAX_PUNCHES_TO_COMPLETE} value={holes} onChange={(e) => setHoles(e.target.value)} className={inputClass} />
      </label>
    </EditBox>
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

  const [busy, once] = useOneAtATime();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    void once(async () => {
      if (await run(() => api.addRoutine(text.trim(), count, owner))) setText("");
    });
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
        <PillButton type="submit" disabled={!ready || busy}>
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
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <>
      {routines.length === 0 ? (
        <Empty>{person === undefined ? t.routines.empty : t.routines.emptyShort}</Empty>
      ) : null}
      <List>
        {routines.map((routine) => (
          editing === routine.id ? (
            <EditRoutine key={routine.id} routine={routine} run={run} onClose={() => setEditing(null)} />
          ) : (
            <PunchCard key={routine.id} routine={routine} run={run} badge={person === undefined} onEdit={() => setEditing(routine.id)} />
          )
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
