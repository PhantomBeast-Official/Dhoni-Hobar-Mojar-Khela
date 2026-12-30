import type { TableModel } from "./model";

/** Whole seconds left on the phase clock from the last server snapshot. */
export function secondsLeft(model: TableModel): number | null {
  if (model.deadlineAt === null || model.serverNow === null) return null;
  return Math.max(0, Math.ceil((model.deadlineAt - model.serverNow) / 1000));
}
