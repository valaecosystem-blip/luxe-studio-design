import type { Memory } from "./types";

/** What one agent may read: its own memories, and those the Boss shared with it. */
export const memoriesFor = (memories: Memory[], who: string) =>
  memories.filter((m) => m.scope === who || m.shared.includes(who));
