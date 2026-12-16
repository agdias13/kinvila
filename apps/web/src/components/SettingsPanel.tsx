import { useEffect, useState, type FormEvent } from "react";
import {
  DAY_PHASES,
  WEATHER_CONDITIONS,
  type DayPhase,
  type Location,
  type PublicSettings,
  type SceneObject,
  type WeatherCondition,
} from "@kinvila/core";
import { api, type SettingsInput } from "../api.ts";
import { HAIR_COLORS, PEOPLE, SKIN_TONES, type TestLook } from "../characters.ts";
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { DeleteButton, Empty, inputClass, PillButton, Row, RowText } from "./ui.tsx";

export interface Preview {
  condition: WeatherCondition | "live";
  phase: DayPhase | "live";
  /** How many of the scene's unlockable objects to show (0 is the empty farm); `null` follows the real stars. */
  stage: number | null;
  /** How many frogs to show; `null` follows the real count. */
  frogs: number | null;
}

const CONDITION_LABEL: Record<WeatherCondition, string> = {
  clear: "Clear",
  "partly-cloudy": "Partly cloudy",
  cloudy: "Cloudy",
  fog: "Fog",
  drizzle: "Drizzle",
  rain: "Rain",
  snow: "Snow",
  thunderstorm: "Thunderstorm",
};
const PHASE_LABEL: Record<DayPhase, string> = { dawn: "Dawn", day: "Day", dusk: "Dusk", night: "Night" };

