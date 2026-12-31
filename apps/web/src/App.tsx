import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  dayPhase,
  hasStarOn,
  DAY_PHASES,
  nextUnlock,
  TASKS_PER_FROG,
  WEATHER_CONDITIONS,
  type DayPhase,
  type Member,
  type SceneDef,
  type SceneExit,
  type WeatherCondition,
} from "@kinvila/core";
import { api, pace, watchChanges } from "./api.ts";
import { Atmosphere } from "./components/Atmosphere.tsx";
import { BirthdaysPanel } from "./components/BirthdaysPanel.tsx";
import { EventsCard, EventsPanel, UPCOMING_DAYS } from "./components/Events.tsx";
import { FamilyPanel, type AddPersonWay, type Newcomer, type PetFormExtra } from "./components/FamilyPanel.tsx";
import { FarmComplete } from "./components/FarmComplete.tsx";
import { BookIcon, CalendarIcon, CloseIcon, PeopleIcon, SettingsIcon, TodoIcon } from "./components/icons.tsx";
import { MailboxBalloon } from "./components/MailboxBalloon.tsx";
import { OwnPanel } from "./components/OwnPanel.tsx";
import { Panel } from "./components/Panel.tsx";
import { Face, PeopleContext, showsFor } from "./components/People.tsx";
import { PersonPanel } from "./components/PersonPanel.tsx";
import { RemindersPanel } from "./components/RemindersPanel.tsx";
import { SceneView } from "./components/SceneView.tsx";
import { SettingsPanel, type Preview } from "./components/SettingsPanel.tsx";
import { StatusPill } from "./components/StatusPill.tsx";
import { TodosPanel } from "./components/TodosPanel.tsx";
import { Tutorial, type TutorialKind, type TutorialOpen } from "./components/Tutorial.tsx";
import { outlined, RoundButton, Tabs } from "./components/ui.tsx";
import { farm, farmArt, type CastMember, type SceneArt } from "./scenes/farm.ts";
import { drawingOf, usePaintedSheets, type CharacterSheet } from "./characters.ts";
import { useMenuPerson } from "./menuPerson.ts";
import { startPanelNow } from "./startPanel.ts";
import { useLightEffects, watchFrames } from "./effects.ts";
import { applyLanguage, startingLanguage, StringsContext, type Language, type Strings } from "./i18n/index.ts";
import { useDashboard } from "./useDashboard.ts";
import { useLive, useNow } from "./useLive.ts";

/*
 * Todos and reminders share a button and a panel, one tab each. So do routines and books, which always belong to one
 * person: their button is that person's face.
 */
type PanelId = "todos" | "reminders" | "routines" | "books" | "birthdays" | "events" | "family" | "person" | "settings";

/** `phoneOnly` buttons stand in for something wide screens show right on the scene. */
type DockId = "events" | "todos" | "family" | "settings";
const DOCK: { id: DockId; icon: ReactNode; phoneOnly?: boolean }[] = [
  { id: "events", icon: <CalendarIcon />, phoneOnly: true },
  { id: "todos", icon: <TodoIcon /> },
  { id: "family", icon: <PeopleIcon /> },
  { id: "settings", icon: <SettingsIcon /> },
];

const loadEvents = () => api.events(UPCOMING_DAYS);

/** Whether the first-time tutorial was seen, and how to say it was; here, kept on this device. */
export interface TutorialSeen {
  /** `null` while it is not known yet: the tutorial waits. */
  seen: boolean | null;
  /** Whoever saw the tutorial knows the menu as it is now: this counts for `menuNews` as well. */
  onSeen: () => void;
  /** The same for the balloons about what moved on the menu, shown to those who had seen the tutorial before it did; without it, they are not shown. */
  menuNews?: { seen: boolean | null; onSeen: () => void } | undefined;
}

