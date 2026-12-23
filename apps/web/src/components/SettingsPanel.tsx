import { useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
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
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { DeleteButton, Empty, inputClass, PillButton, useOneAtATime, Row, RowText } from "./ui.tsx";
import { chooseStartPanel, useStartPanel } from "../startPanel.ts";
import { chooseEffects, useEffectsChoice, useLightEffects, type EffectsChoice } from "../effects.ts";
import { LANGUAGES, StringsContext, useT, type Language } from "../i18n/index.ts";

export interface Preview {
  condition: WeatherCondition | "live";
  phase: DayPhase | "live";
  /** How many of the scene's unlockable objects to show (0 is the empty farm); `null` follows the real stars. */
  stage: number | null;
  /** How many frogs to show; `null` follows the real count. */
  frogs: number | null;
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
  const t = useT();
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
          aria-label={t.settings.city}
          placeholder={t.settings.cityPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={inputClass}
        />
        <PillButton type="submit" disabled={searching || query.trim().length < 2}>
          {searching ? t.settings.searching : t.settings.search}
        </PillButton>
      </form>
      {failed ? <p className="m-0 text-sm font-bold text-berry">{t.settings.searchFailed}</p> : null}
      {results?.length === 0 ? <p className="m-0 text-sm font-bold text-ink-soft">{t.settings.noPlace}</p> : null}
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
  const t = useT();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const ready = name.trim() !== "" && url.trim() !== "";
  const [busy, once] = useOneAtATime();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    void once(async () => {
      if (await onAdd(name.trim(), url.trim())) {
        setName("");
        setUrl("");
      }
    });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3">
      <input aria-label={t.settings.calendarName} placeholder={t.settings.calendarName} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} className={inputClass} />
      <label className="flex flex-col text-sm font-extrabold text-ink-soft">
        {t.settings.icalAddress}
        <input type="url" inputMode="url" autoComplete="off" value={url} maxLength={2000} onChange={(e) => setUrl(e.target.value)} className={inputClass} />
      </label>
      <p className="m-0 text-sm font-semibold text-ink-soft">
        {t.settings.icalHelp}
      </p>
      <PillButton type="submit" disabled={!ready || busy}>
        <PlusIcon size={16} />
        {t.settings.addCalendar}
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
  extra,
  lead,
  startChoices = [],
  known = null,
  onRestartFarm,
  onStarDemo,
  onTutorial,
}: {
  /** Shows the first-time tutorial again. */
  onTutorial?: (() => void) | undefined;
  /** Plays the arrival of a star over everyone's head, for whoever is developing. */
  onStarDemo?: (() => void) | undefined;
  run: Dashboard["run"];
  preview: Preview;
  onPreview: (preview: Preview) => void;
  onSaved: () => void;
  /** The scene's unlockable objects, in the order they are earned. */
  stages: SceneObject[];
  maxFrogs: number;
  /** Drawn after everything else. */
  extra?: ReactNode;
  /** Drawn before everything else. */
  lead?: ReactNode;
  /** The panels a wide screen can start with already open. */
  startChoices?: { id: string; label: string }[];
  /** The settings as the dashboard last read them, so the panel opens showing them instead of waiting. */
  known?: PublicSettings | null;
  /** Given once the farm is complete and the family stayed on it: opens the question of starting over. */
  onRestartFarm?: (() => void) | undefined;
}) {
  const { t, language, setLanguage } = useContext(StringsContext);
  const effects = useEffectsChoice();
  const startPanel = useStartPanel();
  const lightNow = useLightEffects();
  const [settings, setSettings] = useState<PublicSettings | null>(known);
  // Asked again all the same: another screen may have changed them since.
  useEffect(() => {
    api.settings().then(setSettings, () => undefined);
  }, []);

  if (!settings) return <Empty>{t.settings.loading}</Empty>;

  const save = (change: (input: SettingsInput) => SettingsInput) =>
    run(async () => {
      setSettings(await api.saveSettings(change(toInput(settings))));
      onSaved();
    });

  return (
    <>
      {lead}
      <label className="flex flex-col text-sm font-extrabold text-ink-soft">
        {t.settings.language}
        <select value={language} onChange={(e) => setLanguage(e.target.value as Language)} className={inputClass}>
          {(Object.keys(LANGUAGES) as Language[]).map((key) => (
            <option key={key} value={key}>
              {LANGUAGES[key].languageName}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col text-sm font-extrabold text-ink-soft">
        {t.settings.effects}
        <select value={effects} onChange={(e) => chooseEffects(e.target.value as EffectsChoice)} className={inputClass}>
          <option value="auto">{t.settings.effectsAuto(lightNow)}</option>
          <option value="full">{t.settings.effectsFull}</option>
          <option value="light">{t.settings.effectsLight}</option>
        </select>
        <span className="mt-1 font-semibold">{t.settings.effectsHint}</span>
      </label>

      {startChoices.length > 0 ? (
        // Only on a screen wide enough for a panel beside the scene: on a phone it would cover it.
        <label className="hidden flex-col text-sm font-extrabold text-ink-soft md:flex">
          {t.settings.startPanel}
          <select value={startPanel ?? ""} onChange={(e) => chooseStartPanel(e.target.value === "" ? null : e.target.value)} className={inputClass}>
            <option value="">{t.settings.startPanelNone}</option>
            {startChoices.map((panel) => (
              <option key={panel.id} value={panel.id}>
                {panel.label}
              </option>
            ))}
          </select>
          <span className="mt-1 font-semibold">{t.settings.startPanelHint}</span>
        </label>
      ) : null}

      <Heading>{t.settings.weather}</Heading>
      {settings.location ? (
        <List>
          <Row>
            <RowText meta={t.settings.locationUse}>{settings.location.name}</RowText>
            <DeleteButton label={t.settings.removeLocation} onClick={() => save((s) => ({ ...s, location: null }))} />
          </Row>
        </List>
      ) : (
        <PlaceSearch onPick={(place) => save((s) => ({ ...s, location: place }))} />
      )}
      <label className="flex flex-col text-sm font-extrabold text-ink-soft">
        {t.settings.temperature}
        <select
          value={settings.temperatureUnit}
          onChange={(e) => save((s) => ({ ...s, temperatureUnit: e.target.value as SettingsInput["temperatureUnit"] }))}
          className={inputClass}
        >
          <option value="celsius">{t.settings.celsius}</option>
          <option value="fahrenheit">{t.settings.fahrenheit}</option>
        </select>
      </label>

      <Heading>{t.settings.calendars}</Heading>
      {settings.calendars.length === 0 ? <Empty>{t.settings.noCalendar}</Empty> : null}
      <List>
        {settings.calendars.map((calendar) => (
          <Row key={calendar.id}>
            <RowText meta={calendar.host}>{calendar.name}</RowText>
            <DeleteButton
              label={t.settings.removeCalendar(calendar.name)}
              onClick={() => save((s) => ({ ...s, calendars: s.calendars.filter((c) => c.id !== calendar.id) }))}
            />
          </Row>
        ))}
      </List>
      <AddCalendar onAdd={(name, url) => save((s) => ({ ...s, calendars: [...s.calendars, { name, url }] }))} />

      <Heading>{t.settings.preview}</Heading>
      <div className="flex gap-2">
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          {t.settings.weather}
          <select
            value={preview.condition}
            onChange={(e) => onPreview({ ...preview, condition: e.target.value as Preview["condition"] })}
            className={inputClass}
          >
            <option value="live">{t.settings.live}</option>
            {WEATHER_CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {t.weather[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          {t.settings.timeOfDay}
          <select
            value={preview.phase}
            onChange={(e) => onPreview({ ...preview, phase: e.target.value as Preview["phase"] })}
            className={inputClass}
          >
            <option value="live">{t.settings.live}</option>
            {DAY_PHASES.map((p) => (
              <option key={p} value={p}>
                {t.phases[p]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {onTutorial ? (
        <>
          <Heading>{t.tutorial.replayTitle}</Heading>
          <PillButton onClick={onTutorial}>{t.tutorial.replay}</PillButton>
        </>
      ) : null}
      {onRestartFarm ? (
        <>
          <Heading>{t.farmDone.settingsTitle}</Heading>
          <div className="flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3">
            <p className="m-0 text-sm font-bold text-ink-soft">{t.farmDone.settingsHint}</p>
            <PillButton onClick={onRestartFarm}>{t.farmDone.restart}</PillButton>
          </div>
        </>
      ) : null}
      {/* Stepping through the farm's stages would spoil the surprise of earning them, so it is only there while developing. */}
      {import.meta.env.DEV ? (
        <>
          <Heading>{t.settings.demo}</Heading>
          <div className="flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3">
            <p className="m-0 font-bold" role="status">
              {t.settings.farm}:{" "}
              {preview.stage === null
                ? t.settings.farmLive
                : preview.stage === 0
                  ? t.settings.farmEmpty
                  : t.settings.farmStage(preview.stage, stages.length, t.scene.objects[stages[preview.stage - 1]!.id] ?? stages[preview.stage - 1]!.name)}
            </p>
            <div className="flex flex-wrap gap-2">
              <PillButton
                disabled={preview.stage === stages.length}
                onClick={() => onPreview({ ...preview, stage: preview.stage === null ? 0 : preview.stage + 1 })}
              >
                {preview.stage === null ? t.settings.startEmpty : t.settings.nextStage}
              </PillButton>
              {preview.stage !== null && preview.stage > 0 ? (
                <PillButton onClick={() => onPreview({ ...preview, stage: preview.stage! - 1 })}>{t.common.back}</PillButton>
              ) : null}
            </div>
            <p className="m-0 mt-1 font-bold" role="status">
              {t.settings.frogs}: {preview.frogs === null ? t.settings.farmLive : preview.frogs}
            </p>
            <div className="flex flex-wrap gap-2">
              <PillButton
                disabled={preview.frogs !== null && preview.frogs >= maxFrogs}
                onClick={() => onPreview({ ...preview, frogs: preview.frogs === null ? 1 : Math.min(maxFrogs, preview.frogs + 1) })}
              >
                {preview.frogs === null ? t.settings.startFrog : t.settings.addFrog}
              </PillButton>
              {preview.frogs !== null && preview.frogs > 0 ? (
                <PillButton onClick={() => onPreview({ ...preview, frogs: preview.frogs! - 1 })}>{t.settings.removeFrog}</PillButton>
              ) : null}
            </div>
            {preview.stage !== null || preview.frogs !== null ? (
              <PillButton onClick={() => onPreview({ ...preview, stage: null, frogs: null })}>{t.settings.backToLive}</PillButton>
            ) : null}
            {onStarDemo ? <PillButton onClick={onStarDemo}>{t.settings.starDemo}</PillButton> : null}
          </div>
        </>
      ) : null}
      <p className="m-0 text-sm font-semibold text-ink-soft">
        {t.settings.previewNote}
      </p>
      {extra}
    </>
  );
}
