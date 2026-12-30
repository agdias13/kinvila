import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  BANJO_FROG_AT,
  findStart,
  frogCount,
  frogSpotsFor,
  isWalkable,
  KING_FROG_AT,
  nearestWalkable,
  pickStrollPath,
  pickStrollTarget,
  visibleObjects,
  type Point,
  type SceneDef,
  type SceneExit,
  type SceneObject,
} from "@kinvila/core";
import type { CastMember, SceneArt } from "../scenes/farm.ts";
import { Carp, ResidentsOf } from "./Residents.tsx";
import { outlined } from "./ui.tsx";
import { useT } from "../i18n/index.ts";

/** Zoom is stored as "times the closest view that still fills the screen". */
const ZOOM_MIN = 1;
const ZOOM_MAX = 3;
/** Phones already see a close-up at the widest view, so they start there. */
const zoomDefault = () => (window.innerWidth < 768 ? 1 : 1.5);
const ZOOM_KEY = "kinvila.zoom";
const SEEN_KEY = "kinvila.seenObjects";

function readZoom(): number {
  try {
    const saved = Number(window.localStorage.getItem(ZOOM_KEY));
    if (saved >= ZOOM_MIN && saved <= ZOOM_MAX) return saved;
  } catch {
    // Storage can be unavailable (private mode); the default zoom is fine then.
  }
  return zoomDefault();
}

function saveZoom(zoom: number): void {
  try {
    window.localStorage.setItem(ZOOM_KEY, String(Math.round(zoom * 100) / 100));
  } catch {
    // Not being able to remember the zoom is not worth interrupting anyone for.
  }
}

function readSeen(sceneId: string): string[] | null {
  try {
    const all = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "{}") as Record<string, string[]>;
    return Array.isArray(all[sceneId]) ? all[sceneId] : null;
  } catch {
    return null;
  }
}

function saveSeen(sceneId: string, ids: string[]): void {
  try {
    const all = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "{}") as Record<string, string[]>;
    window.localStorage.setItem(SEEN_KEY, JSON.stringify({ ...all, [sceneId]: ids }));
  } catch {
    // Without storage, a new object simply appears without its entrance.
  }
}

interface Camera {
  /** The map point at the center of the screen. */
  x: number;
  y: number;
  zoom: number;
}

function frogImage(index: number, art: { regular: string[]; king: string; banjo: string }): string {
  if (index + 1 === KING_FROG_AT) return art.king;
  if (index + 1 === BANJO_FROG_AT) return art.banjo;
  return art.regular[index % art.regular.length]!;
}

interface Actor {
  member: CastMember;
  el: HTMLDivElement;
  at: Point;
  target: Point | null;
  /** Where to go after the target, for strolls made of more than one straight leg. */
  next: Point[];
  waitUntil: number;
  facing: 1 | -1;
  /** Hurrying off ground that something new now stands on. */
  stepping: boolean;
  /** Which way a character with a walking sheet looks: toward us, away, or sideways. */
  row: 0 | 1 | 2;
}

/**
 * Moves the cast around on its own: each character strolls to a random spot
 * it can reach in a straight line, rests, and picks another.
 */
