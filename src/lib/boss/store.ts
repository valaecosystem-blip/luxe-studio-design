import { create } from "zustand";
import { persist } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";

import { exampleRecords } from "./examples";
import { dayKey, nowIso, uid } from "./fmt";
import { exampleLicences } from "./licence";
import { MODULES } from "./modules";
import type {
  Access,
  Agent,
  Approval,
  Effect,
  EventModule,
  Level,
  ModuleId,
  Role,
  State,
  Task,
  TaskStatus,
} from "./types";

/**
 * The only place the Boss Panel reads or writes saved data. Everything lives in
 * this browser until a backend is connected; swap the persistence here.
 */

const agent = (
  id: string,
  name: string,
  role: string,
  skills: string[],
  scope: ModuleId[],
): Agent => ({
  id,
  name,
  role,
  on: true,
  skills: Object.fromEntries(skills.map((s) => [s, true])),
  tools: {},
  scope,
});

const role = (
  id: string,
  name: string,
  base: Access,
  extra: Partial<Record<ModuleId, Access>> = {},
): Role => ({
  id,
  name,
  access: {
    ...(Object.fromEntries(MODULES.map((m) => [m.id, base])) as Record<ModuleId, Access>),
    ...extra,
  },
});

export const initialState = (): State => ({
  bossName: "Boss",
  talkTo: "ayra",
  browser: {
    on: true,
    projects: [],
    projectId: "",
    tabs: [],
    active: { main: "", split: "" },
    focus: "main",
    tool: null,
    dock: null,
    saved: [],
    ext: { lines: true, wrap: true, complete: true, check: true, tidy: false },
    jobs: [],
  },
  currency: "INR",
  agents: [
    agent("nova", "Nova", "Sales", ["Write messages", "Research"], ["finance", "tasks"]),
    agent("ledger", "Ledger", "Finance", ["Bookkeeping", "Reporting"], ["finance", "reports"]),
    agent("orbit", "Orbit", "Operations", ["Planning", "Reporting"], ["tasks", "meetings"]),
    agent("pixel", "Pixel", "Design", ["Design", "Research"], ["tasks"]),
    agent("forge", "Forge", "Development", ["Build software"], ["tasks", "monitor"]),
    agent("halo", "Halo", "Customer support", ["Customer replies"], ["tasks"]),
  ],
  links: [],
  people: [],
  roles: [
    role("super", "Super Admin", "manage"),
    role("manager", "Manager", "view", { meetings: "manage", tasks: "manage", power: "none" }),
    role("finance", "Finance", "none", { finance: "manage", reports: "view", approvals: "view" }),
    role("viewer", "Viewer", "none", { reports: "view", meetings: "view" }),
  ],
  departments: [
    { id: "management", name: "Management", modules: MODULES.map((m) => m.id) },
    { id: "accounts", name: "Accounts", modules: ["finance", "reports"] },
    { id: "delivery", name: "Delivery", modules: ["tasks", "meetings"] },
  ],
  power: {
    system: true,
    emergency: false,
    modules: Object.fromEntries(MODULES.map((m) => [m.id, true])) as Record<ModuleId, boolean>,
    paused: [],
  },
  rules: { agentStart: true, meetings: false, tasks: false },
  workflows: { rejected: true, overdue: true, actions: true, retry: false },
  approvals: [],
  transactions: [],
  invoices: [],
  subscriptions: [],
  licences: [],
  meetings: [],
  tasks: [],
  keyOn: true,
  brainOn: true,
  keys: [],
  memories: [],
  events: [],
  errors: [],
  chat: [],
  brain: "cloud",
  clearedAt: "",
  logClearedAt: "",
  seenAt: "",
  examples: false,
  tabs: ["home"],
  prefs: {
    side: "left",
    ayraOpen: true,
    auto: true,
    running: true,
    sound: false,
    volume: 40,
    voice: true,
    motion: true,
  },
});

function log(s: State, module: EventModule, text: string, level: Level = "info", actor?: string) {
  s.events.unshift({ id: uid(), at: nowIso(), actor: actor ?? s.bossName, module, text, level });
}

export function newTask(input: Pick<Task, "title"> & Partial<Task>): Task {
  return {
    id: uid(),
    owner: "",
    due: "",
    after: "",
    status: "queued",
    retries: 0,
    createdAt: nowIso(),
    ...input,
  };
}

export const ownerName = (s: State, id: string) =>
  s.agents.find((a) => a.id === id)?.name ??
  s.people.find((p) => p.id === id)?.name ??
  "No one yet";

