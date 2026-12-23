import { create } from "zustand";

import { uid } from "@/lib/boss/fmt";

import type { FrameMessage } from "./page";

type Level = Extract<FrameMessage, { type: "log" }>["level"] | "input";
/** What the open preview printed, and a way to talk to it. Kept only while the page is open. */
export const useConsole = create<{
  lines: { id: string; level: Level; text: string }[];
  html: string;
  send: ((message: { run?: string; look?: boolean }) => void) | null;
}>()(() => ({ lines: [], html: "", send: null }));

export const printLine = (level: Level, text: string) =>
  useConsole.setState((s) => ({ lines: [...s.lines, { id: uid(), level, text }].slice(-300) }));