function Swatches({ label, colors, value, onPick }: { label: string; colors: string[]; value: string; onPick: (color: string) => void }) {
  return (
    <div className="flex items-center gap-2" role="radiogroup" aria-label={label}>
      <span className="w-10 text-sm font-extrabold text-ink-soft">{label}</span>
      {colors.map((color, i) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={color === value}
          aria-label={`${label} ${i + 1}`}
          onClick={() => onPick(color)}
          className={`size-9 cursor-pointer rounded-full border-[3px] border-ink ${color === value ? "outline-[3px] outline-offset-2 outline-ink" : ""}`}
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  );
}

function Heading({ children }: { children: string }) {
  return <h3 className="m-0 mt-1 text-sm font-extrabold tracking-wide text-ink-soft uppercase">{children}</h3>;
}

function toInput(settings: PublicSettings): SettingsInput {
  return {
    location: settings.location ?? null,
    temperatureUnit: settings.temperatureUnit,
    calendars: settings.calendars.map((c) => ({ id: c.id, name: c.name })),
  };
}

function PlaceSearch({ onPick }: { onPick: (place: Location) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Location[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);

  const search = async (e: FormEvent) => {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    setFailed(false);
    try {
      setResults(await api.places(query.trim()));
    } catch {
      setResults(null);
      setFailed(true);
    }
    setSearching(false);
  };

  return (
    <>
      <form onSubmit={search} className="flex gap-2">
        <input
          aria-label="City"
          placeholder="Search for your city"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={inputClass}
        />
        <PillButton type="submit" disabled={searching || query.trim().length < 2}>
          {searching ? "Searching…" : "Search"}
        </PillButton>
      </form>
      {failed ? <p className="m-0 text-sm font-bold text-berry">The place search could not be reached.</p> : null}
      {results?.length === 0 ? <p className="m-0 text-sm font-bold text-ink-soft">No place found with that name.</p> : null}
      {results && results.length > 0 ? (
        <List>
          {results.map((place) => (
            <li key={`${place.latitude},${place.longitude}`}>
              <button
                type="button"
                onClick={() => {
                  onPick(place);
                  setResults(null);
                  setQuery("");
                }}
                className="min-h-11 w-full cursor-pointer rounded-[12px] border-2 border-ink bg-sand px-3 py-2 text-left font-bold hover:bg-gold"
              >
                {place.name}
              </button>
            </li>
          ))}
        </List>
      ) : null}
    </>
  );
}

function AddCalendar({ onAdd }: { onAdd: (name: string, url: string) => Promise<boolean> }) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const ready = name.trim() !== "" && url.trim() !== "";
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    if (await onAdd(name.trim(), url.trim())) {
      setName("");
      setUrl("");
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3">
      <input aria-label="Calendar name" placeholder="Calendar name" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} className={inputClass} />
      <label className="flex flex-col text-sm font-extrabold text-ink-soft">
        Secret iCal address
        <input type="url" inputMode="url" autoComplete="off" value={url} maxLength={2000} onChange={(e) => setUrl(e.target.value)} className={inputClass} />
      </label>
      <p className="m-0 text-sm font-semibold text-ink-soft">
        In Google Calendar: Settings, pick the calendar, then "Secret address in iCal format". It stays on your server.
      </p>
      <PillButton type="submit" disabled={!ready}>
        <PlusIcon size={16} />
        Add calendar
      </PillButton>
    </form>
  );
}

export function SettingsPanel({
  run,
  preview,
  onPreview,
  onSaved,
  stages,
  maxFrogs,
  look,
  onLook,
}: {
  run: Dashboard["run"];
  preview: Preview;
  onPreview: (preview: Preview) => void;
  onSaved: () => void;
  /** The scene's unlockable objects, in the order they are earned. */
  stages: SceneObject[];
  maxFrogs: number;
  look: TestLook;
  onLook: (look: TestLook) => void;
}) {
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  useEffect(() => {
    api.settings().then(setSettings, () => undefined);
  }, []);

  if (!settings) return <Empty>Loading settings…</Empty>;

  const save = (change: (input: SettingsInput) => SettingsInput) =>
    run(async () => {
      setSettings(await api.saveSettings(change(toInput(settings))));
      onSaved();
    });

  return (
    <>
      <Heading>Weather</Heading>
      {settings.location ? (
        <List>
          <Row>
            <RowText meta="Used for weather, sunrise and sunset">{settings.location.name}</RowText>
            <DeleteButton label="Remove location" onClick={() => save((s) => ({ ...s, location: null }))} />
          </Row>
        </List>
      ) : (
        <PlaceSearch onPick={(place) => save((s) => ({ ...s, location: place }))} />
      )}
      <label className="flex flex-col text-sm font-extrabold text-ink-soft">
        Temperature
        <select
          value={settings.temperatureUnit}
          onChange={(e) => save((s) => ({ ...s, temperatureUnit: e.target.value as SettingsInput["temperatureUnit"] }))}
          className={inputClass}
        >
          <option value="celsius">Celsius (°C)</option>
          <option value="fahrenheit">Fahrenheit (°F)</option>
        </select>
      </label>

      <Heading>Calendars</Heading>
      {settings.calendars.length === 0 ? <Empty>No calendar connected yet.</Empty> : null}
      <List>
        {settings.calendars.map((calendar) => (
          <Row key={calendar.id}>
            <RowText meta={calendar.host}>{calendar.name}</RowText>
            <DeleteButton
              label={`Remove ${calendar.name}`}
              onClick={() => save((s) => ({ ...s, calendars: s.calendars.filter((c) => c.id !== calendar.id) }))}
            />
          </Row>
        ))}
      </List>
      <AddCalendar onAdd={(name, url) => save((s) => ({ ...s, calendars: [...s.calendars, { name, url }] }))} />

      <Heading>Preview the scene</Heading>
      <div className="flex gap-2">
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          Weather
          <select
            value={preview.condition}
            onChange={(e) => onPreview({ ...preview, condition: e.target.value as Preview["condition"] })}
            className={inputClass}
          >
            <option value="live">Live</option>
            {WEATHER_CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {CONDITION_LABEL[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          Time of day
          <select
            value={preview.phase}
            onChange={(e) => onPreview({ ...preview, phase: e.target.value as Preview["phase"] })}
            className={inputClass}
          >
            <option value="live">Live</option>
            {DAY_PHASES.map((p) => (
              <option key={p} value={p}>
                {PHASE_LABEL[p]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Heading>Character test</Heading>
      <div className="flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3">
        <p className="m-0 text-sm font-bold text-ink-soft">Changes one of the characters walking around the farm, to try the new style.</p>
        <label className="flex flex-col text-sm font-extrabold text-ink-soft">
          Person
          <select value={look.person} onChange={(e) => onLook({ ...look, person: e.target.value })} className={inputClass}>
            {PEOPLE.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
        <Swatches label="Skin" colors={SKIN_TONES} value={look.skin} onPick={(skin) => onLook({ ...look, skin })} />
        <Swatches label="Hair" colors={HAIR_COLORS} value={look.hair} onPick={(hair) => onLook({ ...look, hair })} />
      </div>
      <Heading>Demo</Heading>
      <div className="flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3">
        <p className="m-0 font-bold" role="status">
          Farm:{" "}
          {preview.stage === null
            ? "live"
            : preview.stage === 0
              ? "empty farm"
              : `stage ${preview.stage} of ${stages.length}, ${stages[preview.stage - 1]!.name.toLowerCase()}`}
        </p>
        <div className="flex flex-wrap gap-2">
          <PillButton
            disabled={preview.stage === stages.length}
            onClick={() => onPreview({ ...preview, stage: preview.stage === null ? 0 : preview.stage + 1 })}
          >
            {preview.stage === null ? "Start from empty" : "Next stage"}
          </PillButton>
          {preview.stage !== null && preview.stage > 0 ? (
            <PillButton onClick={() => onPreview({ ...preview, stage: preview.stage! - 1 })}>Back</PillButton>
          ) : null}
        </div>
        <p className="m-0 mt-1 font-bold" role="status">
          Frogs: {preview.frogs === null ? "live" : preview.frogs}
        </p>
        <div className="flex flex-wrap gap-2">
          <PillButton
            disabled={preview.frogs !== null && preview.frogs >= maxFrogs}
            onClick={() => onPreview({ ...preview, frogs: preview.frogs === null ? 1 : Math.min(maxFrogs, preview.frogs + 1) })}
          >
            {preview.frogs === null ? "Start with 1 frog" : "Add a frog"}
          </PillButton>
          {preview.frogs !== null && preview.frogs > 0 ? (
            <PillButton onClick={() => onPreview({ ...preview, frogs: preview.frogs! - 1 })}>Remove one</PillButton>
          ) : null}
        </div>
        {preview.stage !== null || preview.frogs !== null ? (
          <PillButton onClick={() => onPreview({ ...preview, stage: null, frogs: null })}>Back to live</PillButton>
        ) : null}
      </div>
      <p className="m-0 text-sm font-semibold text-ink-soft">
        Previews and the demo only change what you see now. Nothing is saved, and it all goes back to live when you reload.
      </p>
    </>
  );
}
