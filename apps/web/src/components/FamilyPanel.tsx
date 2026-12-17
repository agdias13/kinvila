import { useState, type FormEvent, Fragment, type ReactNode } from "react";
import type { DayState, Member } from "@kinvila/core";
import { api } from "../api.ts";
import { DEFAULT_LOOK, HAIR_COLORS, PEOPLE, PETS, SKIN_TONES, usePaintedSheets, type Look } from "../characters.ts";
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { Face, SheetFace, SheetPicture } from "./People.tsx";
import { DeleteButton, inputClass, PillButton, Row, RowText } from "./ui.tsx";
import { useT } from "../i18n/index.ts";

function Swatches({ label, colors, value, onPick }: { label: string; colors: string[]; value: string; onPick: (color: string) => void }) {
  const t = useT();
  return (
    <div className="flex items-center gap-2" role="radiogroup" aria-label={label}>
      <span className="w-10 text-sm font-extrabold text-ink-soft">{label}</span>
      {colors.map((color, i) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={color === value}
          aria-label={t.family.swatch(label, i + 1)}
          onClick={() => onPick(color)}
          className={`size-9 cursor-pointer rounded-full border-[3px] border-ink ${color === value ? "outline-[3px] outline-offset-2 outline-ink" : ""}`}
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  );
}

type Draft = { id: string | null; name: string; pet: boolean; character: string; look: Look; earnsStars: boolean };

const newPerson = (): Draft => ({ id: null, name: "", pet: false, character: PEOPLE[0]!.id, look: DEFAULT_LOOK, earnsStars: true });
const newPet = (): Draft => ({ id: null, name: "", pet: true, character: PETS[0]!.id, look: DEFAULT_LOOK, earnsStars: false });
const draftOf = (m: Member): Draft => ({
  id: m.id,
  name: m.name,
  pet: m.kind === "pet",
  character: m.character ?? (m.kind === "pet" ? PETS[0]!.id : PEOPLE[0]!.id),
  look: m.look ?? DEFAULT_LOOK,
  earnsStars: m.earnsStars === true,
});

/** The form for one family member: a name, a character to pick and, for people, their colors. */
function MemberForm({ draft, onChange, onSave, onCancel }: { draft: Draft; onChange: (draft: Draft) => void; onSave: () => void; onCancel: () => void }) {
  const t = useT();
  // Every person is previewed in the colors being chosen.
  const previews = usePaintedSheets(draft.pet ? [] : PEOPLE.map((p) => ({ key: p.id, sheet: p.sheet, look: draft.look })));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.name.trim()) onSave();
  };
  // The chosen character in full: from the front, large, and from the side and the back.
  const chosen = draft.pet
    ? (PETS.find((p) => p.id === draft.character) ?? PETS[0]!).sheet.image
    : (previews[draft.character] ?? (PEOPLE.find((p) => p.id === draft.character) ?? PEOPLE[0]!).sheet.image);
  const chosenName = (draft.pet ? t.family.pets[draft.character] : t.family.people[draft.character]) ?? "";
  const pick = (selected: boolean) =>
    `flex cursor-pointer flex-col items-center rounded-[14px] border-2 p-1 ${selected ? "border-ink bg-gold" : "border-transparent hover:bg-sand"}`;

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-[14px] border-2 border-ink/40 p-3">
      <input
        aria-label={t.family.name}
        placeholder={draft.pet ? t.family.petName : t.family.name}
        value={draft.name}
        maxLength={40}
        autoFocus
        onChange={(e) => onChange({ ...draft, name: e.target.value })}
        className={inputClass}
      />
      <div role="img" aria-label={chosenName} className="flex items-end justify-center gap-2 rounded-[14px] border-2 border-ink bg-grass/40 px-2 pt-2 pb-1">
        <SheetPicture image={chosen} row={2} height={96} />
        <SheetPicture image={chosen} row={0} height={150} />
        <SheetPicture image={chosen} row={1} height={96} />
      </div>
      <div role="radiogroup" aria-label={t.family.character} className="grid grid-cols-4 gap-1">
        {draft.pet
          ? PETS.map((pet) => (
              <button key={pet.id} type="button" role="radio" aria-checked={draft.character === pet.id} aria-label={t.family.pets[pet.id] ?? pet.name} title={t.family.pets[pet.id] ?? pet.name} onClick={() => onChange({ ...draft, character: pet.id })} className={pick(draft.character === pet.id)}>
                <SheetFace image={pet.sheet.image} size={58} pet />
              </button>
            ))
          : PEOPLE.map((person) => (
              <button key={person.id} type="button" role="radio" aria-checked={draft.character === person.id} aria-label={t.family.people[person.id] ?? person.name} title={t.family.people[person.id] ?? person.name} onClick={() => onChange({ ...draft, character: person.id })} className={pick(draft.character === person.id)}>
                <SheetFace image={previews[person.id] ?? person.sheet.image} size={58} headY={person.sheet.headY} />
              </button>
            ))}
      </div>
      {draft.pet ? (
        <p className="m-0 text-sm font-bold text-ink-soft">{t.family.petNote}</p>
      ) : (
        <>
          <Swatches label={t.family.skin} colors={SKIN_TONES} value={draft.look.skin} onPick={(skin) => onChange({ ...draft, look: { ...draft.look, skin } })} />
          <Swatches label={t.family.hair} colors={HAIR_COLORS} value={draft.look.hair} onPick={(hair) => onChange({ ...draft, look: { ...draft.look, hair } })} />
          <label className="flex cursor-pointer items-start gap-2 text-sm font-bold">
            <input type="checkbox" checked={draft.earnsStars} onChange={(e) => onChange({ ...draft, earnsStars: e.target.checked })} className="mt-0.5 size-5 accent-leaf" />
            <span>
              {t.family.earnsStars}
              <span className="block font-semibold text-ink-soft">{t.family.earnsStarsHint}</span>
            </span>
          </label>
        </>
      )}
      <div className="flex gap-2">
        <PillButton type="submit" disabled={!draft.name.trim()}>
          {t.common.save}
        </PillButton>
        <PillButton onClick={onCancel}>{t.common.cancel}</PillButton>
      </div>
    </form>
  );
}

