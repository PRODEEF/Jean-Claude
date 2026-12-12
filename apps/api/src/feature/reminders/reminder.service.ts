import { logger } from "../../core/logger.js";
import { calendarDateIn } from "../../core/timezone.js";
import { reminderMessage, type ReminderMessageInput } from "./reminder-message.js";
import type { ReminderWriter } from "./reminder-writer.js";
import type {
  IReminderRepository,
  ReminderChannel,
  ReminderRecipient,
} from "./reminder.repository.interface.js";
import {
  MAX_LEAD_MS,
  dueListReminders,
  dueReminders,
  type RemindableList,
} from "./reminder-schedule.js";

const SCOPE = "reminders";

/**
 * Fenêtre rattrapée à chaque passage. Plus longue que la cadence (10 minutes, plus le retard
 * fréquent du planificateur GitHub) : un passage retardé ne fait rien perdre. Cadence passée de 5 à
 * 10 minutes le 8 décembre pour économiser le quota de calcul de Vercel.
 */
const WINDOW_MS = 25 * 60_000;

export type ReminderRun = { sent: number; failed: number };

/** Envoi d'un e-mail de rappel : injecté, pour que le service se teste sans réseau. */
export type ReminderMailer = (mail: {
  to: string;
  message: string;
  link?: ReminderLink;
}) => Promise<void>;

/** Là où le rappel mène : le rendez-vous ou la liste concernés, dans l'application. */
export type ReminderLink = { label: string; path: string };

/** Le message du canal, suivi du lien — le même texte que l'e-mail, qui le porte à part. */
function withLink(message: string, link: ReminderLink): string {
  return `${message}\n\n[${link.label}](${link.path})`;
}

/**
 * Envoie les rappels de rendez-vous arrivés à l'heure (A.11).
 *
 * Appelé par le planificateur, jamais par un utilisateur. Un rappel qui échoue
 * ne retient pas les autres, et se retente au passage suivant tant qu'il reste
 * dans la fenêtre. Chaque canal (message dans le canal Jean-Claude, e-mail) se
 * réserve et se retente séparément : l'échec de l'un ne rejoue pas l'autre.
 */
export class ReminderService {
  constructor(
    private readonly reminders: IReminderRepository,
    private readonly sendEmail: ReminderMailer,
    /** Absent, tous les rappels partent en phrase fixe. */
    private readonly write?: ReminderWriter,
  ) {}

