import { useEffect, useRef, useState } from "react";
import type { DayPhase, WeatherCondition } from "@kinvila/core";

/** Colors multiplied over the scene for each part of the day. */
const PHASE_TINT: Record<DayPhase, { color: string; opacity: number }> = {
  dawn: { color: "rgb(255, 196, 150)", opacity: 0.42 },
  day: { color: "rgb(255, 255, 255)", opacity: 0 },
  dusk: { color: "rgb(255, 150, 110)", opacity: 0.5 },
  night: { color: "rgb(46, 62, 128)", opacity: 0.74 },
};

/**
 * How each kind of weather changes the scene's colors: a color multiplied over
 * it, and how much of the color is drained away (1 keeps it all).
 */
const WEATHER_LOOK: Record<WeatherCondition, { color: string; opacity: number; saturate: number }> = {
  clear: { color: "rgb(255, 255, 255)", opacity: 0, saturate: 1 },
  "partly-cloudy": { color: "rgb(214, 220, 228)", opacity: 0.16, saturate: 0.92 },
  cloudy: { color: "rgb(186, 194, 206)", opacity: 0.36, saturate: 0.7 },
  fog: { color: "rgb(190, 198, 206)", opacity: 0.28, saturate: 0.45 },
  drizzle: { color: "rgb(140, 158, 182)", opacity: 0.46, saturate: 0.6 },
  rain: { color: "rgb(110, 132, 168)", opacity: 0.6, saturate: 0.55 },
  snow: { color: "rgb(190, 208, 235)", opacity: 0.34, saturate: 0.6 },
  thunderstorm: { color: "rgb(78, 92, 132)", opacity: 0.72, saturate: 0.5 },
};

/** How many cloud shadows drift across the ground. */
const CLOUD_SHADOWS: Record<WeatherCondition, number> = {
  clear: 0,
  "partly-cloudy": 3,
  cloudy: 6,
  fog: 0,
  drizzle: 4,
  rain: 5,
  snow: 3,
  thunderstorm: 6,
};

type Particles = "rain" | "drizzle" | "storm" | "snow" | "fireflies" | null;

function particlesFor(condition: WeatherCondition, phase: DayPhase): Particles {
  if (condition === "rain") return "rain";
  if (condition === "drizzle") return "drizzle";
  if (condition === "thunderstorm") return "storm";
  if (condition === "snow") return "snow";
  if (phase === "night" && (condition === "clear" || condition === "partly-cloudy")) return "fireflies";
  return null;
}

interface Dot {
  x: number;
  y: number;
  size: number;
  speed: number;
  phase: number;
}

/**
 * Rain, snow and fireflies, drawn on one canvas that covers the scene.
 * `light` draws fewer of them, on a coarser canvas and every other frame,
 * for devices that cannot afford more.
 */
