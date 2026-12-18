import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileStore } from "./file-store.ts";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "kinvila-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("FileStore", () => {
  it("starts empty and creates the folder", async () => {
    const store = await FileStore.open(join(dir, "nested", "data"));
    expect(await store.getMembers()).toEqual([]);
    expect(await store.getTodos("2026-12-15")).toEqual([]);
    expect(await store.getProgress()).toEqual({ stars: 0, starDays: [], tasksDone: 0 });
    expect(await store.getDayLog("2026-12-15")).toEqual({ day: "2026-12-15", chaptersRead: 0, remindersDone: [] });
  });

  it("keeps data across reopen, updates in place and deletes", async () => {
    const store = await FileStore.open(dir);
    await store.saveTodo({ id: "a", text: "Water plants", done: false, day: "2026-12-15" });
    await store.saveTodo({ id: "b", text: "Other day", done: true, day: "2026-12-16" });
    await store.saveTodo({ id: "a", text: "Water plants", done: true, day: "2026-12-15" });

    const reopened = await FileStore.open(dir);
    expect(await reopened.getTodos("2026-12-15")).toEqual([
      { id: "a", text: "Water plants", done: true, day: "2026-12-15" },
    ]);
    await reopened.deleteTodo("a");
    expect(await reopened.getTodos("2026-12-15")).toEqual([]);
    expect(await reopened.getTodos("2026-12-16")).toHaveLength(1);
    // One that is not done yet is there on every day, until it is.
    await reopened.saveTodo({ id: "c", text: "Still to do", done: false, day: "2026-12-10" });
    expect((await reopened.getTodos("2026-12-15")).map((t) => t.id)).toEqual(["c"]);
    expect((await reopened.getTodos("2026-12-16")).map((t) => t.id)).toEqual(["b", "c"]);
  });

  it("does not lose writes that happen at the same time", async () => {
    const store = await FileStore.open(dir);
    await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        store.saveBirthday({ id: `b${i}`, name: `Person ${i}`, month: 1, day: 1 + i }),
      ),
    );
    expect(await store.getBirthdays()).toHaveLength(25);
    expect((await readdir(dir)).filter((f) => f.endsWith(".tmp"))).toEqual([]);
    expect(JSON.parse(await readFile(join(dir, "birthdays.json"), "utf8"))).toHaveLength(25);
  });

  it("keeps only recent day logs", async () => {
    const store = await FileStore.open(dir);
    for (let i = 0; i < 70; i++) {
      const day = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      await store.saveDayLog({ day, chaptersRead: i, remindersDone: [] });
    }
    const all = JSON.parse(await readFile(join(dir, "day-logs.json"), "utf8"));
    expect(Object.keys(all)).toHaveLength(60);
    expect((await store.getDayLog("2026-03-11")).chaptersRead).toBe(69);
    expect((await store.getDayLog("2026-01-01")).chaptersRead).toBe(0);
  });

  it("refuses a damaged file instead of overwriting it", async () => {
    await writeFile(join(dir, "books.json"), "{ not json", "utf8");
    const store = await FileStore.open(dir);
    await expect(store.getBooks()).rejects.toThrow(/not valid JSON/);
    await expect(store.saveBook({ id: "x", title: "T", chapterCurrent: 0 })).rejects.toThrow(/not valid JSON/);
    expect(await readFile(join(dir, "books.json"), "utf8")).toBe("{ not json");
  });
});