/** Why a task may not move to a status, or null when it may. */
export function moveBlocker(task: Task, to: TaskStatus, tasks: Task[]): string | null {
  const before = tasks.find((t) => t.id === task.after);
  if (to === "doing" && before && before.status !== "done") {
    return `This waits for "${before.title}" to be finished first.`;
  }
  if (to === "done" && task.status !== "review") return "Check the result before you mark it done.";
  return null;
}

function applyEffect(s: State, effect: Effect, from: string) {
  switch (effect.type) {
    case "refund": {
      const inv = s.invoices.find((i) => i.id === effect.invoiceId);
      if (!inv || inv.status !== "paid") return;
      inv.status = "refunded";
      s.transactions.unshift({
        id: uid(),
        type: "out",
        label: `Refund ${inv.number}, ${inv.client}`,
        category: "Refund",
        amount: inv.amount,
        date: dayKey(new Date()),
        ...(inv.example ? { example: true } : {}),
      });
      log(s, "finance", `Recorded refund of ${inv.number} for ${inv.client}`, "good", from);
      return;
    }
    case "pay":
      s.transactions.unshift({
        id: uid(),
        type: "out",
        label: `Payment to ${effect.to}`,
        category: "Payment",
        amount: effect.amount,
        date: dayKey(new Date()),
      });
      log(s, "finance", `Recorded payment to ${effect.to}`, "good", from);
      return;
    case "agentOn": {
      const a = s.agents.find((x) => x.id === effect.agentId);
      if (!a) return;
      a.on = true;
      log(s, "power", `Turned ${a.name} on`, "good", from);
      return;
    }
    case "restart":
      recoverSystem(s, from);
      return;
    case "task":
      s.tasks.unshift(effect.task);
      log(s, "tasks", `Added task "${effect.task.title}"`, "info", from);
      return;
    case "meeting":
      s.meetings.push(effect.meeting);
      log(s, "meetings", `Scheduled "${effect.meeting.title}"`, "info", from);
      return;
    case "fileJob":
      s.browser.jobs.push(effect.job);
  }
}

function recoverSystem(s: State, actor?: string) {
  s.power.emergency = false;
  s.power.system = true;
  for (const a of s.agents) if (s.power.paused.includes(a.id)) a.on = true;
  s.power.paused = [];
  log(s, "power", "System restarted and earlier agents restored", "good", actor);
}

type Actions = {
  /** Change saved data and write one line to the audit history. */
  change: (
    module: EventModule,
    text: string,
    fn: (s: State) => void,
    level?: Level,
    actor?: string,
  ) => void;
  /** Change saved data without a history line, for view settings. */
  quiet: (fn: (s: State) => void) => void;
  request: (input: Pick<Approval, "title" | "kind" | "detail"> & Partial<Approval>) => void;
  decide: (id: string, status: "approved" | "rejected" | "changes", note: string) => void;
  resend: (id: string) => void;
  moveTask: (id: string, to: TaskStatus) => string | null;
  handOff: (id: string, to: string) => string | null;
  killSwitch: () => void;
  recover: () => void;
  setExamples: (on: boolean) => void;
  /** Checks for overdue invoices and runs the matching automation. */
  sweep: () => void;
  reset: () => void;
};

