import { parseSimpleAdd, type SimpleAdd } from "./simple-add.js";
import { parseSimpleEvent, type SimpleEvent } from "./simple-event.js";
import {
  parseSimpleShopping,
  type ShoppingContext,
  type SimpleShopping,
} from "./simple-shopping.js";

/**
 * Un ordre simple reconnu par le serveur. Les analyseurs sont disjoints (chacun écarte les mots des
 * autres) ; tout ce qui n'est pas net rend `null` et c'est le modèle qui répond.
 */
export type SimpleOrder =
  | ({ type: "task" } & SimpleAdd)
  | ({ type: "event" } & SimpleEvent)
  | ({ type: "shopping" } & SimpleShopping);

export function readSimpleOrder(
  text: string,
  now: Date,
  timezone: string,
  context?: ShoppingContext,
): SimpleOrder | null {
  const task = parseSimpleAdd(text, now, timezone);
  if (task) return { type: "task", ...task };
  const event = parseSimpleEvent(text, now, timezone);
  if (event) return { type: "event", ...event };
  const shopping = parseSimpleShopping(text, context);
  if (shopping) return { type: "shopping", ...shopping };
  return null;
}
