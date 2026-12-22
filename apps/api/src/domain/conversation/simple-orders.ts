import { parseSimpleAdd, type SimpleAdd } from "./simple-add.js";
import { parseSimpleEvent, type SimpleEvent } from "./simple-event.js";
import {
  parseSimpleShopping,
  type ShoppingContext,
  type SimpleShopping,
} from "./simple-shopping.js";
import { parseSimpleDates } from "./simple-dates.js";
import { parseSimpleMany, type SimpleMany } from "./simple-many.js";

/**
 * Un ordre simple reconnu par le serveur. Les analyseurs sont disjoints (chacun écarte les mots des
 * autres) ; tout ce qui n'est pas net rend `null` et c'est le modèle qui répond.
 */
export type SimpleOrder =
  | ({ type: "task" } & SimpleAdd)
  | ({ type: "event" } & SimpleEvent)
  | ({ type: "shopping" } & SimpleShopping)
  | ({ type: "many" } & SimpleMany);

export function readSimpleOrder(
  text: string,
  now: Date,
  timezone: string,
  context?: ShoppingContext,
): SimpleOrder | null {
  // Un même titre à plusieurs dates en journée entière : avant les autres, qui y liraient un seul jour.
  const dates = parseSimpleDates(text, now, timezone);
  if (dates) return { type: "many", ...dates };
  const task = parseSimpleAdd(text, now, timezone);
  if (task) return { type: "task", ...task };
  const event = parseSimpleEvent(text, now, timezone);
  if (event) return { type: "event", ...event };
  const shopping = parseSimpleShopping(text, context);
  if (shopping) return { type: "shopping", ...shopping };
  // Après les trois autres : « pose-moi un rendez-vous jeudi 15h : dentiste » est un cas net, les deux d'un coup aussi.
  const many = parseSimpleMany(text, now, timezone);
  if (many) return { type: "many", ...many };
  return null;
}
