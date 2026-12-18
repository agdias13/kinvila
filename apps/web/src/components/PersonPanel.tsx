import type { ReactNode } from "react";
import type { DayState, Member } from "@kinvila/core";
import type { Dashboard } from "../useDashboard.ts";
import { StarIcon } from "./icons.tsx";
import { BooksPanel } from "./BooksPanel.tsx";
import { Face } from "./People.tsx";
import { RemindersPanel } from "./RemindersPanel.tsx";
import { RoutinesPanel } from "./RoutinesPanel.tsx";
import { TodosPanel } from "./TodosPanel.tsx";
import { EnergyMark } from "./ui.tsx";
import { useT } from "../i18n/index.ts";

function Heading({ children }: { children: string }) {
  return <h3 className="m-0 mt-1 text-sm font-extrabold tracking-wide text-ink-soft uppercase">{children}</h3>;
}

/** One person's day: their energy and stars, and everything that is theirs or shared by everyone. */
/** `extra` is drawn under the person's energy: something the embedder adds, such as sending them a note. */
export function PersonPanel({ member, state, run, extra }: { member: Member; state: DayState; run: Dashboard["run"]; extra?: ReactNode }) {
  const t = useT();
  const status = state.people.find((p) => p.memberId === member.id);
  return (
    <>
      <div className="flex items-center gap-3 rounded-[14px] border-2 border-ink bg-sand px-3 py-2">
        <Face member={member} size={52} />
        {status ? (
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div
              role="progressbar"
              aria-label={t.person.energyOf(member.name)}
              aria-valuemin={0}
              aria-valuemax={state.energyMax}
              aria-valuenow={status.energy}
              className="h-3 overflow-hidden rounded-full border-2 border-ink bg-sand-deep"
            >
              <div className="h-full bg-leaf transition-[width] duration-500" style={{ width: `${(status.energy / state.energyMax) * 100}%` }} />
            </div>
            <span className="flex items-center gap-1 text-sm font-extrabold">
              <span className="flex items-center gap-0.5" title={t.status.energyOf(status.energy, state.energyMax)}>
                <EnergyMark size={16} />
                <span className="sr-only">{t.status.energy}</span>
                {t.status.outOf(status.energy, state.energyMax)}
              </span>
              <span className="ml-auto flex items-center gap-1">
                <span className="text-gold [&_svg]:stroke-ink">
                  <StarIcon />
                </span>
                {t.common.stars(status.stars)}
              </span>
            </span>
          </div>
        ) : (
          <span className="font-bold text-ink-soft">{member.kind === "pet" ? t.person.pet : t.person.doesNotEarn}</span>
        )}
      </div>
      {extra}
      {member.kind === "pet" ? null : (
        <>
          <Heading>{t.panels.todos}</Heading>
          <TodosPanel state={state} run={run} person={member.id} />
          <Heading>{t.panels.reminders}</Heading>
          <RemindersPanel state={state} run={run} person={member.id} />
          <Heading>{t.panels.routines}</Heading>
          <RoutinesPanel state={state} run={run} person={member.id} />
          <Heading>{t.panels.books}</Heading>
          <BooksPanel state={state} run={run} person={member.id} />
        </>
      )}
    </>
  );
}
