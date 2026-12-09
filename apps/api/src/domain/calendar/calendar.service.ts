import type {
  CalendarEntry,
  CalendarEvent,
  CalendarRange,
  CreateCalendarEvent,
  UpdateCalendarEvent,
} from "@jc/domain";
import { httpError } from "../../core/http.js";
import type { ITaskRepository } from "../task/task.repository.interface.js";
import type { IUserRepository } from "../user/user.repository.interface.js";
import { timezoneOf } from "../user/user-timezone.js";
import type { WorkspaceEventService } from "../workspace-event/workspace-event.service.js";
import type { ICalendarRepository } from "./calendar.repository.interface.js";
import { occurrencesInRange } from "./occurrences.js";

export class CalendarService {
  /**
   * `taskLists` : un service `domain/` qui en consulte un autre directement
   * (au lieu de passer par `feature/`), comme `TaskService` le fait dans
   * l'autre sens avec `ICalendarRepository`. Le lien qu'il sert à
   * maintenir — `task_lists.event_id` — appartient à la todoliste, pas au
   * rendez-vous, mais c'est bien depuis la fiche du rendez-vous que
   * l'utilisateur peut aussi déplacer la date des deux à la fois (A.3).
   */
  constructor(
    private readonly events: ICalendarRepository,
    private readonly taskLists: ITaskRepository,
    /** Événements des conversations d'espace de l'appelant, fusionnés dans la vue (lot 8). */
    private readonly workspaceEvents: WorkspaceEventService,
    /** Pour lire les séries à l'heure murale du fuseau de l'utilisateur. */
    private readonly users: IUserRepository,
  ) {}

  /**
   * Événements de la fenêtre demandée.
   *
   * Les séries récurrentes sont dépliées en occurrences (A.11) : l'utilisateur
   * lit ses jeudis à 18h dans la vue, pas la règle qui les produit.
   */
  async list(range: CalendarRange, userId: string, accessToken: string): Promise<CalendarEntry[]> {
    const [own, shared, timeZone] = await Promise.all([
      this.events.findInRange(range, accessToken),
      this.workspaceEvents.listForCalendar(range, accessToken),
      timezoneOf(this.users, userId, accessToken),
    ]);
    // Une seule chronologie : l'utilisateur lit sa journée, pas deux agendas.
    return [
      ...own.flatMap((event) =>
        occurrencesInRange(event, range, timeZone).map((occurrence) => ({
          ...occurrence,
          space: null,
        })),
      ),
      ...shared,
    ].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  }

  // `async` malgré l'absence d'`await` : la validation lève, et une méthode
  // qui annonce une promesse doit la rejeter plutôt qu'échouer avant de la
  // rendre — sinon l'appelant devrait l'entourer d'un try/catch en plus.
  async create(
    userId: string,
    input: CreateCalendarEvent,
    accessToken: string,
  ): Promise<CalendarEvent> {
    assertOrderedRange(input.startsAt, input.endsAt ?? null);
    return this.events.create(userId, input, accessToken);
  }

  /**
   * Modifie un événement.
   *
   * Le contrôle de cohérence porte sur l'événement tel qu'il sera après la
   * modification, et non sur le seul patch : avancer la fin d'un rendez-vous
   * sans toucher à son début doit être refusé si elle passe devant lui.
   */
  async update(
    id: string,
    patch: UpdateCalendarEvent,
    accessToken: string,
  ): Promise<CalendarEvent> {
    const existing = await this.events.findById(id, accessToken);
    if (!existing) throw httpError(404, "Événement introuvable.");

    assertOrderedRange(
      patch.startsAt ?? existing.startsAt,
      patch.endsAt !== undefined ? patch.endsAt : existing.endsAt,
    );

    const updated = await this.events.update(id, patch, accessToken);

    // La liste ne le sait pas tant qu'on ne le lui dit pas : sans ce geste,
    // la fiche du rendez-vous et la todoliste qu'il représente divergent en
    // silence dès qu'on déplace ou renomme l'un des deux depuis l'agenda.
    if (patch.startsAt !== undefined || patch.allDay !== undefined || patch.title !== undefined) {
      await this.syncLinkedTaskList(id, updated, accessToken);
    }

    return updated;
  }

  /**
   * Répercute sur la todoliste rattachée ce que le rendez-vous vient de dire
   * d'elle (A.3) : son intitulé, sa date, et si celle-ci vise la journée.
   *
   * Sans effet pour l'immense majorité des événements, qui ne représentent
   * aucune liste — la lecture reste donc silencieuse plutôt que de faire
   * échouer la modification du rendez-vous.
   */
  private async syncLinkedTaskList(
    eventId: string,
    event: CalendarEvent,
    accessToken: string,
  ): Promise<void> {
    const list = await this.taskLists.findByEventId(eventId, accessToken);
    if (!list) return;

    await this.taskLists.updateList(
      list.id,
      { title: event.title, dueAt: event.startsAt, dueAllDay: event.allDay },
      accessToken,
    );
  }

  /**
   * Supprime un rendez-vous.
   *
   * La todoliste qu'il représentait, le cas échéant, garde son échéance : la
   * clé étrangère se contente de la détacher. Libérer le créneau n'annule pas
   * ce qu'il restait à faire ce jour-là.
   */
  async delete(id: string, accessToken: string): Promise<void> {
    const existing = await this.events.findById(id, accessToken);
    if (!existing) throw httpError(404, "Événement introuvable.");
    await this.events.delete(id, accessToken);
  }
}

/**
 * Doublon volontaire de la contrainte `calendar_events_range_valid`.
 *
 * La base reste le garde-fou ultime, quel que soit le chemin d'écriture, mais
 * elle ne sait rendre qu'une erreur Postgres brute — donc un 500 opaque. Un
 * 400 lisible ici vaut mieux pour le formulaire qui a produit la saisie.
 */
function assertOrderedRange(startsAt: string, endsAt: string | null): void {
  if (endsAt !== null && new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
    throw httpError(400, "La fin de l'événement doit suivre son début.");
  }
}
