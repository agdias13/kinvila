import { energyFor, ENERGY_MAX, type DayActivity } from "@kinvila/core";

const sample: DayActivity = {
  todosDone: 2,
  chaptersRead: 1,
  routinesDone: 0,
  remindersDone: ["easy"],
};

export function App() {
  const energy = energyFor(sample);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-emerald-50 p-8 text-emerald-950">
      <h1 className="text-5xl font-bold tracking-tight">Kinvila</h1>
      <p className="max-w-md text-center text-lg">
        A cozy village that grows as your family gets things done.
      </p>
      <div className="w-64">
        <div className="h-4 overflow-hidden rounded-full bg-emerald-200">
          <div
            className="h-full rounded-full bg-emerald-600"
            style={{ width: `${(energy / ENERGY_MAX) * 100}%` }}
          />
        </div>
        <p className="mt-2 text-center text-sm">
          Sample energy: {energy} / {ENERGY_MAX}
        </p>
      </div>
    </main>
  );
}
