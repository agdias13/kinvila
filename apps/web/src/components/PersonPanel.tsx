import type { DayState, Member } from "@kinvila/core";
import type { Dashboard } from "../useDashboard.ts";
import { StarIcon } from "./icons.tsx";
import { Face } from "./People.tsx";
import { RemindersPanel } from "./RemindersPanel.tsx";
import { RoutinesPanel } from "./RoutinesPanel.tsx";
import { TodosPanel } from "./TodosPanel.tsx";

function Heading({ children }: { children: string }) {
  return <h3 className="m-0 mt-1 text-sm font-extrabold tracking-wide text-ink-soft uppercase">{children}</h3>;
}

/** One person's day: their energy and stars, and everything that is theirs or shared by everyone. */
export function PersonPanel({ member, state, run }: { member: Member; state: DayState; run: Dashboard["run"] }) {
  const status = state.people.find((p) => p.memberId === member.id);
  return (
    <>
      <div className="flex items-center gap-3 rounded-[14px] border-2 border-ink bg-sand px-3 py-2">
        <Face member={member} size={52} />
        {status ? (
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div
              role="progressbar"
              aria-label={`${member.name}'s energy`}
              aria-valuemin={0}
              aria-valuemax={state.energyMax}
              aria-valuenow={status.energy}
              className="h-3 overflow-hidden rounded-full border-2 border-ink bg-sand-deep"
            >
              <div className="h-full bg-leaf transition-[width] duration-500" style={{ width: `${(status.energy / state.energyMax) * 100}%` }} />
            </div>
            <span className="flex items-center gap-1 text-sm font-extrabold">
              Energy {status.energy} of {state.energyMax}
              <span className="ml-auto flex items-center gap-1">
                <span className="text-gold [&_svg]:stroke-ink">
                  <StarIcon />
                </span>
                {status.stars} {status.stars === 1 ? "star" : "stars"}
              </span>
            </span>
          </div>
        ) : (
          <span className="font-bold text-ink-soft">{member.kind === "pet" ? "Keeps the family company." : "Does not earn stars."}</span>
        )}
      </div>
      {member.kind === "pet" ? null : (
        <>
          <Heading>Todos</Heading>
          <TodosPanel state={state} run={run} person={member.id} />
          <Heading>Reminders</Heading>
          <RemindersPanel state={state} run={run} person={member.id} />
          <Heading>Routines</Heading>
          <RoutinesPanel state={state} run={run} person={member.id} />
        </>
      )}
    </>
  );
}
