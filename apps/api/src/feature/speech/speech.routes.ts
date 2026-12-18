import { Hono } from "hono";
import { speechPreviewRequestSchema, speechRequestSchema } from "@jc/domain";
import { auth, type AuthEnv } from "../../core/auth/auth.middleware.js";
import { httpError, validate } from "../../core/http.js";
import { userRepository } from "../../domain/user/user.repository.js";
import { UserService } from "../../domain/user/user.service.js";
import { synthesizeSpeech } from "../../core/llm/providers/gateway-speech.js";
import { SpeechService } from "./speech.service.js";

const users = new UserService(userRepository);
const service = new SpeechService({
  synthesize: ({ model, voice, text }) => synthesizeSpeech({ model, voice, text, language: "fr" }),
});

export const speechRoutes = new Hono<AuthEnv>()
  .use(auth)

  .post("/", validate("json", speechRequestSchema), async (c) => {
    const audio = await service.speak(c.req.valid("json").text);
    return c.body(new Uint8Array(audio), 200, {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "no-store",
    });
  })

  /**
   * Écoute d'une voix précise, pour l'équipe : le banc d'écoute de l'espace « Voix ». Ne change pas
   * la voix en service, qui reste celle de `SPEECH_VOICE`.
   */
  .post("/preview", validate("json", speechPreviewRequestSchema), async (c) => {
    const user = c.get("user");
    const profile = await users.getProfile({
      id: user.id,
      accessToken: user.accessToken,
      email: user.email,
    });
    if (profile.isAdmin !== true) throw httpError(403, "Réservé à l'équipe.");

    const { text, voice } = c.req.valid("json");
    const audio = await service.speak(text, voice);
    return c.body(new Uint8Array(audio), 200, {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "no-store",
    });
  });