  async run(now: Date = new Date()): Promise<ReminderRun> {
    const from = new Date(now.getTime() - WINDOW_MS);
    const to = new Date(now.getTime() + MAX_LEAD_MS);

    const events = await this.reminders.findRemindable(from, to);
    const lists = await this.remindableLists(from, to);
    if (events.length === 0 && lists.length === 0) return { sent: 0, failed: 0 };

    // Les destinataires se lisent avant le calcul : « tous les jeudis à 18h » est une heure
    // murale, qui ne se déplie que dans le fuseau de son propriétaire.
    const recipients = new Map(
      (
        await this.reminders.findRecipients([
          ...new Set([
            ...events.map((event) => event.userId),
            ...lists.map((item) => item.list.userId),
          ]),
        ])
      ).map((recipient) => [recipient.userId, recipient]),
    );
    const timeZoneOf = (userId: string) => recipients.get(userId)?.timezone ?? "UTC";

    const due = dueReminders(events, now, WINDOW_MS, timeZoneOf);
    const dueLists = dueListReminders(lists, now, WINDOW_MS, timeZoneOf);
    if (due.length === 0 && dueLists.length === 0) return { sent: 0, failed: 0 };

    const run: ReminderRun = { sent: 0, failed: 0 };

    for (const { event, occurrenceAt } of due) {
      const recipient = recipients.get(event.userId);
      if (!recipient) continue;

      const message = await this.compose(
        {
          title: event.title,
          startsAt: occurrenceAt,
          allDay: event.allDay,
          reminderMinutesBefore: event.reminderMinutesBefore ?? 0,
          timezone: recipient.timezone,
        },
        recipient,
      );
      const link: ReminderLink = {
        label: "Voir le rendez-vous",
        path: `/calendar?event=${event.id}&day=${calendarDateIn(new Date(occurrenceAt), recipient.timezone)}`,
      };
      const slot = {
        label: event.id,
        claim: (channel: ReminderChannel) => this.reminders.claim(event.id, occurrenceAt, channel),
        release: (channel: ReminderChannel) =>
          this.reminders.release(event.id, occurrenceAt, channel),
      };

      if (recipient.remindInChannel) {
        await this.deliver(run, slot, "assistant_channel", () =>
          this.reminders.postInChannel(event.userId, withLink(message, link)),
        );
      }
      if (recipient.remindByEmail && recipient.email) {
        const mailTo = recipient.email;
        await this.deliver(run, slot, "email", () => this.sendEmail({ to: mailTo, message, link }));
      }
    }

    // Une panne côté listes (table absente, base injoignable) ne doit jamais
    // retenir les rappels des rendez-vous, qui partent avant.
    try {
      for (const { list, occurrenceAt } of dueLists) {
        const recipient = recipients.get(list.userId);
        if (!recipient) continue;

        const message = await this.compose(
          {
            title: list.title,
            startsAt: occurrenceAt,
            allDay: list.dueAllDay ?? false,
            reminderMinutesBefore: list.reminderMinutesBefore ?? 0,
            timezone: recipient.timezone,
          },
          recipient,
        );
        // Le calendrier en vue Todo, sur le jour de la liste : c'est là qu'on la lit avec ses voisines
        // (Yann, 12 décembre), et non l'onglet « Mes listes » qui ne montre pas la date.
        const link: ReminderLink = {
          label: "Voir la liste",
          path: `/calendar?view=todo&day=${calendarDateIn(new Date(occurrenceAt), recipient.timezone)}`,
        };
        const slot = {
          label: `liste ${list.id}`,
          claim: (channel: ReminderChannel) =>
            this.reminders.claimList(list.id, occurrenceAt, channel),
          release: (channel: ReminderChannel) =>
            this.reminders.releaseList(list.id, occurrenceAt, channel),
        };

        if (recipient.remindInChannel) {
          await this.deliver(run, slot, "assistant_channel", () =>
            this.reminders.postInChannel(list.userId, withLink(message, link)),
          );
        }
        if (recipient.remindByEmail && recipient.email) {
          const mailTo = recipient.email;
          await this.deliver(run, slot, "email", () =>
            this.sendEmail({ to: mailTo, message, link }),
          );
        }
      }
    } catch (error) {
      run.failed += 1;
      logger.warn(
        SCOPE,
        `Rappels de listes interrompus : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      );
    }

    return run;
  }

  /**
   * La phrase du rappel, écrite une seule fois pour le canal et l'e-mail.
   *
   * Le rédacteur peut échouer — panne, délai, phrase sans l'heure : le rappel
   * part alors en phrase fixe. Un rappel ne se perd jamais pour une question de style.
   */
  private async compose(
    input: ReminderMessageInput,
    recipient: Pick<ReminderRecipient, "displayName" | "assistantName" | "memory">,
  ): Promise<string> {
    if (!this.write) return reminderMessage(input);

    try {
      return await this.write(input, {
        displayName: recipient.displayName,
        assistantName: recipient.assistantName,
        memory: recipient.memory,
      });
    } catch (error) {
      logger.warn(
        SCOPE,
        `Rappel en phrase fixe, rédaction impossible : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      );
      return reminderMessage(input);
    }
  }

  /** Listes à rappeler ; une lecture qui échoue donne zéro liste, pas une panne. */
  private async remindableLists(from: Date, to: Date): Promise<RemindableList[]> {
    try {
      return await this.reminders.findRemindableLists(from, to);
    } catch (error) {
      logger.warn(
        SCOPE,
        `Lecture des listes à rappeler impossible : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      );
      return [];
    }
  }

  private async deliver(
    run: ReminderRun,
    slot: {
      label: string;
      claim: (channel: ReminderChannel) => Promise<boolean>;
      release: (channel: ReminderChannel) => Promise<void>;
    },
    channel: ReminderChannel,
    send: () => Promise<void>,
  ): Promise<void> {
    if (!(await slot.claim(channel))) return;

    try {
      await send();
      run.sent += 1;
    } catch (error) {
      run.failed += 1;
      logger.warn(
        SCOPE,
        `Rappel (${channel}) non envoyé pour ${slot.label} : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      );
      // Rendre la réservation, sans quoi le rappel ne serait jamais retenté.
      await slot.release(channel).catch((releaseError: unknown) => {
        logger.warn(
          SCOPE,
          `Réservation non rendue pour ${slot.label} : ${releaseError instanceof Error ? releaseError.message : "erreur inconnue"}`,
        );
      });
    }
  }
}
