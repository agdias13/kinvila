import { createContext, useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { Member } from "@kinvila/core";
import { drawingOf, type CharacterSheet } from "../characters.ts";
import { useT } from "../i18n/index.ts";
import { PeopleIcon } from "./icons.tsx";

/** The family and each member's repainted sheet, for anything that draws a face. */
export const PeopleContext = createContext<{ members: Member[]; sheets: Record<string, string> }>({ members: [], sheets: {} });

export function usePeople() {
  const { members, sheets } = useContext(PeopleContext);
  /** The people who can own a todo, a reminder or a routine: everyone but the pets. */
  const people = members.filter((m) => m.kind !== "pet");
  return { members, people, sheets };
}

/** A sheet's cell is 176 by 208; the head sits in the top of the first one. */
const CELL = { w: 176, h: 208 };

/** The head of a character, cut from the first picture of its sheet. `headY` is where the middle of the head is in that picture. */
export function SheetFace({ image, size, pet = false, headY = 70 }: { image: string; size: number; pet?: boolean; headY?: number | undefined }) {
  // Show a square of the cell around the head; pets are all head and body, so show more of them.
  const shown = pet ? 176 : 136;
  const scale = size / shown;
  const style: CSSProperties = {
    width: size,
    height: size,
    backgroundImage: `url(${image})`,
    backgroundSize: `${CELL.w * 3 * scale}px ${CELL.h * 3 * scale}px`,
    backgroundPosition: `${-((CELL.w - shown) / 2) * scale}px ${pet ? -22 * scale : -(headY - shown / 2) * scale}px`,
    backgroundRepeat: "no-repeat",
  };
  return <span aria-hidden="true" className="block shrink-0 rounded-full border-2 border-ink bg-sand" style={style} />;
}

/** One whole picture from a sheet: `row` is the direction (toward us, away, sideways) and `column` the step. */
export function SheetPicture({ image, row = 0, column = 0, height }: { image: string; row?: number; column?: number; height: number }) {
  const scale = height / CELL.h;
  const style: CSSProperties = {
    width: CELL.w * scale,
    height,
    backgroundImage: `url(${image})`,
    backgroundSize: `${CELL.w * 3 * scale}px ${CELL.h * 3 * scale}px`,
    backgroundPosition: `${-column * CELL.w * scale}px ${-row * height}px`,
    backgroundRepeat: "no-repeat",
  };
  return <span aria-hidden="true" className="block shrink-0" style={style} />;
}

export function Face({ member, size = 32 }: { member: Member; size?: number }) {
  const { sheets } = usePeople();
  const sheet: CharacterSheet = drawingOf(member).sheet;
  return <SheetFace image={sheets[member.id] ?? sheet.image} size={size} pet={member.kind === "pet"} headY={sheet.headY} />;
}

/** A small face next to something that belongs to one person. Shared things show nothing. */
export function OwnerBadge({ memberId }: { memberId?: string | undefined }) {
  const t = useT();
  const { members } = usePeople();
  const member = members.find((m) => m.id === memberId);
  if (!member) return null;
  return (
    <span title={member.name} className="shrink-0">
      <Face member={member} size={30} />
      <span className="sr-only">{t.common.belongsTo(member.name)}</span>
    </span>
  );
}

/**
 * Whose an item is, as a button: the owner's face, or the family icon for one that is everyone's. Tapping it opens
 * the people to choose from; choosing one gives the item to them. Draws nothing for a family without people.
 */
export function OwnerButton({ memberId, item, onChange }: { memberId?: string | undefined; item: string; onChange: (memberId: string | undefined) => void }) {
  const t = useT();
  const { people } = usePeople();
  // Where the list opens: under the button, or over it when there is no room below. It is drawn over everything
  // (fixed, in the page's body), so a panel that scrolls does not cut it.
  const [open, setOpen] = useState<{ top: number; right: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const toggle = () => {
    if (open || !button.current) return setOpen(null);
    const at = button.current.getBoundingClientRect();
    const height = 56 + people.length * 48;
    const below = at.bottom + 4 + height <= window.innerHeight;
    setOpen({ top: below ? at.bottom + 4 : Math.max(8, at.top - 4 - height), right: Math.max(8, window.innerWidth - at.right) });
  };
  // A tap anywhere else, Escape, or the page moving closes the list.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(null);
    };
    const moved = () => setOpen(null);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(null);
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape, true);
    window.addEventListener("resize", moved);
    document.addEventListener("scroll", moved, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", moved);
      document.removeEventListener("scroll", moved, true);
    };
  }, [open]);
  if (people.length === 0) return null;
  const owner = people.find((m) => m.id === memberId);
  const choose = (next: string | undefined) => {
    setOpen(null);
    if (next !== owner?.id) onChange(next);
  };
  const option = (selected: boolean) =>
    `flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-[12px] px-2 text-left text-sm font-extrabold ${selected ? "bg-gold" : "hover:bg-sand"}`;
  return (
    <div className="shrink-0">
      <button
        ref={button}
        type="button"
        aria-haspopup="true"
        aria-expanded={open !== null}
        aria-label={t.common.changeOwner(item, owner ? owner.name : t.common.everyone)}
        title={owner ? owner.name : t.common.everyone}
        onClick={toggle}
        className="flex size-11 cursor-pointer items-center justify-center rounded-full hover:bg-sand"
      >
        {owner ? (
          <Face member={owner} size={30} />
        ) : (
          <span aria-hidden="true" className="flex size-[30px] items-center justify-center rounded-full border-2 border-ink bg-cream text-ink">
            <PeopleIcon size={16} />
          </span>
        )}
      </button>
      {open ? createPortal(
        <div
          ref={list}
          role="radiogroup"
          aria-label={t.common.whose}
          style={{ top: open.top, right: open.right }}
          className="fixed z-[1000] flex w-48 flex-col gap-1 rounded-[16px] border-2 border-ink bg-cream p-1.5 shadow-[3px_3px_0_var(--color-ink)]"
        >
          <button type="button" role="radio" aria-checked={owner === undefined} onClick={() => choose(undefined)} className={option(owner === undefined)}>
            <span aria-hidden="true" className="flex size-[30px] shrink-0 items-center justify-center rounded-full border-2 border-ink bg-cream">
              <PeopleIcon size={16} />
            </span>
            {t.common.everyone}
          </button>
          {people.map((member) => (
            <button key={member.id} type="button" role="radio" aria-checked={owner?.id === member.id} onClick={() => choose(member.id)} className={option(owner?.id === member.id)}>
              <Face member={member} size={30} />
              {member.name}
            </button>
          ))}
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

/**
 * A row of faces to say whose a new item is: one person's or, unless
 * `everyone` is off, everyone's. Draws nothing for a family without people.
 */
export function OwnerPicker({
  label,
  value,
  onChange,
  everyone = true,
}: {
  label: string;
  value: string | undefined;
  onChange: (memberId: string | undefined) => void;
  /** Whether "everyone" is a choice. Off for things that are one person's by nature, such as a book. */
  everyone?: boolean;
}) {
  const t = useT();
  const { people } = usePeople();
  if (people.length === 0) return null;
  const choice = (selected: boolean) =>
    `flex min-h-11 cursor-pointer items-center gap-1 rounded-full border-2 border-ink py-1 pr-3 pl-1 text-sm font-extrabold ${
      selected ? "bg-gold" : "bg-cream hover:bg-sand"
    }`;
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-2">
      {everyone ? (
        <button type="button" role="radio" aria-checked={value === undefined} onClick={() => onChange(undefined)} className={`${choice(value === undefined)} pl-3`}>
          {t.common.everyone}
        </button>
      ) : null}
      {people.map((member) => (
        <button key={member.id} type="button" role="radio" aria-checked={value === member.id} onClick={() => onChange(member.id)} className={choice(value === member.id)}>
          <Face member={member} size={30} />
          {member.name}
        </button>
      ))}
    </div>
  );
}

/** Whether an item shows when looking at one person: theirs, or one shared by everyone. */
export function showsFor(item: { memberId?: string | undefined }, person: string | undefined): boolean {
  return person === undefined || item.memberId === undefined || item.memberId === person;
}

/**
 * The owner of a new item that always belongs to one person: starts with the
 * given person, or else the first in the family. Stays empty for a family
 * without people, where everything is shared.
 */
export function useSingleOwner(person?: string | undefined): [string | undefined, (memberId: string | undefined) => void] {
  const { people } = usePeople();
  const [picked, setPicked] = useState<string | undefined>(person);
  const owner = people.some((m) => m.id === picked) ? picked : people[0]?.id;
  return [owner, setPicked];
}
