import { Hono } from "hono";
import { config } from "../../core/config.js";
import { bearerMatches } from "../../core/cron.js";
import { httpError } from "../../core/http.js";
import { mailbox } from "../../core/mail/mailbox.js";
import { mailBinAccounts } from "./mail-bin.repository.js";
import { MailBinService } from "./mail-bin.service.js";

const service = new MailBinService(mailBinAccounts, mailbox, config.mailEncryptionKey);

/**
 * Appelé une fois par jour par le planificateur (GitHub Actions), pas par l'application. Même
 * porte que les rappels : le secret du planificateur, fermée tant qu'il n'est pas configuré.
 */
export const mailBinRoutes = new Hono().post("/", async (c) => {
  if (!bearerMatches(c.req.header("authorization"), config.cronSecret)) {
    throw httpError(401, "Accès refusé.");
  }
  return c.json(await service.run(new Date(), config.mailBinPurgeLive));
});