export const useBoss = create<State & Actions>()(
  persist(
    immer((set, get) => ({
      ...initialState(),
      change: (module, text, fn, level, actor) =>
        set((s) => {
          fn(s);
          log(s, module, text, level, actor);
        }),
      quiet: (fn) =>
        set((s) => {
          fn(s);
        }),
      request: (input) =>
        set((s) => {
          const a: Approval = {
            id: uid(),
            from: s.bossName,
            status: "pending",
            note: "",
            createdAt: nowIso(),
            ...input,
          };
          s.approvals.unshift(a);
          log(s, "approvals", `Asked for approval: ${a.title}`, "warn", a.from);
        }),
      decide: (id, status, note) =>
        set((s) => {
          const a = s.approvals.find((x) => x.id === id);
          if (!a || a.status !== "pending") return;
          a.status = status;
          a.note = note;
          a.decidedAt = nowIso();
          const verb = {
            approved: "Approved",
            rejected: "Rejected",
            changes: "Asked for changes on",
          }[status];
          log(s, "approvals", `${verb}: ${a.title}`, status === "approved" ? "good" : "info");
          if (status === "approved" && a.effect) applyEffect(s, a.effect, a.from);
          if (status === "rejected" && s.workflows.rejected) {
            s.tasks.unshift(newTask({ title: `Follow up on rejected request: ${a.title}` }));
            log(s, "tasks", `Added a follow-up task for "${a.title}"`, "info", "Automation");
          }
        }),
      resend: (id) =>
        set((s) => {
          const a = s.approvals.find((x) => x.id === id);
          if (!a || a.status !== "changes") return;
          a.status = "pending";
          delete a.decidedAt;
          log(s, "approvals", `Sent again for approval: ${a.title}`, "warn");
        }),
      moveTask: (id, to) => {
        const task = get().tasks.find((t) => t.id === id);
        if (!task) return "That task no longer exists.";
        const blocker = moveBlocker(task, to, get().tasks);
        if (blocker) return blocker;
        set((s) => {
          const t = s.tasks.find((x) => x.id === id);
          if (!t) return;
          t.status = to;
          const words: Record<TaskStatus, string> = {
            queued: "back in the queue",
            doing: "started",
            blocked: "blocked",
            failed: "failed",
            review: "ready to check",
            done: "checked and done",
          };
          const level: Level =
            to === "failed" || to === "blocked" ? "warn" : to === "done" ? "good" : "info";
          log(s, "tasks", `"${t.title}" is ${words[to]}`.replace("is failed", "failed"), level);
          if (to === "failed" && s.workflows.retry && t.retries === 0) {
            t.retries = 1;
            t.status = "queued";
            log(s, "tasks", `"${t.title}" went back in the queue once`, "info", "Automation");
          }
        });
        return null;
      },
      handOff: (id, to) => {
        const s0 = get();
        const task = s0.tasks.find((t) => t.id === id);
        if (!task) return "That task no longer exists.";
        const isAgent = (x: string) => s0.agents.some((a) => a.id === x);
        const target = s0.agents.find((a) => a.id === to);
        if (target && !target.on) return `${target.name} is switched off.`;
        if (
          isAgent(task.owner) &&
          target &&
          task.owner !== to &&
          !s0.links.includes(linkId(task.owner, to))
        ) {
          return `${ownerName(s0, task.owner)} and ${target.name} can't pass work yet. Link them under Agents, Communication.`;
        }
        set((s) => {
          const t = s.tasks.find((x) => x.id === id);
          if (!t) return;
          const from = t.owner ? ownerName(s, t.owner) : "";
          t.owner = to;
          log(
            s,
            "tasks",
            `"${t.title}" ${from ? `moved from ${from} to` : "given to"} ${ownerName(s, to)}`,
          );
        });
        return null;
      },
      killSwitch: () =>
        set((s) => {
          if (s.power.emergency) return;
          s.power.paused = s.agents.filter((a) => a.on).map((a) => a.id);
          for (const a of s.agents) a.on = false;
          s.power.emergency = true;
          s.power.system = false;
          log(s, "power", "Emergency stop used. Every agent is off", "critical");
        }),
      recover: () => set((s) => recoverSystem(s)),
      setExamples: (on) =>
        set((s) => {
          if (s.examples === on) return;
          s.examples = on;
          const ex = exampleRecords();
          const keep = <T extends { example?: boolean }>(list: T[]) =>
            list.filter((r) => !r.example);
          s.approvals = [...(on ? ex.approvals : []), ...keep(s.approvals)];
          s.transactions = [...(on ? ex.transactions : []), ...keep(s.transactions)];
          s.invoices = [...(on ? ex.invoices : []), ...keep(s.invoices)];
          s.subscriptions = [...(on ? ex.subscriptions : []), ...keep(s.subscriptions)];
          s.licences = [...(on ? exampleLicences() : []), ...keep(s.licences)];
          s.meetings = [...(on ? ex.meetings : []), ...keep(s.meetings)];
          s.tasks = [...(on ? ex.tasks : []), ...keep(s.tasks)];
          s.people = [...(on ? ex.people : []), ...keep(s.people)];
          log(s, "system", on ? "Switched example records on" : "Removed all example records");
        }),
      sweep: () => {
        const today = dayKey(new Date());
        const s0 = get();
        if (!s0.workflows.overdue || !s0.power.system) return;
        if (!s0.invoices.some((i) => i.status === "sent" && i.due < today && !i.reminded)) return;
        set((s) => {
          for (const i of s.invoices) {
            if (i.status !== "sent" || i.due >= today || i.reminded) continue;
            i.reminded = true;
            s.tasks.unshift(
              newTask({
                title: `Remind ${i.client} about ${i.number}`,
                ...(i.example ? { example: true } : {}),
              }),
            );
            log(s, "tasks", `Added a reminder task for overdue ${i.number}`, "warn", "Automation");
          }
        });
      },
      reset: () => set(initialState()),
    })),
    {
      name: "software-vala-boss-panel",
      version: 1,
      skipHydration: true,
      // Preferences added later keep their starting value in panels saved before them.
      merge: (saved, now) => {
        const old = (saved ?? {}) as Partial<State>;
        return { ...now, ...old, prefs: { ...now.prefs, ...old.prefs } };
      },
    },
  ),
);

export const linkId = (a: string, b: string) => [a, b].sort().join("|");
