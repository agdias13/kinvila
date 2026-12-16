import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hasDashboard, serveDashboard } from "./dashboard.ts";

let dir: string;
let app: Hono;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "kinvila-web-"));
  await mkdir(join(dir, "site", "assets"), { recursive: true });
  await writeFile(join(dir, "site", "index.html"), "<h1>Kinvila</h1>");
  await writeFile(join(dir, "site", "assets", "app-abc.js"), "console.log(1)");
  await writeFile(join(dir, "secret.txt"), "not for the web");
  app = new Hono();
  app.get("/api/health", (c) => c.json({ ok: true }));
  serveDashboard(app, join(dir, "site"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("serving the dashboard", () => {
  it("knows whether a folder holds a built dashboard", async () => {
    expect(await hasDashboard(join(dir, "site"))).toBe(true);
    expect(await hasDashboard(dir)).toBe(false);
  });

  it("serves the page, its files, and the page again for any other address", async () => {
    const page = await app.request("/");
    expect(page.headers.get("content-type")).toMatch(/text\/html/);
    expect(page.headers.get("cache-control")).toBe("no-cache");
    expect(await page.text()).toContain("Kinvila");

    const script = await app.request("/assets/app-abc.js");
    expect(script.headers.get("content-type")).toMatch(/javascript/);
    expect(script.headers.get("cache-control")).toMatch(/immutable/);

    expect(await (await app.request("/some/page")).text()).toContain("Kinvila");
  });

  it("leaves the API alone and never reads outside its folder", async () => {
    expect(await (await app.request("/api/health")).json()).toEqual({ ok: true });
    expect((await app.request("/api/nope")).status).toBe(404);
    for (const path of ["/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt"]) {
      expect(await (await app.request(path)).text()).not.toContain("not for the web");
    }
  });
});
