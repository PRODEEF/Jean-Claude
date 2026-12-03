import { Hono } from "hono";
import { recordTiming, serverTiming } from "./server-timing.js";

describe("serverTiming", () => {
  it("renvoie la durée totale et les étapes notées dans l'en-tête Server-Timing", async () => {
    const app = new Hono().use(serverTiming).get("/", (c) => {
      recordTiming(c, "auth", 42);
      recordTiming(c, "auth", 8);
      return c.text("ok");
    });

    const response = await app.request("/");
    const header = response.headers.get("Server-Timing") ?? "";

    // Deux mesures de la même étape s'additionnent.
    expect(header).toContain("auth;dur=50");
    expect(header).toMatch(/total;dur=\d+/);
  });

  it("ne renvoie que le total quand aucune étape n'est notée", async () => {
    const app = new Hono().use(serverTiming).get("/", (c) => c.text("ok"));

    const response = await app.request("/");

    expect(response.headers.get("Server-Timing")).toMatch(/^total;dur=\d+$/);
  });
});
