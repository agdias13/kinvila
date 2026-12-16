import { useState } from "react";
import type { DayState } from "@kinvila/core";
import { api } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { CheckIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { OwnerBadge, OwnerPicker, showsFor } from "./People.tsx";
import { AddLine, DeleteButton, Empty, Row, RowText } from "./ui.tsx";

export function Checkbox({ checked, label, onChange }: { checked: boolean; label: string; onChange: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border-2 border-ink ${
        checked ? "bg-leaf text-white" : "bg-white text-transparent hover:text-ink/30"
      }`}
    >
      <CheckIcon size={20} />
    </button>
  );
}

/** `person` shows one person's todos (and the shared ones) and adds new ones for them. */
export function TodosPanel({ state, run, person }: { state: DayState; run: Dashboard["run"]; person?: string | undefined }) {
  const [owner, setOwner] = useState<string | undefined>(person);
  const todos = state.todos.filter((t) => showsFor(t, person));
  return (
    <>
      {todos.length === 0 ? <Empty>Nothing on the list for today.</Empty> : null}
      <List>
        {todos.map((todo) => (
          <Row key={todo.id} done={todo.done}>
            <Checkbox
              checked={todo.done}
              label={todo.text}
              onChange={() => run(() => api.setTodoDone(todo.id, !todo.done))}
            />
            <RowText done={todo.done}>{todo.text}</RowText>
            <OwnerBadge memberId={todo.memberId} />
            <DeleteButton label={`Delete "${todo.text}"`} onClick={() => run(() => api.deleteTodo(todo.id))} />
          </Row>
        ))}
      </List>
      {person === undefined ? <OwnerPicker label="Whose todo" value={owner} onChange={setOwner} /> : null}
      <AddLine label="New todo" placeholder="Add a todo for today" onAdd={(text) => run(() => api.addTodo(text, owner))} />
    </>
  );
}