/** Who lives on the farm: the family adds its people and pets here, and can change them any time. */
export function FamilyPanel({
  state,
  run,
  memberExtra,
}: {
  state: DayState;
  run: Dashboard["run"];
  /** Drawn under each member, for whoever wraps the dashboard to say more about them. */
  memberExtra?: ((member: Member) => ReactNode) | undefined;
}) {
  const t = useT();
  const [draft, setDraft] = useState<Draft | null>(null);
  const members = state.members;

  const save = async () => {
    if (!draft) return;
    const person = PEOPLE.find((p) => p.id === draft.character);
    const member: Member = draft.pet
      ? { id: draft.id ?? crypto.randomUUID(), name: draft.name.trim(), kind: "pet", character: draft.character }
      : { id: draft.id ?? crypto.randomUUID(), name: draft.name.trim(), kind: person?.child ? "child" : "adult", character: draft.character, look: draft.look, earnsStars: draft.earnsStars };
    const next = draft.id ? members.map((m) => (m.id === draft.id ? member : m)) : [...members, member];
    if (await run(() => api.saveMembers(next))) setDraft(null);
  };

  return (
    <>
      {members.length === 0 && !draft ? (
        <p className="m-0 rounded-[14px] border-2 border-dashed border-ink/50 px-3 py-4 text-center font-bold text-ink-soft">
          {t.family.welcome}
        </p>
      ) : null}
      <List>
        {members.map((member) =>
          draft?.id === member.id ? null : (
            <Fragment key={member.id}>
              <Row>
                <Face member={member} size={40} />
                <RowText meta={member.kind === "pet" ? t.family.pet : member.earnsStars ? t.family.earns : t.family.doesNotEarn}>{member.name}</RowText>
                <PillButton onClick={() => setDraft(draftOf(member))}>{t.common.edit}</PillButton>
                <DeleteButton label={t.family.remove(member.name)} onClick={() => run(() => api.saveMembers(members.filter((m) => m.id !== member.id)))} />
              </Row>
              {/* Tucked under the row it belongs to; takes no room when there is nothing to say. */}
              {memberExtra ? <li className="-mt-1 pl-4 empty:hidden">{memberExtra(member)}</li> : null}
            </Fragment>
          ),
        )}
      </List>
      {draft ? (
        <MemberForm draft={draft} onChange={setDraft} onSave={save} onCancel={() => setDraft(null)} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <PillButton onClick={() => setDraft(newPerson())}>
            <PlusIcon size={16} />
            {t.family.addPerson}
          </PillButton>
          <PillButton onClick={() => setDraft(newPet())}>
            <PlusIcon size={16} />
            {t.family.addPet}
          </PillButton>
        </div>
      )}
    </>
  );
}
