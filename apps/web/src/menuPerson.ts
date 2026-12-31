import { useState } from "react";

/**
 * Whose face is on the menu of this device: whoever is looking, unless someone else was chosen here, as on a
 * screen in the living room.
 */
const KEY = "kinvila.menuPerson";

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** `viewer` is the person looking, when that is known. Someone chosen who is no longer in the family does not count. */
export function menuPersonOf(people: readonly { id: string }[], chosen: string | null, viewer: string | undefined): string | undefined {
  const here = (id: string | null | undefined) => people.find((p) => p.id === id)?.id;
  return here(chosen) ?? here(viewer) ?? people[0]?.id;
}

export function useMenuPerson(people: readonly { id: string }[], viewer: string | undefined): [string | undefined, (id: string) => void] {
  const [chosen, setChosen] = useState(read);
  const choose = (id: string) => {
    // Back to the person looking is no choice at all: the menu goes on following who that is.
    const next = id === viewer ? null : id;
    setChosen(next);
    try {
      if (next === null) window.localStorage.removeItem(KEY);
      else window.localStorage.setItem(KEY, next);
    } catch {
      // Nothing to keep it in: it holds until the page is closed.
    }
  };
  return [menuPersonOf(people, chosen, viewer), choose];
}
