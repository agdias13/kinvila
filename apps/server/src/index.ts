import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { FileStore } from "./file-store.ts";

const port = Number(process.env.PORT ?? 8787);
// The API has no login yet, so by default it only answers on this computer.
const hostname = process.env.HOST ?? "127.0.0.1";
const dataDir = process.env.KINVILA_DATA_DIR ?? "./data";
const timeZone = process.env.KINVILA_TZ || undefined;

const store = await FileStore.open(dataDir);
const app = createApp({ store, timeZone });

serve({ fetch: app.fetch, port, hostname }, (info) => {
  console.log(`Kinvila server listening on http://${hostname}:${info.port} (data in ${dataDir})`);
});
