import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import type { Hono } from "hono";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/** Whether a folder holds a built dashboard. */
export function hasDashboard(dir: string): Promise<boolean> {
  return isFile(join(dir, "index.html"));
}

/**
 * Serves the built dashboard from `dir` on every address the API does not
 * use, so one server is all a family needs to run. Addresses that are not a
 * file get the dashboard's page, as it is a single-page app.
 */
export function serveDashboard(app: Hono, dir: string): void {
  const root = resolve(dir);
  app.get("*", async (c) => {
    const path = new URL(c.req.url).pathname;
    if (path === "/api" || path.startsWith("/api/")) return c.json({ error: "Not found", code: "not_found", params: {} }, 404);
    let wanted: string;
    try {
      wanted = resolve(root, `.${decodeURIComponent(path)}`);
    } catch {
      return c.text("Bad request", 400);
    }
    // Never step outside the dashboard's folder, whatever the address says.
    const inside = wanted === root || wanted.startsWith(root + sep);
    const file = inside && (await isFile(wanted)) ? wanted : join(root, "index.html");
    const page = file.endsWith("index.html");
    return c.body(await readFile(file), 200, {
      "content-type": TYPES[extname(file)] ?? "application/octet-stream",
      // Built files carry a fingerprint in their name and never change; the page itself must stay fresh.
      "cache-control": path.startsWith("/assets/") && !page ? "public, max-age=31536000, immutable" : "no-cache",
    });
  });
}
