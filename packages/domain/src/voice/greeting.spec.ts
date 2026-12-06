import { pickGreetingMessage, VOICE_GREETING_MAX_AGE_MS } from "./greeting";

const NOW = new Date("2026-12-07T08:00:30.000Z");
const brief = {
  role: "assistant",
  content: "Bonjour Camille, voici ta journée.",
  createdAt: "2026-12-07T08:00:00.000Z",
};

const base = { enabled: true, unreadCount: 1, alreadyShown: false, now: NOW, messages: [brief] };

describe("pickGreetingMessage", () => {
  it("rend le point du matin quand tout s'y prête", () => {
    expect(pickGreetingMessage(base)).toEqual(brief);
  });

  it("ne parle pas quand le réglage est coupé", () => {
    expect(pickGreetingMessage({ ...base, enabled: false })).toBeNull();
  });

  it("ne parle pas quand l'utilisateur a déjà tout lu", () => {
    expect(pickGreetingMessage({ ...base, unreadCount: 0 })).toBeNull();
  });

  it("ne parle pas deux fois dans la même session", () => {
    expect(pickGreetingMessage({ ...base, alreadyShown: true })).toBeNull();
  });

  it("ne lit pas un message de l'utilisateur", () => {
    expect(pickGreetingMessage({ ...base, messages: [{ ...brief, role: "user" }] })).toBeNull();
  });

  it("ne lit pas un message vide", () => {
    expect(pickGreetingMessage({ ...base, messages: [{ ...brief, content: "  " }] })).toBeNull();
  });

  it("ne lit que le dernier message, même si un plus ancien était de Jean-Claude", () => {
    const reply = { role: "user", content: "ok", createdAt: "2026-12-07T08:00:10.000Z" };

    expect(pickGreetingMessage({ ...base, messages: [brief, reply] })).toBeNull();
  });

  it("ne lit pas un message trop ancien", () => {
    const old = new Date(NOW.getTime() - VOICE_GREETING_MAX_AGE_MS - 1_000).toISOString();

    expect(pickGreetingMessage({ ...base, messages: [{ ...brief, createdAt: old }] })).toBeNull();
  });

  it("ne se fie pas à une date illisible ou dans le futur", () => {
    expect(
      pickGreetingMessage({ ...base, messages: [{ ...brief, createdAt: "n'importe quoi" }] }),
    ).toBeNull();
    expect(
      pickGreetingMessage({
        ...base,
        messages: [{ ...brief, createdAt: "2026-12-08T08:00:00.000Z" }],
      }),
    ).toBeNull();
  });

  it("ne rend rien sans aucun message", () => {
    expect(pickGreetingMessage({ ...base, messages: [] })).toBeNull();
  });
});