const TUTORIAL_KEY = "kinvila.tutorialSeen";
const MENU_NEWS_KEY = "kinvila.menuNewsSeen";
function useSeenOnDevice(key: string): [boolean, () => void] {
  const [seen, setSeen] = useState(() => {
    try {
      return window.localStorage.getItem(key) !== null;
    } catch {
      return true;
    }
  });
  const onSeen = () => {
    setSeen(true);
    try {
      window.localStorage.setItem(key, new Date().toISOString());
    } catch {
      // Nothing to keep it in: it shows again next time, and can be skipped.
    }
  };
  return [seen, onSeen];
}
function useTutorialOnDevice(): TutorialSeen {
  const [seen, onSeen] = useSeenOnDevice(TUTORIAL_KEY);
  const [newsSeen, onNewsSeen] = useSeenOnDevice(MENU_NEWS_KEY);
  return { seen, onSeen: () => (onSeen(), onNewsSeen()), menuNews: { seen: newsSeen, onSeen: onNewsSeen } };
}
const loadWeather = () => api.weather();
const loadSettings = () => api.settings();

/** `?weather=snow&time=night&stage=3&frogs=10` in the address shows that scene, handy for trying the looks. */
function previewFromAddress(): Preview {
  const params = new URLSearchParams(window.location.search);
  const weather = params.get("weather") as WeatherCondition;
  const time = params.get("time") as DayPhase;
  const whole = (name: string) => {
    const value = Number(params.get(name));
    return params.has(name) && Number.isInteger(value) && value >= 0 ? value : null;
  };
  return {
    condition: WEATHER_CONDITIONS.includes(weather) ? weather : "live",
    phase: DAY_PHASES.includes(time) ? time : "live",
    stage: whole("stage"),
    frogs: whole("frogs"),
  };
}

/** A panel added by whoever wraps the dashboard: a button on the dock, and what it opens. */
export interface ExtraPanel {
  id: string;
  label: string;
  icon: ReactNode;
  content: ReactNode;
  /** How many things wait in it, shown on the corner of its button. */
  count?: number;
}

/**
 * For whoever wraps the dashboard to add to it: `settingsExtra` is drawn at
 * the end of the Settings panel and `settingsLead` at its start, each of `extraPanels` gets its own button
 * on the dock, before the family's, `memberExtra` is drawn under each
 * member in the family panel, `memberBadge` over a member's head in the
 * scene, and `personExtra` in the card that opens for a member. `memberSheet`
 * draws a member in the scene with another sheet of the same grid (such as
 * other clothes, or a pet drawn from a photo), and `sceneOverlay` is drawn
 * over the scene, given the family.
 */
