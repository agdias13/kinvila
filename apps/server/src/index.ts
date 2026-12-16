import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { hasDashboard, serveDashboard } from "./dashboard.ts";
import { FileStore } from "./file-store.ts";

// Settings can live in a `.env` file at the top of the project; real environment variables win.
const envFile = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const port = Number(process.env.PORT ?? 8787);
// The API has no login yet, so by default it only answers on this computer.
const hostname = process.env.HOST ?? "127.0.0.1";
const dataDir = process.env.KINVILA_DATA_DIR ?? "./data";
const timeZone = process.env.KINVILA_TZ || undefined;
// The built dashboard, served by this same server once `npm run build` has made it.
const webDir = process.env.KINVILA_WEB_DIR ?? fileURLToPath(new URL("../../web/dist", import.meta.url));

const store = await FileStore.open(dataDir);
const allowedHosts = (process.env.KINVILA_ALLOWED_HOSTS ?? "").split(",");
const app = createApp({ store, timeZone, allowedHosts });
const dashboard = await hasDashboard(webDir);
if (dashboard) serveDashboard(app, webDir);

serve({ fetch: app.fetch, port, hostname }, (info) => {
  const address = `http://${hostname === "0.0.0.0" ? "localhost" : hostname}:${info.port}`;
  console.log(dashboard ? `Kinvila is ready at ${address}` : `Kinvila API listening on ${address} (no built dashboard found; run "npm run build" to serve it here too)`);
  console.log(`Data is kept in ${dataDir}`);
});
