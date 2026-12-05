import { Hono } from "hono";
import { corsMiddleware, PREFLIGHT_MAX_AGE_SECONDS } from "./cors.js";

function appWith(corsOrigin: string) {
  return new Hono()
    .use("*", corsMiddleware(corsOrigin))
    .get("/api/me", (c) => c.json({ ok: true }));
}

function preflight(app: Hono, origin: string) {
  return app.request("/api/me", {
    method: "OPTIONS",
    headers: {
      Origin: origin,
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "authorization",
    },
  });
}

describe("corsMiddleware", () => {
  it("fait retenir la vérification au navigateur, pour qu'il ne la renvoie pas avant chaque appel", async () => {
    const response = await preflight(appWith("https://site.example"), "https://site.example");

    expect(response.headers.get("Access-Control-Max-Age")).toBe(String(PREFLIGHT_MAX_AGE_SECONDS));
  });

  it("autorise l'origine du site, avec ses identifiants", async () => {
    const response = await preflight(appWith("https://site.example"), "https://site.example");

    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://site.example");
    expect(response.headers.get("Access-Control-Allow-Credentials")).toBe("true");
  });

  it("refuse une origine qui n'est pas dans la liste", async () => {
    const response = await preflight(appWith("https://site.example"), "https://autre.example");

    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("accepte le joker des previews, sur un seul segment", async () => {
    const app = appWith("https://jean-claude-web-*.vercel.app");

    const preview = await preflight(app, "https://jean-claude-web-abc.vercel.app");
    const intrus = await preflight(app, "https://jean-claude-web-x.attaquant.vercel.app");

    expect(preview.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://jean-claude-web-abc.vercel.app",
    );
    expect(intrus.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("laisse l'app lire les durées du serveur et la région de la fonction", async () => {
    const response = await appWith("https://site.example").request("/api/me", {
      headers: { Origin: "https://site.example" },
    });

    expect(response.headers.get("Access-Control-Expose-Headers")).toBe("Server-Timing,X-Vercel-Id");
  });
});
