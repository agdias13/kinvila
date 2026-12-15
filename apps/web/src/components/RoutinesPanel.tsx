import type { DayState } from "@kinvila/core";
import { api } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { List } from "./Panel.tsx";
import { Checkbox } from "./TodosPanel.tsx";
import { AddLine, DeleteButton, Empty, Row, RowText } from "./ui.tsx";

export function RoutinesPanel({ state, run }: { state: DayState; run: Dashboard["run"] }) {
  return (
    <>
      {state.routines.length === 0 ? <Empty>No routines yet. Add something you do every day.</Empty> : null}
      <List>
        {state.routines.map((routine) => (
          <Row key={routine.id} done={routine.doneToday}>
            <Checkbox
              checked={routine.doneToday}
              label={routine.text}
              onChange={() => run(() => api.toggleRoutine(routine.id))}
            />
            <RowText done={routine.doneToday}>{routine.text}</RowText>
            <DeleteButton
              label={`Delete "${routine.text}"`}
              onClick={() => run(() => api.deleteRoutine(routine.id))}
            />
          </Row>
        ))}
      </List>
      <AddLine label="New routine" placeholder="Add a daily routine" onAdd={(text) => run(() => api.addRoutine(text))} />
    </>
  );
}
