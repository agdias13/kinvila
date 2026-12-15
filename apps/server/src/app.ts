import { Hono } from "hono";
import { ENERGY_MAX } from "@kinvila/core";

export const app = new Hono();

app.get("/api/health", (c) => c.json({ ok: true, name: "kinvila", energyMax: ENERGY_MAX }));