function useStrollingCast(
  scene: SceneDef,
  visible: SceneObject[],
  cast: CastMember[],
  elements: React.RefObject<Map<string, HTMLDivElement>>,
) {
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const actors: Actor[] = [];
    for (const member of cast) {
      const el = elements.current?.get(member.id);
      if (!el) continue;
      actors.push({
        member,
        el,
        at: findStart(scene, visibleRef.current, Math.random, 40),
        target: null,
        next: [],
        waitUntil: performance.now() + Math.random() * 3000,
        facing: 1,
        stepping: false,
        row: 0,
      });
    }

    const place = (actor: Actor, time: number) => {
      const walking = actor.target !== null;
      const picture = actor.el.firstElementChild as HTMLElement;
      actor.el.style.zIndex = String(Math.round(actor.at.y));
      if (actor.member.sheet) {
        // Rows are directions; the first column stands still and the other two are steps, one with each
        // leg forward. Walking goes step, pass, other step, pass, with a little lift on each step.
        const phase = Math.floor(time / 150) % 4;
        const column = walking ? [1, 0, 2, 0][phase]! : 0;
        const bob = walking && phase % 2 === 0 ? -2 : 0;
        actor.el.style.transform = `translate(${actor.at.x - actor.member.w / 2}px, ${actor.at.y - actor.member.h + bob}px)`;
        picture.style.backgroundPosition = `${-column * actor.member.w}px ${-actor.row * actor.member.h}px`;
        picture.style.transform = `scaleX(${actor.row === 2 ? actor.facing : 1})`;
        return;
      }
      const hop = walking ? -Math.abs(Math.sin(time / 110 + actor.at.x)) * 7 : 0;
      actor.el.style.transform = `translate(${actor.at.x - actor.member.w / 2}px, ${actor.at.y - actor.member.h + hop}px)`;
      picture.style.transform = `scaleX(${actor.facing})`;
    };
    for (const actor of actors) place(actor, 0);
    if (still) return;

    let frame = 0;
    let last = performance.now();
    const tick = (time: number) => {
      const dt = Math.min(0.1, (time - last) / 1000);
      last = time;
      for (const actor of actors) {
        // A newly unlocked object may appear where the character stands: they hurry
        // to the nearest free ground, straight through whatever is in the way.
        if (!actor.stepping && !isWalkable(scene, visibleRef.current, actor.at)) {
          actor.target = nearestWalkable(scene, visibleRef.current, actor.at, 40);
          actor.next = [];
          actor.stepping = true;
        }
        if (!actor.target && time >= actor.waitUntil) {
          if (actor.member.sheet) {
            // Drawn facing four ways only, so they walk along one axis and then the other.
            const path = pickStrollPath(scene, visibleRef.current, actor.at, Math.random);
            actor.target = path?.[0] ?? null;
            actor.next = path?.slice(1) ?? [];
          } else {
            actor.target = pickStrollTarget(scene, visibleRef.current, actor.at, Math.random);
          }
          if (!actor.target) actor.waitUntil = time + 800;
        }
        if (actor.target) {
          const dx = actor.target.x - actor.at.x;
          const dy = actor.target.y - actor.at.y;
          const distance = Math.hypot(dx, dy);
          const step = actor.member.speed * (actor.stepping ? 3 : 1) * dt;
          if (Math.abs(dx) > 2) actor.facing = dx > 0 ? 1 : -1;
          if (distance > 4) actor.row = Math.abs(dx) > Math.abs(dy) * 1.2 ? 2 : dy > 0 ? 0 : 1;
          if (distance <= step) {
            actor.at = actor.target;
            actor.target = actor.next.shift() ?? null;
            actor.stepping = false;
            if (!actor.target) actor.waitUntil = time + 1500 + Math.random() * 5000;
          } else {
            actor.at = { x: actor.at.x + (dx / distance) * step, y: actor.at.y + (dy / distance) * step };
          }
        }
        place(actor, time);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [scene, cast, elements]);
}

export interface SceneViewProps {
  scene: SceneDef;
  cast: CastMember[];
  art: SceneArt;
  /** Repainted walking sheets, by cast member, for members whose look was changed. */
  castSheets?: Record<string, string | undefined>;
  /** Who earned a star today: they carry it over their head until the day turns. */
  starred?: ReadonlySet<string>;
  /** Who earned theirs just now, while this screen was open: their star arrives with a flourish. */
  starredNow?: ReadonlySet<string>;
  /** Something shown over a member's head, by member, such as a sign that they are busy. Beside the star when they have one. */
  badges?: Readonly<Record<string, ReactNode>>;
  stars: number;
  tasksDone: number;
  /** False until the family's real progress has loaded, so nothing is announced as new by mistake. */
  ready: boolean;
  /** True while showing made-up progress: new objects still get their entrance, but nothing is remembered. */
  demo?: boolean;
  /** Something drawn at the mailbox, such as the birthday balloon. */
  mailbox?: ReactNode;
  /** Called when the family taps one of the characters. */
  onPickMember?: (id: string) => void;
  /** Called when the family taps an exit that leads nowhere yet. */
  onLockedExit: (exit: SceneExit) => void;
  /** The exits that lead somewhere now, by id: they show the way instead of a lock. */
  openExits?: ReadonlySet<string>;
  /** Called when the family taps an open exit. */
  onExit?: (exit: SceneExit) => void;
  /** Called with objects that appeared since the last visit. */
  onUnlocked: (objects: SceneObject[]) => void;
  /** Drawn over the scene but under the controls, such as the weather. */
  children?: ReactNode;
}

/**
 * Draws a scene and lets the family look around it: drag to move, pinch,
 * scroll or use the buttons to zoom. The last zoom is remembered on this
 * device.
 */
const STAR = "M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2 6.3 20.3l1.2-6.4L2.8 9.5l6.4-.8z";
/** Where each small star flies to from the big one's middle, and how long it waits: [x, y, ms]. */
const SPARKS: [number, number, number][] = [
  [-58, -30, 380],
  [58, -34, 430],
  [-66, 16, 500],
  [66, 12, 460],
  [-22, -62, 540],
  [26, -60, 600],
];

export function SceneView({ scene, cast, art, castSheets, starred, starredNow, badges, stars, tasksDone, ready, demo = false, mailbox, onPickMember, onLockedExit, openExits, onExit, onUnlocked, children }: SceneViewProps) {
  const t = useT();
  const viewport = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const camera = useRef<Camera>({ x: scene.width * 0.47, y: scene.height * 0.52, zoom: readZoom() });
  const castElements = useRef(new Map<string, HTMLDivElement>());
  const dragged = useRef(false);

  const visible = useMemo(() => visibleObjects(scene, stars), [scene, stars]);
  const frogs = useMemo(
    () => frogSpotsFor(scene, visible).slice(0, frogCount(tasksDone)),
    [scene, visible, tasksDone],
  );
  const hasFish = scene.fishWith !== undefined && visible.some((o) => o.id === scene.fishWith);

  // Objects that are new since the last visit get an entrance; on a first visit nothing does.
  // In a demo, "last visit" is just the previous step, kept in memory so real visits are not affected.
  const [fresh, setFresh] = useState<string[]>([]);
  const demoSeen = useRef<string[] | null>(null);
  useEffect(() => {
    if (!ready) return;
    const ids = visible.map((o) => o.id);
    const seen = demo ? (demoSeen.current ?? readSeen(scene.id) ?? ids) : readSeen(scene.id);
    if (seen) {
      const added = visible.filter((o) => o.unlockStars !== undefined && !seen.includes(o.id));
      setFresh(added.map((o) => o.id));
      if (added.length > 0) onUnlocked(added);
    }
    if (demo) {
      demoSeen.current = ids;
    } else if (demoSeen.current) {
      // Leaving the demo: the real objects were already seen before it started.
      demoSeen.current = null;
    } else {
      // Objects never go away, so what has been seen only ever grows.
      saveSeen(scene.id, [...new Set([...(seen ?? []), ...ids])]);
    }
    // `onUnlocked` is a notification; re-running for a new callback would repeat it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, visible, demo, ready]);

  // Frogs that arrive while the page is open hop in; the ones already there on load just sit.
  const frogsBefore = useRef<number | null>(null);
  const hopping = useRef(new Set<number>());
  if (ready) {
    if (frogsBefore.current !== null) {
      for (let i = frogsBefore.current; i < frogs.length; i++) hopping.current.add(i);
    }
    for (const i of hopping.current) if (i >= frogs.length) hopping.current.delete(i);
    frogsBefore.current = frogs.length;
  }

  useStrollingCast(scene, visible, cast, castElements);

  /** Applies the camera to the page, keeping the map covering the screen. */
  const apply = () => {
    const view = viewport.current;
    const el = world.current;
    if (!view || !el) return;
    const width = view.clientWidth;
    const height = view.clientHeight;
    const cam = camera.current;
    const cover = Math.max(width / scene.width, height / scene.height);
    cam.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, cam.zoom));
    const scale = cover * cam.zoom;
    const halfW = width / scale / 2;
    const halfH = height / scale / 2;
    cam.x = Math.min(scene.width - halfW, Math.max(halfW, cam.x));
    cam.y = Math.min(scene.height - halfH, Math.max(halfH, cam.y));
    el.style.transform = `translate(${width / 2 - cam.x * scale}px, ${height / 2 - cam.y * scale}px) scale(${scale})`;
    el.style.setProperty("--unscale", String(1 / scale));
    view.dataset.zoom = cam.zoom.toFixed(2);
  };

  /** Zooms by a factor, keeping the given screen point over the same spot on the map. */
  const zoomBy = (factor: number, screen?: { x: number; y: number }) => {
    const view = viewport.current;
    if (!view) return;
    const cam = camera.current;
    const width = view.clientWidth;
    const height = view.clientHeight;
    const cover = Math.max(width / scene.width, height / scene.height);
    const before = cover * cam.zoom;
    const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, cam.zoom * factor));
    const after = cover * zoom;
    const px = (screen?.x ?? width / 2) - width / 2;
    const py = (screen?.y ?? height / 2) - height / 2;
    cam.x += px / before - px / after;
    cam.y += py / before - py / after;
    cam.zoom = zoom;
    apply();
    saveZoom(zoom);
  };

  useEffect(() => {
    const view = viewport.current;
    if (!view) return;
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(view);

    const pointers = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    let travelled = 0;

    const scaleNow = () => Math.max(view.clientWidth / scene.width, view.clientHeight / scene.height) * camera.current.zoom;
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as Element).closest("button")) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      pinch = spread();
      travelled = 0;
      dragged.current = false;
      view.style.cursor = "grabbing";
    };
    const onMove = (e: PointerEvent) => {
      const previous = pointers.get(e.pointerId);
      if (!previous) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size >= 2) {
        const now = spread();
        if (pinch > 0 && now > 0) {
          const [a, b] = [...pointers.values()];
          const rect = view.getBoundingClientRect();
          zoomBy(now / pinch, { x: (a!.x + b!.x) / 2 - rect.left, y: (a!.y + b!.y) / 2 - rect.top });
        }
        pinch = now;
        return;
      }
      // A press that moves is a look around, not a tap on whatever is under it.
      travelled += Math.abs(e.clientX - previous.x) + Math.abs(e.clientY - previous.y);
      if (travelled > 8) dragged.current = true;
      const scale = scaleNow();
      camera.current.x -= (e.clientX - previous.x) / scale;
      camera.current.y -= (e.clientY - previous.y) / scale;
      apply();
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      pinch = spread();
      if (pointers.size === 0) view.style.cursor = "";
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = view.getBoundingClientRect();
      zoomBy(Math.exp(-e.deltaY * 0.0015), { x: e.clientX - rect.left, y: e.clientY - rect.top });
    };
    const onKey = (e: KeyboardEvent) => {
      const step = 80 / scaleNow();
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const move = moves[e.key];
      if (move) {
        e.preventDefault();
        camera.current.x += move[0];
        camera.current.y += move[1];
        apply();
      } else if (e.key === "+" || e.key === "=") zoomBy(1.2);
      else if (e.key === "-") zoomBy(1 / 1.2);
    };

    view.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    view.addEventListener("wheel", onWheel, { passive: false });
    view.addEventListener("keydown", onKey);
    return () => {
      observer.disconnect();
      view.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      view.removeEventListener("wheel", onWheel);
      view.removeEventListener("keydown", onKey);
    };
    // `apply` and `zoomBy` only read refs and the scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  const unscaled: CSSProperties = { transform: "translate(-50%, -100%) scale(var(--unscale, 1))", transformOrigin: "50% 100%" };

  return (
    <div
      ref={viewport}
      tabIndex={0}
      role="application"
      aria-label={t.scene.label(t.scene.names[scene.id] ?? scene.name)}
      className="absolute inset-0 cursor-grab touch-none overflow-hidden outline-offset-[-3px] select-none"
    >
      <div ref={world} className="absolute top-0 left-0 origin-top-left will-change-transform" style={{ width: scene.width, height: scene.height }}>
        <img src={scene.ground} alt="" draggable={false} className="absolute inset-0 size-full" />

        {hasFish && scene.fishSpots ? <Carp spots={scene.fishSpots} art={art.carp} /> : null}

        {visible.map((object) =>
          object.swims ? (
            <div
              key={object.id}
              data-object={object.id}
              className={`scene-swim absolute ${fresh.includes(object.id) ? "scene-pop" : ""}`}
              style={
                {
                  left: object.x - object.w / 2,
                  top: object.y - object.h,
                  width: object.w,
                  height: object.h,
                  zIndex: 4000,
                  "--swim": `${-object.swims.distance}px`,
                } as CSSProperties
              }
            >
              <div className="scene-swim-bob relative size-full">
                <img src={object.image} alt="" draggable={false} className="absolute inset-0 size-full" />
                {/* The spout comes after the swimmer, so it is drawn in front, rising out of it. */}
                {object.swims.spout ? (
                  <img
                    src={object.swims.spout.image}
                    alt=""
                    draggable={false}
                    className="scene-spout absolute max-w-none"
                    style={{ left: object.swims.spout.x, top: object.swims.spout.y, width: object.swims.spout.w, height: object.swims.spout.h }}
                  />
                ) : null}
              </div>
            </div>
          ) : (
          <img
            key={object.id}
            src={object.image}
            alt=""
            draggable={false}
            data-object={object.id}
            className={`absolute ${fresh.includes(object.id) ? "scene-pop" : ""}`}
            style={{
              left: object.x - object.w / 2,
              top: object.y - object.h,
              width: object.w,
              height: object.h,
              zIndex: object.flat ? 2 : Math.round(object.y),
            }}
          />
          ),
        )}

        {visible.map((object) => (
          <ResidentsOf key={object.id} object={object} art={art} fresh={fresh.includes(object.id)} />
        ))}

        {frogs.map((spot, i) => {
          const special = i + 1 === KING_FROG_AT || i + 1 === BANJO_FROG_AT;
          return (
            // The spot is where the frog's feet rest, whatever the size of its picture.
            <div
              key={i}
              data-frog={i + 1}
              className="absolute"
              style={{ left: spot.x, top: spot.y, width: special ? (art.frogs.specialWidth ?? 84) : (art.frogs.width ?? 68), zIndex: art.frogs.flat ? 3 : Math.round(spot.y), transform: "translate(-50%, -100%)" }}
            >
              <div className={hopping.current.has(i) ? "scene-hop" : undefined}>
                <img
                  src={frogImage(i, art.frogs)}
                  alt=""
                  draggable={false}
                  className="block w-full"
                  style={i % 2 ? { transform: "scaleX(-1)" } : undefined}
                />
              </div>
            </div>
          );
        })}

        {cast.map((member) => (
          <div
            key={member.id}
            ref={(el) => {
              if (el) castElements.current.set(member.id, el);
              else castElements.current.delete(member.id);
            }}
            data-cast={member.id}
            aria-hidden="true"
            title={member.name}
            onClick={() => {
              if (!dragged.current) onPickMember?.(member.id);
            }}
            className={`absolute top-0 left-0 ${onPickMember ? "cursor-pointer" : ""}`}
            style={{ width: member.w, height: member.h }}
          >
            {member.sheet ? (
              <div
                className="size-full"
                style={{ backgroundImage: `url(${castSheets?.[member.id] ?? member.sheet.image})`, backgroundSize: "300% 300%", backgroundRepeat: "no-repeat" }}
              />
            ) : (
              <img src={member.image} alt="" draggable={false} className="size-full" />
            )}
            {starred?.has(member.id) ? (
              <span data-star-of={member.id} className={`head-star ${starredNow?.has(member.id) ? "head-star-new" : ""}`}>
                <span className="head-star-body">
                  <svg viewBox="0 0 24 24" width="100%" height="100%" strokeWidth="2" strokeLinejoin="round" className="fill-gold stroke-ink">
                    <path d={STAR} />
                  </svg>
                </span>
                {/* The small stars that fly out as it lands. */}
                {starredNow?.has(member.id)
                  ? SPARKS.map(([dx, dy, wait], i) => (
                      <svg
                        key={i}
                        viewBox="0 0 24 24"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                        className="head-spark fill-gold stroke-ink"
                        style={{ "--dx": `${dx}px`, "--dy": `${dy}px`, "--wait": `${wait}ms` } as CSSProperties}
                      >
                        <path d={STAR} />
                      </svg>
                    ))
                  : null}
              </span>
            ) : null}
            {badges?.[member.id] ? (
              <span data-badge-of={member.id} className={`head-badge ${starred?.has(member.id) ? "head-badge-beside" : ""}`}>
                {badges[member.id]}
              </span>
            ) : null}
          </div>
        ))}

        {scene.exits.map((exit) => {
          const open = openExits?.has(exit.id) === true;
          const label = open ? t.scene.openExit(t.scene.names[exit.to ?? ""] ?? exit.to ?? "") : t.scene.lockedExit;
          return (
          <button
            key={exit.id}
            type="button"
            data-exit={exit.id}
            onClick={open ? () => onExit?.(exit) : () => onLockedExit(exit)}
            aria-label={label}
            title={label}
            className={`absolute flex size-12 cursor-pointer items-center justify-center rounded-full bg-cream text-ink ${outlined}`}
            style={{ left: exit.x, top: exit.y, zIndex: 5000, transform: "translate(-50%, -50%) scale(var(--unscale, 1))" }}
          >
            {open ? (
              <svg
                aria-hidden="true"
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ transform: `rotate(${{ right: 0, down: 90, left: 180, up: -90 }[exit.arrow ?? "right"]}deg)` }}
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            ) : (
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <rect x="5" y="11" width="14" height="9" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              </svg>
            )}
          </button>
          );
        })}

        {mailbox && scene.mailbox ? (
          <div className="absolute" style={{ left: scene.mailbox.x, top: scene.mailbox.y, zIndex: 5001, ...unscaled }}>
            {mailbox}
          </div>
        ) : null}
      </div>

      {children}

      <div className="absolute top-[calc(0.75rem+var(--safe-t))] right-[calc(0.75rem+var(--safe-r))] flex flex-col gap-2 md:top-[calc(1.25rem+var(--safe-t))] md:right-[calc(1.25rem+var(--safe-r))]">
        {(
          [
            [t.scene.zoomIn, 1.25, "M12 5v14M5 12h14"],
            [t.scene.zoomOut, 1 / 1.25, "M5 12h14"],
          ] as const
        ).map(([label, factor, path]) => (
          <button
            key={path}
            type="button"
            aria-label={label}
            title={label}
            onClick={() => zoomBy(factor)}
            className={`flex size-11 cursor-pointer items-center justify-center rounded-full bg-cream text-ink hover:bg-sand ${outlined}`}
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
              <path d={path} />
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}
