import { expect, it } from "vitest";
import { app } from "./app.ts";

it("answers the health check", async () => {
  const res = await app.request("/api/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, name: "kinvila" });
});
