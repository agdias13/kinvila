import { useEffect, useRef, type CSSProperties } from "react";
import { randomPointIn, staysInPolygon, type Point, type SceneObject } from "@kinvila/core";
import type { SceneArt, Sprite } from "../scenes/farm.ts";

type HenPose = keyof SceneArt["hens"];
const HEN_POSES: HenPose[] = ["stand", "walkA", "walkB", "peckA", "peckB", "sit"];
/** Map units per second: hens are in no hurry. */
const HEN_SPEED = 26;

interface Hen {
  el: HTMLDivElement;
  at: Point;
  target: Point | null;
  facing: 1 | -1;
  doing: "idle" | "peck" | "sit";
  until: number;
}

/**
 * Hens that scratch about on their patch: walk a little, peck, stand, sit.
 * Positions are measured from the object's anchor.
 */
export function Hens({ area, count, art }: { area: Point[]; count: number; art: SceneArt["hens"] }) {
  const elements = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hens: Hen[] = [];
    for (const el of elements.current.slice(0, count)) {
      if (!el) continue;
      hens.push({ el, at: randomPointIn(area, Math.random), target: null, facing: Math.random() < 0.5 ? 1 : -1, doing: "idle", until: performance.now() + Math.random() * 2500 });
    }

    const show = (hen: Hen, pose: HenPose) => {
      hen.el.style.transform = `translate(${hen.at.x}px, ${hen.at.y}px)`;
      hen.el.style.zIndex = String(Math.round(hen.at.y + 1000));
      const flip = hen.el.firstElementChild as HTMLElement;
      flip.style.transform = `scaleX(${hen.facing})`;
      for (const child of Array.from(flip.children) as HTMLElement[]) {
        child.style.visibility = child.dataset.pose === pose ? "visible" : "hidden";
      }
    };

    if (still) {
      hens.forEach((hen, i) => show(hen, i % 2 ? "peckA" : "stand"));
      return;
    }

    let frame = 0;
    let last = performance.now();
    const tick = (time: number) => {
      const dt = Math.min(0.1, (time - last) / 1000);
      last = time;
      for (const hen of hens) {
        let pose: HenPose = "stand";
        if (hen.target) {
          const dx = hen.target.x - hen.at.x;
          const dy = hen.target.y - hen.at.y;
          const distance = Math.hypot(dx, dy);
          const step = HEN_SPEED * dt;
          if (Math.abs(dx) > 1) hen.facing = dx > 0 ? 1 : -1;
          if (distance <= step) {
            hen.at = hen.target;
            hen.target = null;
            // Having arrived, a hen usually pecks at what she found.
            const roll = Math.random();
            hen.doing = roll < 0.6 ? "peck" : roll < 0.75 ? "sit" : "idle";
            hen.until = time + (hen.doing === "peck" ? 1800 + Math.random() * 2200 : hen.doing === "sit" ? 5000 + Math.random() * 6000 : 800 + Math.random() * 2000);
          } else {
            hen.at = { x: hen.at.x + (dx / distance) * step, y: hen.at.y + (dy / distance) * step };
          }
          pose = Math.floor(time / 170) % 2 ? "walkA" : "walkB";
        } else if (time >= hen.until) {
          if (hen.doing !== "idle") {
            // A short look around before moving on.
            hen.doing = "idle";
            hen.until = time + 500 + Math.random() * 1500;
          } else {
            for (let i = 0; i < 8 && !hen.target; i++) {
              const to = randomPointIn(area, Math.random);
              if (staysInPolygon(area, hen.at, to)) hen.target = to;
            }
            if (!hen.target) hen.until = time + 600;
          }
        } else if (hen.doing === "peck") {
          pose = Math.floor(time / 240) % 2 ? "peckA" : "peckB";
        } else if (hen.doing === "sit") {
          pose = "sit";
        }
        show(hen, pose);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [area, count]);

  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          ref={(el) => {
            elements.current[i] = el;
          }}
          data-hen={i + 1}
          aria-hidden="true"
          className="absolute top-0 left-0 size-0"
        >
          <div className="absolute top-0 left-0 size-0">
            {HEN_POSES.map((pose) => {
              const sprite: Sprite = art[pose];
              return (
                <img
                  key={pose}
                  data-pose={pose}
                  src={sprite.image}
                  alt=""
                  draggable={false}
                  className="absolute max-w-none"
                  // The feet rest on the hen's point, whichever pose is showing.
                  style={{ width: sprite.w, height: sprite.h, left: -sprite.w / 2, top: -sprite.h + 4, visibility: pose === "stand" ? "visible" : "hidden" }}
                />
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

/** Bees looping around their hives. Each one flies its own lazy figure, drawn with CSS alone. */
export function Bees({ center, reach, count }: { center: Point; reach: Point; count: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        // Spread the bees out: each gets its own patch of air, pace and starting point.
        const spread = count > 1 ? i / (count - 1) - 0.5 : 0;
        const rx = reach.x * (0.35 + ((i * 37) % 50) / 100);
        const ry = reach.y * (0.35 + ((i * 53) % 55) / 100);
        const style = {
          left: center.x + spread * reach.x * 0.9,
          top: center.y + (((i * 29) % 40) / 40 - 0.5) * reach.y * 0.8,
          zIndex: 3000,
          "--fly-x": `${rx}px`,
          "--fly-y": `${ry}px`,
          "--fly-dx": `${3.1 + (i % 4) * 0.7}s`,
          "--fly-dy": `${2.3 + (i % 3) * 0.9}s`,
          "--fly-delay": `${-i * 1.3}s`,
        } as CSSProperties;
        return (
          <div key={i} data-bee={i + 1} aria-hidden="true" className="scene-bee absolute size-0" style={style}>
            <div className="scene-bee-y">
              <div className="scene-bee-turn">
                <svg width="32" height="25" viewBox="0 0 26 20" className="absolute max-w-none" style={{ left: -16, top: -12 }}>
                  <ellipse className="scene-bee-wing" cx="10" cy="5.5" rx="4.5" ry="4" fill="#eef6f4" stroke="#3b2414" strokeWidth="1.6" />
                  <ellipse className="scene-bee-wing" cx="15.5" cy="5" rx="4.5" ry="4" fill="#f8fcfb" stroke="#3b2414" strokeWidth="1.6" />
                  <ellipse cx="13" cy="12" rx="9.5" ry="6.5" fill="#f5bf3a" stroke="#3b2414" strokeWidth="2" />
                  <path d="M9.5 6.6v10.8M14 5.8v12.4" stroke="#3b2414" strokeWidth="2.6" />
                  <circle cx="19.6" cy="11" r="1.3" fill="#3b2414" />
                </svg>
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
}

/**
 * Carp that poke their heads out of the water now and then, each at its own
 * spot and in its own time. The spot is the waterline: the head rises above it.
 */
export function Carp({ spots, art }: { spots: Point[]; art: Sprite[] }) {
  return (
    <>
      {spots.map((spot, i) => {
        const sprite = art[i % art.length]!;
        const timing = { "--carp": `${17 + ((i * 7) % 11)}s`, "--carp-delay": `${-((i * 6.5) % 17)}s` } as CSSProperties;
        return (
          <div key={i} data-carp={i + 1} aria-hidden="true" className="absolute size-0" style={{ left: spot.x, top: spot.y, zIndex: 3, ...timing }}>
            <div className="absolute overflow-hidden" style={{ left: -sprite.w / 2, top: -sprite.h - 6, width: sprite.w, height: sprite.h + 6 }}>
              <img src={sprite.image} alt="" draggable={false} className="scene-carp absolute bottom-0 left-0 max-w-none" style={{ width: sprite.w, height: sprite.h, transform: i % 2 ? "scaleX(-1)" : undefined }} />
            </div>
            <svg className="scene-ripple absolute max-w-none" width="110" height="40" viewBox="0 0 110 40" style={{ left: -55, top: -20 }}>
              <ellipse cx="55" cy="20" rx="50" ry="15" fill="none" stroke="#d9f2ec" strokeWidth="3" opacity="0.55" />
              <ellipse cx="55" cy="20" rx="34" ry="10" fill="#7fc6bd" fillOpacity="0.35" stroke="#eefaf7" strokeWidth="3" opacity="0.8" />
            </svg>
          </div>
        );
      })}
    </>
  );
}

/** Whatever lives in an object, drawn at the object's anchor. */
export function ResidentsOf({ object, art, fresh }: { object: SceneObject; art: SceneArt; fresh: boolean }) {
  const residents = object.residents;
  if (!residents) return null;
  return (
    <div className={`absolute size-0 ${fresh ? "scene-late" : ""}`} style={{ left: object.x, top: object.y, zIndex: Math.round(object.y) }}>
      {residents.kind === "hens" ? (
        <Hens area={residents.area} count={residents.count} art={art.hens} />
      ) : (
        <Bees center={residents.center} reach={residents.reach} count={residents.count} />
      )}
    </div>
  );
}
