import { useState } from "react";
import type { DayState } from "@kinvila/core";
import type { Dashboard } from "../useDashboard.ts";
import { BooksPanel } from "./BooksPanel.tsx";
import { OwnerPicker, usePeople } from "./People.tsx";
import { RoutinesPanel } from "./RoutinesPanel.tsx";
import { PillButton } from "./ui.tsx";
import { useT } from "../i18n/index.ts";

/**
 * Routines or books, which always belong to one person: at first the one on the menu. Looking at someone else's
 * leaves the menu as it is, unless asked to keep that person there.
 */
export function OwnPanel({
  which,
  menuPerson,
  onKeep,
  state,
  run,
}: {
  which: "routines" | "books";
  menuPerson: string | undefined;
  onKeep: (memberId: string) => void;
  state: DayState;
  run: Dashboard["run"];
}) {
  const t = useT();
  const { people } = usePeople();
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const person = people.find((p) => p.id === picked) ?? people.find((p) => p.id === menuPerson);
  const List = which === "routines" ? RoutinesPanel : BooksPanel;
  return (
    <>
      {people.length > 1 ? (
        <OwnerPicker label={which === "routines" ? t.routines.whose : t.books.whose} value={person?.id} onChange={setPicked} everyone={false} />
      ) : null}
      {/* Starts afresh for each person, so nothing half written for one ends up with another. */}
      <List key={person?.id ?? ""} state={state} run={run} person={person?.id} />
      {person && person.id !== menuPerson ? <PillButton onClick={() => onKeep(person.id)}>{t.own.keep(person.name)}</PillButton> : null}
    </>
  );
}
