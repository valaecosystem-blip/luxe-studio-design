import { addDays, addMonths, addWeeks } from "date-fns";

import type { Repeat, Task } from "./types";

const STEP = { day: addDays, week: addWeeks, month: addMonths };

/** The next time a repeating task runs, skipping any turns that were missed. */
export function nextRun(at: string, repeat: Exclude<Repeat, "once">, now: Date) {
  const start = new Date(at);
  let n = 1;
  while (STEP[repeat](start, n) <= now) n += 1;
  return STEP[repeat](start, n).toISOString();
}

export const dueTasks = (tasks: Task[], now: Date) =>
  tasks.filter((t) => t.run && !t.run.paused && t.status === "queued" && new Date(t.run.at) <= now);