export function App({
  settingsExtra,
  settingsLead,
  extraPanels = [],
  memberExtra,
  petFormExtra,
  memberBadge,
  personExtra,
  memberSheet,
  sceneOverlay,
  openExits,
  onExit,
  lockedExitNotice,
  sceneTexts,
  completeExtra,
  addPersonWay,
  newcomer,
  viewer,
  scene: sceneGiven,
  sceneArt,
  tutorial: tutorialGiven,
}: {
  /** Whether the person looking has seen the first-time tutorial; without it, this device remembers. */
  tutorial?: TutorialSeen | undefined;
  /** A scene of the embedder's own, in place of the farm here; it may grow further than this one does. */
  scene?: SceneDef | undefined;
  /** The animals' pictures for that scene. */
  sceneArt?: SceneArt | undefined;
  settingsExtra?: ReactNode;
  settingsLead?: ReactNode;
  extraPanels?: ExtraPanel[];
  memberExtra?: (member: Member) => ReactNode;
  /** More in a pet's form in the Family panel, such as drawing it from a photo (see PetFormExtra). */
  petFormExtra?: PetFormExtra | undefined;
  /** Something over a member's head in the scene, such as a sign that they are busy; nothing for most. */
  memberBadge?: (member: Member) => ReactNode;
  /** Drawn in the card that opens for a member, under their energy. */
  personExtra?: (member: Member) => ReactNode;
  /** Another sheet to draw a member with in the scene, laid out like their own; nothing keeps their own. */
  memberSheet?: ((member: Member) => CharacterSheet | undefined) | undefined;
  /** Drawn over the scene, given the family as it is now. Mark a question there with `data-asking`: the tutorial waits for it. */
  sceneOverlay?: ((members: Member[]) => ReactNode) | undefined;
  /** The scene's exits that lead somewhere now, by id, and what happens when one is tapped. */
  openExits?: ReadonlySet<string> | undefined;
  onExit?: ((exit: SceneExit) => void) | undefined;
  /** What to say about an exit that is still locked, in place of the invitation to subscribe. */
  lockedExitNotice?: ((exit: SceneExit) => string) | undefined;
  /** Words of the embedder's own for its scene: the news when something appears, and the celebration at the end. */
  sceneTexts?: { newOnScene?: (names: string[]) => string; done?: Partial<Strings["farmDone"]> } | undefined;
  /** More to offer when the scene is complete, such as going on to another scene. */
  completeExtra?: ReactNode;
  /** Another way to add a person to the family, offered next to creating a character. */
  addPersonWay?: AddPersonWay | undefined;
  /** Set while the person looking has no character yet: the family panel opens for them to make one. */
  newcomer?: Newcomer | undefined;
  /** The family member who is looking, by id, when that is known: the menu then has their face. */
  viewer?: string | undefined;
} = {}) {
  const [language, setLanguage] = useState<Language>(startingLanguage);
  // The browser's language is only a starting point; a choice made in Settings is remembered.
  const chosen = useRef(false);
  const plain = applyLanguage(language, chosen.current);
  // The embedder's scene may have words of its own for the end of the scene: every panel then uses them.
  const done = sceneTexts?.done;
  const t = useMemo(() => (done ? { ...plain, farmDone: { ...plain.farmDone, ...done } } : plain), [plain, done]);
  const speech = useMemo(
    () => ({
      t,
      language,
      setLanguage: (next: Language) => {
        chosen.current = true;
        setLanguage(next);
      },
    }),
    [t, language],
  );
  const { state, error, run, dismissError } = useDashboard();
  // A device that cannot draw the full weather smoothly gets a lighter one.
  const lightEffects = useLightEffects();
  useEffect(() => watchFrames(), []);
  // A wide screen can start with a panel already open: the one chosen for this device in Settings.
  const [startPanel] = useState(startPanelNow);
  const [open, setOpen] = useState<PanelId | null>(startPanel === "todos" || startPanel === "reminders" ? startPanel : null);
  // An added panel is open on its own, apart from the dashboard's.
  const [extraOpen, setExtraOpen] = useState<string | null>(null);
  // When the chosen one is an added panel, it opens once it is there, unless something else was opened meanwhile.
  const started = useRef(startPanel === null || startPanel === "todos" || startPanel === "reminders");
  const startIsThere = extraPanels.some((panel) => panel.id === startPanel);
  useEffect(() => {
    if (started.current || !startIsThere) return;
    started.current = true;
    if (!open && !extraOpen) setExtraOpen(startPanel);
  }, [startIsThere, startPanel, open, extraOpen]);
  if (open || extraOpen) started.current = true;
  const extra = extraPanels.find((panel) => panel.id === extraOpen);
  const close = useCallback(() => (setOpen(null), setExtraOpen(null)), []);
  // One panel at a time: opening one of the dashboard's closes an added one.
  useEffect(() => {
    if (open) setExtraOpen(null);
  }, [open]);
  const scene = sceneGiven ?? farm;
  // Whoever earned a star today wears it over their head in the scene until the day turns.
  const starredKey = state ? state.members.filter((m) => hasStarOn(state.progress, m.id, state.day)).map((m) => m.id).join("|") : null;
  const starred = useMemo(() => new Set(starredKey ? starredKey.split("|") : []), [starredKey]);
  // A star earned while this screen is open arrives with a flourish; one that was already there on opening does not.
  const starredBefore = useRef<ReadonlySet<string> | null>(null);
  const [starredNow, setStarredNow] = useState<ReadonlySet<string>>(new Set());
  // What the embedder shows over each head, for the members who have something.
  const badges: Record<string, ReactNode> = {};
  for (const member of state?.members ?? []) {
    const badge = memberBadge?.(member);
    if (badge) badges[member.id] = badge;
  }
  useEffect(() => {
    if (starredKey === null) return;
    const before = starredBefore.current;
    starredBefore.current = starred;
    if (!before) return;
    const fresh = [...starred].filter((id) => !before.has(id));
    if (fresh.length === 0) return;
    setStarredNow((now) => new Set([...now, ...fresh]));
    const timer = setTimeout(() => setStarredNow((now) => new Set([...now].filter((id) => !fresh.includes(id)))), 2400);
    return () => clearTimeout(timer);
  }, [starred, starredKey]);
  // While developing, the star's arrival can be played again over everyone who earns stars; nothing is saved.
  const [starDemo, setStarDemo] = useState(false);
  useEffect(() => {
    if (!starDemo) return;
    const timer = setTimeout(() => setStarDemo(false), 6000);
    return () => clearTimeout(timer);
  }, [starDemo]);
  const earners = useMemo(() => new Set((state?.members ?? []).filter((m) => m.earnsStars).map((m) => m.id)), [state?.members]);
  // What waits behind the dock's buttons.
  const todosLeft = state?.todos.filter((todo) => !todo.done).length ?? 0;
  const remindersDue = state?.reminders.length ?? 0;

  // A short message about the scene, such as a newly unlocked object.
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  const events = useLive(loadEvents, pace().events);
  const weather = useLive(loadWeather, pace().weather);
  const settings = useLive(loadSettings, pace().settings);
  // When someone changes the settings on another screen, this one follows: the city, the calendars and what comes from them.
  const followSettings = useRef<() => void>(() => undefined);
  followSettings.current = () => {
    settings.refresh();
    events.refresh();
    weather.refresh();
  };
  useEffect(() => watchChanges((what) => what === "settings" && followSettings.current()), []);
  const [preview, setPreview] = useState(previewFromAddress);
  // The family walks around the farm, each member in the colors they chose.
  const members = state?.members;
  // The embedder may dress someone differently in this scene; the grid, size and pace stay theirs.
  const drawn = (m: Member) => {
    const own = drawingOf(m);
    const other = memberSheet?.(m);
    return other ? { ...own, sheet: other } : own;
  };
  const sheetsKey = (members ?? []).map((m) => `${m.id}:${drawn(m).sheet.image}`).join("|");
  const sheets = usePaintedSheets(
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useMemo(() => (members ?? []).map((m) => ({ key: m.id, sheet: drawn(m).sheet, look: m.kind === "pet" ? undefined : m.look })), [members, sheetsKey]),
  );
  const castKey = (members ?? []).map((m) => `${m.id}:${m.kind}:${m.character}:${m.name}`).join("|");
  // Rebuilt only when who is in the family changes, so a reload of the day does not restart their walks.
  // Other clothes do not count: the new sheet arrives through `sheets`, and everyone keeps walking where they are.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cast = useMemo<CastMember[]>(() => (members ?? []).map((m) => ({ id: m.id, name: m.name, ...drawn(m), image: drawn(m).sheet.image })), [castKey]);
  const people = useMemo(() => ({ members: members ?? [], sheets }), [members, sheets]);
  const grownAndSmall = useMemo(() => (members ?? []).filter((m) => m.kind !== "pet"), [members]);
  const [menuPersonId, keepOnMenu] = useMenuPerson(grownAndSmall, viewer);
  const menuPerson = grownAndSmall.find((m) => m.id === menuPersonId);
  const routinesLeft = state?.routines.filter((r) => !r.punchedToday && showsFor(r, menuPersonId)).length ?? 0;
  const [personId, setPersonId] = useState<string | null>(null);
  const person = members?.find((m) => m.id === personId);
  const openPerson = (id: string) => {
    setPersonId(id);
    setOpen("person");
  };
  // A family that has not been set up yet is greeted with the family panel, once.
  const greeted = useRef(false);
  useEffect(() => {
    if (state && state.members.length === 0 && !greeted.current) {
      greeted.current = true;
      setOpen("family");
    }
  }, [state]);
  // Someone who just joined is taken to the family panel, once, to make their own character.
  const welcomed = useRef(false);
  useEffect(() => {
    if (state && newcomer && !welcomed.current) {
      welcomed.current = true;
      setOpen("family");
    }
  }, [state, newcomer]);
  const now = useNow();

  // The first-time tutorial, once the family has someone in it and nothing else is asking for attention.
  const onDevice = useTutorialOnDevice();
  const tutorial = tutorialGiven ?? onDevice;
  const [tour, setTour] = useState<{ start: number; round: number; kind?: TutorialKind } | null>(null);
  const [tourResume, setTourResume] = useState<number | null>(null);
  const toured = useRef(false);
  // The whole tutorial for who has not seen it; for who has, only what moved on the menu since.
  const toShow: TutorialKind | null = tutorial.seen === false ? "tour" : tutorial.seen && tutorial.menuNews?.seen === false ? "menuNews" : null;

  const live = weather.value?.weather ?? null;
  const local = new Date(now);
  const livePhase = dayPhase(now, live ?? {}, local.getHours() + local.getMinutes() / 60);
  const phase = preview.phase === "live" ? livePhase : preview.phase;
  const condition = preview.condition === "live" ? (live?.condition ?? "clear") : preview.condition;
  // The demo shows the farm at a chosen stage without touching the family's real progress.
  const stages = scene.objects
    .filter((o) => o.unlockStars !== undefined)
    .sort((a, b) => a.unlockStars! - b.unlockStars!);
  const maxFrogs = scene.frogSpots?.length ?? 0;
  const demoStage = preview.stage === null ? null : Math.min(preview.stage, stages.length);
  const shownStars =
    demoStage === null ? (state?.farmStars ?? 0) : demoStage === 0 ? 0 : stages[demoStage - 1]!.unlockStars!;
  const shownTasks =
    preview.frogs === null ? (state?.progress.tasksDone ?? 0) : Math.min(preview.frogs, maxFrogs) * TASKS_PER_FROG;
  const inDemo = demoStage !== null || preview.frogs !== null;

  // The farm is complete once its last object is unlocked. The family is then asked, once, what comes next.
  const goal = stages[stages.length - 1]?.unlockStars;
  const complete = state !== null && goal !== undefined && state.farmStars >= goal;
  const stayed = state?.progress.farmKept === true;
  // The demo shows the celebration too, each time it reaches the last stage.
  const demoComplete = demoStage !== null && stages.length > 0 && demoStage === stages.length;
  const [demoSeen, setDemoSeen] = useState(false);
  useEffect(() => {
    if (!demoComplete) setDemoSeen(false);
  }, [demoComplete]);
  const [restartAsked, setRestartAsked] = useState(false);
  const farmAsk: "celebrate" | "restart" | null = restartAsked
    ? "restart"
    : (demoComplete && !demoSeen) || (demoStage === null && complete && !stayed)
      ? "celebrate"
      : null;

  useEffect(() => {
    if (toured.current || !toShow || !state || state.members.length === 0) return;
    if (open || extraOpen || farmAsk || newcomer) return;
    // Something the embedder put over the scene may be asking a question first (marked `data-asking`): it waits.
    const tryNow = () => {
      if (toured.current || document.querySelector("[data-asking]")) return;
      toured.current = true;
      setTour({ start: 0, round: 0, kind: toShow });
    };
    const timer = setInterval(tryNow, 800);
    tryNow();
    return () => clearInterval(timer);
  }, [toShow, state, open, extraOpen, farmAsk, newcomer]);
  // Back from the tasks it opened, the tutorial goes on where it was.
  useEffect(() => {
    if (tourResume === null || open || extraOpen) return;
    setTour((now) => ({ start: tourResume, round: (now?.round ?? 0) + 1 }));
    setTourResume(null);
  }, [tourResume, open, extraOpen]);
  const tourDone = useCallback(() => {
    setTour(null);
    setTourResume(null);
    if (tour?.kind === "menuNews") tutorial.menuNews?.onSeen();
    else tutorial.onSeen();
  }, [tutorial, tour?.kind]);
  const tourOpen = (what: TutorialOpen, resume?: number) => {
    if (resume !== undefined) {
      setTour(null);
      setTourResume(resume);
    }
    setOpen(what);
  };

  const hasCalendars = (settings.value?.calendars.length ?? 0) > 0;
  const refreshLive = () => {
    events.refresh();
    weather.refresh();
    settings.refresh();
  };

  return (
    <StringsContext.Provider value={speech}>
    <PeopleContext.Provider value={people}>
    <main className="relative h-full w-full overflow-hidden">
      <h1 className="sr-only">Kinvila</h1>

      <SceneView
        scene={scene}
        cast={cast}
        castSheets={sheets}
        starred={starDemo ? earners : starred}
        starredNow={starDemo ? earners : starredNow}
        badges={badges}
        onPickMember={openPerson}
        art={sceneArt ?? farmArt}
        stars={shownStars}
        tasksDone={shownTasks}
        ready={state !== null}
        demo={inDemo}
        mailbox={
          state ? (
            <MailboxBalloon
              birthdays={state.birthdays}
              onOpen={() => setOpen(open === "birthdays" ? null : "birthdays")}
            />
          ) : null
        }
        onLockedExit={(exit) => setNotice(lockedExitNotice ? lockedExitNotice(exit) : t.notices.lockedExit)}
        openExits={openExits}
        onExit={onExit}
        onUnlocked={(objects) => {
          const names = objects.map((o) => t.scene.objects[o.id] ?? o.name);
          setNotice(sceneTexts?.newOnScene ? sceneTexts.newOnScene(names) : t.notices.newOnFarm(names));
        }}
      >
        <Atmosphere condition={condition} phase={phase} light={lightEffects} />
      </SceneView>

      {state ? <StatusPill state={state} weather={live} night={livePhase === "night"} next={nextUnlock(scene, state.farmStars)} onPickPerson={openPerson} /> : null}
      {hasCalendars && events.value ? <EventsCard data={events.value} corner={scene.eventsCorner} /> : null}

      <nav
        aria-label={t.panels.nav}
        className="absolute right-(--safe-r) bottom-[max(1rem,var(--safe-b))] left-(--safe-l) flex justify-center md:top-1/2 md:right-auto md:bottom-auto md:left-[calc(1.25rem+var(--safe-l))] md:-translate-y-1/2"
      >
        {/* On a phone the dock is one row, with room above for the counts. With many added panels it gets tighter, and slides sideways if it still does not fit. */}
        <div
          className={`flex max-w-full overflow-x-auto px-1 pt-2 pb-1 md:flex-col md:gap-3 md:overflow-visible md:p-0 ${
            DOCK.length + 1 + extraPanels.length > 7 ? "gap-1 max-md:[&_button]:size-11" : "gap-1.5"
          }`}
        >
        <span data-tour="own" className="flex">
          <RoundButton
            label={menuPerson ? t.own.of(menuPerson.name) : t.own.title}
            active={open === "routines" || open === "books"}
            count={routinesLeft}
            onClick={() => setOpen(open === "routines" || open === "books" ? null : "routines")}
          >
            {menuPerson ? (
              <>
                <Face member={menuPerson} size={36} />
                {/* A face alone does not say what is behind it. */}
                <span aria-hidden="true" className="absolute -right-1.5 -bottom-[3px] flex size-[22px] items-center justify-center rounded-full border-2 border-ink bg-cream">
                  <BookIcon size={12} />
                </span>
              </>
            ) : (
              <BookIcon />
            )}
          </RoundButton>
        </span>
        {DOCK.map((item) => (
          <Fragment key={item.id}>
            {item.id === "family"
              ? extraPanels.map((panel) => (
                  <RoundButton
                    key={panel.id}
                    label={panel.label}
                    active={extra?.id === panel.id}
                    count={panel.count ?? 0}
                    onClick={() => (setOpen(null), setExtraOpen(extra?.id === panel.id ? null : panel.id))}
                  >
                    {panel.icon}
                  </RoundButton>
                ))
              : null}
            <span
              className={item.phoneOnly ? "md:hidden" : undefined}
              data-tour={item.id === "todos" ? item.id : undefined}
            >
              <RoundButton
                label={item.id === "todos" ? t.todos.withReminders : t.panels[item.id]}
                active={open === item.id || (item.id === "todos" && open === "reminders")}
                count={item.id === "todos" ? todosLeft + remindersDue : 0}
                onClick={() => setOpen(open === item.id || (item.id === "todos" && open === "reminders") ? null : item.id)}
              >
                {item.icon}
              </RoundButton>
            </span>
          </Fragment>
        ))}
        </div>
      </nav>

      {extra && !open ? (
        <Panel title={extra.label} onClose={close}>
          {extra.content}
        </Panel>
      ) : null}

      {state && open ? (
        <Panel
          title={
            open === "person"
              ? (person?.name ?? "")
              : open === "todos" || open === "reminders"
                ? t.todos.withReminders
                : open === "routines" || open === "books"
                  ? t.own.title
                  : t.panels[open]
          }
          onClose={close}
        >
          {open === "todos" || open === "reminders" ? (
            <Tabs
              value={open}
              onChange={setOpen}
              tabs={[
                { id: "todos", label: t.panels.todos, count: todosLeft },
                { id: "reminders", label: t.panels.reminders, count: remindersDue },
              ]}
            />
          ) : null}
          {open === "routines" || open === "books" ? (
            <>
              <Tabs
                value={open}
                onChange={setOpen}
                tabs={[
                  { id: "routines", label: t.panels.routines },
                  { id: "books", label: t.panels.books },
                ]}
              />
              <OwnPanel which={open} menuPerson={menuPersonId} onKeep={keepOnMenu} state={state} run={run} />
            </>
          ) : null}
          {open === "family" ? <FamilyPanel state={state} run={run} memberExtra={memberExtra} addPersonWay={addPersonWay} newcomer={newcomer} petExtra={petFormExtra} /> : null}
          {open === "person" && person ? <PersonPanel key={person.id} member={person} state={state} run={run} extra={personExtra?.(person)} /> : null}
          {open === "todos" ? <TodosPanel state={state} run={run} /> : null}
          {open === "reminders" ? <RemindersPanel state={state} run={run} /> : null}
          {open === "birthdays" ? <BirthdaysPanel state={state} run={run} /> : null}
          {open === "events" ? <EventsPanel data={events.value} hasCalendars={hasCalendars} /> : null}
          {open === "settings" ? (
            <SettingsPanel
              run={run}
              preview={preview}
              onPreview={setPreview}
              onSaved={refreshLive}
              stages={stages}
              maxFrogs={maxFrogs}
              onStarDemo={import.meta.env.DEV ? () => (setOpen(null), setStarDemo(true)) : undefined}
              extra={settingsExtra}
              lead={settingsLead}
              startChoices={[
                { id: "todos", label: t.panels.todos },
                { id: "reminders", label: t.panels.reminders },
                ...extraPanels.map((panel) => ({ id: panel.id, label: panel.label })),
              ]}
              known={settings.value}
              onRestartFarm={complete && stayed && demoStage === null ? () => (setOpen(null), setRestartAsked(true)) : undefined}
              onTutorial={() => (setOpen(null), setTour((now) => ({ start: 0, round: (now?.round ?? 0) + 1 })))}
            />
          ) : null}
        </Panel>
      ) : null}

      {state && farmAsk ? (
        <FarmComplete
          key={farmAsk}
          ask={farmAsk}
          laps={state.progress.farmLaps ?? 0}
          more={sceneGiven === undefined}
          extra={demoStage === null ? completeExtra : undefined}

          onChoose={demoStage === null && goal !== undefined ? (choice) => run(() => api.finishFarm(choice, goal)) : undefined}
          onClose={() => (setRestartAsked(false), setDemoSeen(true))}
        />
      ) : null}

      {state && sceneOverlay ? sceneOverlay(state.members) : null}

      {tour && state ? <Tutorial key={tour.round} kind={tour.kind} start={tour.start} onDone={tourDone} onOpen={tourOpen} /> : null}

      {notice ? (
        <div
          role="status"
          className={`absolute top-[calc(4rem+var(--safe-t))] left-1/2 w-[min(92vw,420px)] -translate-x-1/2 rounded-[18px] bg-gold px-4 py-3 text-center font-extrabold md:top-[calc(1.25rem+var(--safe-t))] ${outlined}`}
        >
          {notice}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className={`absolute top-[calc(4rem+var(--safe-t))] left-1/2 flex w-[min(92vw,420px)] -translate-x-1/2 items-center gap-3 rounded-[18px] bg-cream py-2 pr-2 pl-4 font-bold md:top-[calc(1.25rem+var(--safe-t))] ${outlined}`}
        >
          <span className="flex-1">{error}</span>
          <button
            type="button"
            aria-label={t.common.dismiss}
            onClick={dismissError}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-sand"
          >
            <CloseIcon size={18} />
          </button>
        </div>
      ) : null}
    </main>
    </PeopleContext.Provider>
    </StringsContext.Provider>
  );
}