function ParticleLayer({ kind, light }: { kind: Exclude<Particles, null>; light: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let width = 0;
    let height = 0;
    let dots: Dot[] = [];
    const perArea = { rain: 1 / 5200, drizzle: 1 / 11000, storm: 1 / 2600, snow: 1 / 6500, fireflies: 1 / 42000 }[kind] * (light ? 0.5 : 1);

    const resize = () => {
      const ratio = light ? 0.75 : Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.max(8, Math.round(width * height * perArea));
      dots = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        size: 0.6 + Math.random() * 0.8,
        speed: 0.7 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
      }));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    let frame = 0;
    let last = performance.now();
    let skip = false;
    const draw = (time: number) => {
      // Half the frames are enough for falling rain, and leave the other half to the walking family.
      skip = light && !skip;
      if (skip) {
        frame = requestAnimationFrame(draw);
        return;
      }
      const dt = Math.min(0.08, (time - last) / 1000);
      last = time;
      ctx.clearRect(0, 0, width, height);

      if (kind === "snow") {
        ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
        for (const d of dots) {
          d.y += 46 * d.speed * dt;
          d.x += Math.sin(time / 900 + d.phase) * 14 * dt + 6 * dt;
          if (d.y > height + 6) {
            d.y = -6;
            d.x = Math.random() * width;
          }
          if (d.x > width + 6) d.x = -6;
          ctx.beginPath();
          ctx.arc(d.x, d.y, 1.6 + d.size * 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === "fireflies") {
        for (const d of dots) {
          d.x += Math.cos(time / 1700 + d.phase) * 9 * dt * d.speed;
          d.y += Math.sin(time / 2100 + d.phase * 1.7) * 7 * dt * d.speed;
          const glow = 0.35 + 0.65 * Math.max(0, Math.sin(time / 600 + d.phase * 3));
          const radius = light ? 3 + d.size * 2 : 7 + d.size * 5;
          if (light) {
            // A plain dot: a soft glow is one gradient per firefly per frame.
            ctx.fillStyle = `rgba(255, 244, 150, ${0.9 * glow})`;
          } else {
            const halo = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, radius);
            halo.addColorStop(0, `rgba(255, 244, 150, ${0.95 * glow})`);
            halo.addColorStop(0.3, `rgba(240, 232, 110, ${0.45 * glow})`);
            halo.addColorStop(1, "rgba(240, 232, 110, 0)");
            ctx.fillStyle = halo;
          }
          ctx.beginPath();
          ctx.arc(d.x, d.y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const fall = { rain: 760, drizzle: 420, storm: 1050 }[kind];
        const length = { rain: 16, drizzle: 8, storm: 22 }[kind];
        const slant = kind === "storm" ? 0.34 : 0.16;
        ctx.strokeStyle = kind === "drizzle" ? "rgba(214, 228, 245, 0.5)" : "rgba(214, 228, 245, 0.62)";
        ctx.lineCap = "round";
        for (const d of dots) {
          d.y += fall * d.speed * dt;
          d.x -= fall * slant * d.speed * dt;
          if (d.y > height + length) {
            d.y = -length;
            d.x = Math.random() * (width + height * slant);
          }
          ctx.lineWidth = 1 + d.size * 0.7;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x + length * slant * d.size, d.y - length * d.size);
          ctx.stroke();
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [kind, light]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />;
}

/** A soft, occasional flash for thunderstorms. Kept slow and dim on purpose. */
function Lightning() {
  const [lit, setLit] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(
        () => {
          setLit(true);
          timer = setTimeout(() => {
            setLit(false);
            wait();
          }, 260);
        },
        6000 + Math.random() * 9000,
      );
    };
    wait();
    return () => clearTimeout(timer);
  }, []);
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 bg-white transition-opacity duration-300"
      style={{ opacity: lit ? 0.3 : 0 }}
    />
  );
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/**
 * The same weather and light for a device that cannot afford the full look.
 * Nothing here blends with or filters what is underneath: each layer is a
 * plain see-through color, so the browser only has to redraw the small part
 * of the screen where something moved. The colors come out a little flatter.
 */
/**
 * A plain see-through color that darkens about as much as multiplying by
 * `color` at `opacity` would: the darker the tint, the more of a deep shade
 * of it is laid over the scene.
 */
function wash(color: string, opacity: number): { backgroundColor: string; opacity: number } {
  const [r = 255, g = 255, b = 255] = (color.match(/\d+/g) ?? []).map(Number);
  const lightness = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const deep = (channel: number) => Math.round(channel * 0.35);
  return { backgroundColor: `rgb(${deep(r)}, ${deep(g)}, ${deep(b)})`, opacity: opacity * (1 - lightness) + opacity * 0.1 };
}

function LightAtmosphere({ condition, phase, still }: { condition: WeatherCondition; phase: DayPhase; still: boolean }) {
  const weather = WEATHER_LOOK[condition];
  const time = PHASE_TINT[phase];
  const particles = particlesFor(condition, phase);
  return (
    <div aria-hidden="true" data-weather={condition} data-phase={phase} data-effects="light" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Gray stands in for the colors the full look drains away. */}
      <div className="absolute inset-0 bg-[rgb(128,132,138)]" style={{ opacity: (1 - weather.saturate) * 0.3 }} />
      <div className="absolute inset-0" style={wash(weather.color, weather.opacity)} />
      <div className="absolute inset-0" style={wash(time.color, time.opacity)} />
      {/* A little of the hour's own color, which the deep shade alone loses at dawn and dusk. */}
      <div className="absolute inset-0" style={{ backgroundColor: time.color, opacity: time.opacity * 0.12 }} />
      {condition === "snow" ? <div className="absolute inset-0 bg-white/10" /> : null}
      {condition === "fog" ? <div className="absolute inset-0 bg-white/25" /> : null}
      {particles && !still ? <ParticleLayer key={particles} kind={particles} light /> : null}
    </div>
  );
}

