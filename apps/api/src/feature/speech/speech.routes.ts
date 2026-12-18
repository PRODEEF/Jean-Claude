import { Hono } from "hono";
import { speechRequestSchema } from "@jc/domain";
import { auth, type AuthEnv } from "../../core/auth/auth.middleware.js";
import { validate } from "../../core/http.js";
import { synthesizeSpeech } from "../../core/llm/providers/gateway-speech.js";
import { SpeechService } from "./speech.service.js";

const service = new SpeechService({
  synthesize: ({ model, voice, text }) => synthesizeSpeech({ model, voice, text, language: "fr" }),
});

export const speechRoutes = new Hono<AuthEnv>()
  .use(auth)

  .post("/", validate("json", speechRequestSchema), async (c) => {
    const { text, voice } = c.req.valid("json");
    const audio = await service.speak(text, voice);
    return c.body(new Uint8Array(audio), 200, {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "no-store",
    });
  });