/**
 * Weather and time of day, drawn over the scene: color washes, drifting cloud
 * shadows, fog, rain, snow, lightning and fireflies. With reduced motion
 * turned on, only the still color washes are shown. `light` is for a device
 * that cannot keep up with all of it.
 */
export function Atmosphere({ condition, phase, light = false }: { condition: WeatherCondition; phase: DayPhase; light?: boolean }) {
  const still = usePrefersReducedMotion();
  if (light) return <LightAtmosphere condition={condition} phase={phase} still={still} />;
  const weather = WEATHER_LOOK[condition];
  const time = PHASE_TINT[phase];
  const particles = particlesFor(condition, phase);
  const shadows = CLOUD_SHADOWS[condition];

  return (
    <div aria-hidden="true" data-weather={condition} data-phase={phase} className="pointer-events-none absolute inset-0 overflow-hidden">
      {condition === "clear" && phase === "day" ? (
        <div className={`absolute inset-0 mix-blend-soft-light ${still ? "" : "atmo-sun"}`} style={{ background: "radial-gradient(circle at 18% 12%, rgba(255, 236, 170, 0.9), rgba(255, 236, 170, 0) 55%)" }} />
      ) : null}

      {Array.from({ length: shadows }, (_, i) => (
        <div
          key={`${condition}-${i}`}
          className={`absolute rounded-[50%] bg-[rgb(20,30,50)] blur-2xl ${still ? "" : "atmo-cloud"}`}
          style={{
            top: `${(i * 37 + 8) % 85}%`,
            left: still ? `${(i * 23) % 80}%` : undefined,
            width: `${26 + ((i * 7) % 16)}%`,
            height: `${20 + ((i * 5) % 14)}%`,
            opacity: 0.3,
            animationDuration: `${70 + i * 13}s`,
            animationDelay: `${-i * 19}s`,
          }}
        />
      ))}

      <div className="absolute inset-0" style={{ backdropFilter: `saturate(${weather.saturate})` }} />
      <div
        className="absolute inset-0 mix-blend-multiply transition-[opacity,background-color] duration-[2500ms]"
        style={{ backgroundColor: weather.color, opacity: weather.opacity }}
      />
      {condition === "snow" ? <div className="absolute inset-0 bg-white/20 mix-blend-screen" /> : null}
      <div
        className="absolute inset-0 mix-blend-multiply transition-[opacity,background-color] duration-[2500ms]"
        style={{ backgroundColor: time.color, opacity: time.opacity }}
      />

      {particles && !still ? <ParticleLayer key={particles} kind={particles} light={false} /> : null}

      {condition === "fog" ? (
        <>
          <div className="absolute inset-0 bg-white/15" />
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={`absolute h-[38%] w-[170%] rounded-[50%] bg-white blur-3xl ${still ? "" : "atmo-fog"}`}
              style={{ top: `${i * 30 - 4}%`, left: "-35%", opacity: 0.4, animationDuration: `${46 + i * 17}s`, animationDelay: `${-i * 11}s` }}
            />
          ))}
        </>
      ) : null}

      {condition === "thunderstorm" && !still ? <Lightning /> : null}
    </div>
  );
}
