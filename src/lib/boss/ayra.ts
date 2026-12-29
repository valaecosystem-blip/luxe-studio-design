import { addDays, format, nextDay, set, type Day } from "date-fns";

import { dayKey, dayTime, day, money, nowIso, uid } from "./fmt";
import { memoriesFor } from "./memory";
import { MODULES } from "./modules";
import { newTask, useBoss } from "./store";
import type { Agent, Invoice, Meeting, State } from "./types";

/**
 * AYRA's set commands. She does exactly what a sentence below matches and says so
 * when it matches nothing: no invented answers, no invented progress.
 */
export type Intent =
  | { type: "open"; view: string }
  | { type: "task"; title: string; agentId: string; due: string }
  | { type: "meeting"; title: string; at: string }
  | { type: "agentPower"; agentId: string; on: boolean }
  | { type: "remember"; text: string }
  | { type: "recall"; query: string }
  | { type: "refund"; number: string }
  | { type: "pay"; amount: number; to: string }
  | { type: "invoice"; client: string; amount: number }
  | { type: "restart" }
  | { type: "waiting" }
  | { type: "brief" }
  | { type: "help" }
  | { type: "unknown" };

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Reads "tomorrow at 4pm" out of a sentence and returns what is left. */
export function parseWhen(text: string, now: Date) {
  let date: Date | null = null;
  let hours: number | null = null;
  let minutes = 0;
  let rest = text;
  const dayMatch = rest.match(
    new RegExp(`\\b(?:(?:by|on|for|next)\\s+)?(today|tomorrow|${DAYS.join("|")})\\b`, "i"),
  );
  if (dayMatch?.[1]) {
    const word = dayMatch[1].toLowerCase();
    date =
      word === "today"
        ? now
        : word === "tomorrow"
          ? addDays(now, 1)
          : nextDay(now, DAYS.indexOf(word) as Day);
    rest = rest.replace(dayMatch[0], " ");
  }
  const timeMatch =
    rest.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) ??
    rest.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\b/i);
  if (timeMatch?.[1]) {
    const h = Number(timeMatch[1]);
    const half = timeMatch[3]?.toLowerCase();
    if (h < 24) {
      hours = half === "pm" && h < 12 ? h + 12 : half === "am" && h === 12 ? 0 : h;
      minutes = Number(timeMatch[2] ?? 0);
      rest = rest.replace(timeMatch[0], " ");
    }
  }
  return { date, hours, minutes, rest: rest.replace(/\s+/g, " ").trim() };
}

const clean = (t: string) => {
  const s = t
    .replace(/^(?:to|for|about|called|named|with|:)\s+/i, "")
    .replace(/[.\s]+$/, "")
    .trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const amountOf = (t: string) => Number(t.replace(/[^\d.]/g, ""));

export function parse(
  input: string,
  agents: Pick<Agent, "id" | "name">[],
  now = new Date(),
): Intent {
  const text = input
    .trim()
    .replace(/^(?:hey |hi |ok )?ayra[,\s]+/i, "")
    .replace(/^please\s+/i, "");
  const low = text.toLowerCase();
  const named = (s: string) =>
    agents.find((a) => new RegExp(`\\b${a.name.replace(/[^\w ]/g, "")}\\b`, "i").test(s));
  let m: RegExpMatchArray | null;

  if (/^(help|what can you do)/.test(low)) return { type: "help" };
  if (/\b(restart|recover)\b.*\bsystem\b|\bsystem\b.*\b(restart|recover)\b/.test(low))
    return { type: "restart" };
  if ((m = text.match(/^(?:remember|note)(?: that)?\s+(.+)/i)))
    return { type: "remember", text: clean(m[1] ?? "") };
  if ((m = text.match(/^(?:what do you (?:remember|know)|recall)(?: about)?\s*(.*?)\??$/i)))
    return { type: "recall", query: (m[1] ?? "").trim() };
  // Work for someone comes first: the task itself may say "plan", "invoice" or "refund".
  const asked = text.match(/^(?:ask|tell)\s+(\w+)\s+(?:to\s+)?(.+)/i);
  const added = text.match(/^(?:add|create|new|make)\s+(?:an?\s+)?task\s*(.*)/i);
  if (asked && named(asked[1] ?? "")) {
    const w = parseWhen(asked[2] ?? "", now);
    return {
      type: "task",
      title: clean(w.rest),
      agentId: named(asked[1] ?? "")?.id ?? "",
      due: w.date ? dayKey(w.date) : "",
    };
  }
  if (added) {
    const w = parseWhen(added[1] ?? "", now);
    const who = agents.find((a) => new RegExp(`\\bfor ${a.name}$`, "i").test(w.rest));
    const title = clean(who ? w.rest.replace(new RegExp(`\\s*for ${who.name}$`, "i"), "") : w.rest);
    return title
      ? { type: "task", title, agentId: who?.id ?? "", due: w.date ? dayKey(w.date) : "" }
      : { type: "open", view: "tasks/board" };
  }
  if ((m = text.match(/\brefund\b.*?\b([a-z]+-\d+)\b/i)))
    return { type: "refund", number: (m[1] ?? "").toUpperCase() };
  if ((m = text.match(/^pay\s+([^\d]{0,4}[\d,.]+)\s+to\s+(.+)/i)))
    return { type: "pay", amount: amountOf(m[1] ?? ""), to: clean(m[2] ?? "") };
  if ((m = text.match(/^pay\s+(.+?)\s+([^\w\s]?\s?[\d,.]+)$/i)))
    return { type: "pay", amount: amountOf(m[2] ?? ""), to: clean(m[1] ?? "") };
  if ((m = text.match(/\binvoice\s+(?:for\s+)?(.+?)\s+(?:for\s+|of\s+)?([^\w\s]?\s?[\d,.]*\d)$/i)))
    return { type: "invoice", client: clean(m[1] ?? ""), amount: amountOf(m[2] ?? "") };
  if (
    (m = low.match(
      /\b(?:turn|switch)\s+(on|off)\b|\b(?:turn|switch)\b.*\b(on|off)$|^(pause|stop|start)\b/,
    ))
  ) {
    const who = named(text);
    const word = m[1] ?? m[2] ?? m[3];
    if (who) return { type: "agentPower", agentId: who.id, on: word === "on" || word === "start" };
  }
  if (
    (m = text.match(
      /^(?:(?:can|could) you\s+)?(?:(?:schedule|book|set up)\b(?:\s+an?|\s+the)?\s*(?:meeting|call)?|plan\s+(?:an?\s+|the\s+)?(?:meeting|call)\b)\s*(.*)/i,
    ))
  ) {
    const w = parseWhen(m[1] ?? "", now);
    const at = set(w.date ?? addDays(now, 1), {
      hours: w.hours ?? 10,
      minutes: w.minutes,
      seconds: 0,
      milliseconds: 0,
    });
    return { type: "meeting", title: clean(w.rest) || "Meeting", at: at.toISOString() };
  }
  if (/\b(waiting|pending|need my|needs my)\b/.test(low)) return { type: "waiting" };
  if (/\b(brief|status|summary|how are (things|we)|what'?s happening)\b/.test(low))
    return { type: "brief" };
  if (/^(open|show|go to|take me to|see)\b/.test(low) || low.split(" ").length <= 2) {
    if (/\b(home|overview|dashboard)\b/.test(low)) return { type: "open", view: "home" };
    if (/\b(preferences|settings|profile)\b/.test(low))
      return { type: "open", view: "preferences" };
    if (/\blicen[cs]es?\b/.test(low)) return { type: "open", view: "finance/licences" };
    for (const mod of MODULES)
      for (const sub of mod.subs)
        if (low.includes(sub.name.toLowerCase()) && sub.name.length > 5)
          return { type: "open", view: `${mod.id}/${sub.id}` };
    const mod = MODULES.find((x) => x.words.some((w) => low.includes(w)));
    if (mod) return { type: "open", view: mod.id };
  }
  return { type: "unknown" };
}

export function briefing(s: State) {
  const pending = s.approvals.filter((a) => a.status === "pending").length;
  const open = s.tasks.filter((t) => t.status !== "done");
  const stuck = open.filter((t) => t.status === "failed" || t.status === "blocked").length;
  const next = s.meetings
    .filter((m) => !m.held && m.at >= nowIso())
    .sort((a, b) => a.at.localeCompare(b.at))[0];
  const n = (c: number, one: string, many: string) =>
    `${c === 0 ? "no" : c} ${c === 1 ? one : many}`;
  return [
    `You have ${n(pending, "request", "requests")} waiting and ${n(open.length, "open task", "open tasks")}${stuck ? `, ${stuck} of them stuck` : ""}.`,
    `${s.agents.filter((a) => a.on).length} of ${s.agents.length} agents are on.`,
    next ? `Next meeting: ${next.title}, ${dayTime(next.at)}.` : "No meetings are coming up.",
    s.examples ? "This includes example records." : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export type Answer = { reply: string; view?: string };

/** Carries out one sentence. Money and restarts always go to Approvals first. */
export function answer(input: string, whoId = "ayra"): Answer {
  const s = useBoss.getState();
  const intent = parse(input, s.agents);
  // The agent the Boss is working with, when it isn't AYRA herself.
  const partner = s.agents.find((a) => a.id === whoId);
  if (partner && intent.type === "task" && !intent.agentId) intent.agentId = partner.id;
  const readOnly = ["open", "brief", "help", "waiting", "recall", "restart", "unknown"].includes(
    intent.type,
  );
  if (!s.power.system && !readOnly) {
    return {
      reply: "The system is off, so I can't change anything. Turn it on in Power Control first.",
      view: "power/switches",
    };
  }
  const off = (id: keyof State["power"]["modules"], name: string): Answer | null =>
    s.power.modules[id]
      ? null
      : { reply: `${name} is switched off in Power Control.`, view: "power/switches" };

  switch (intent.type) {
    case "open":
      return { reply: "Here it is.", view: intent.view };
    case "brief":
      return { reply: briefing(s) };
    case "waiting": {
      const list = s.approvals.filter((a) => a.status === "pending");
      const first = list[0];
      return first
        ? {
            reply: `${list.length} waiting. The newest is: ${first.title}.`,
            view: "approvals/pending",
          }
        : { reply: "Nothing is waiting for you." };
    }
    case "task": {
      const blocked = off("tasks", "Tasks & Workflows");
      if (blocked) return blocked;
      const who = s.agents.find((a) => a.id === intent.agentId);
      if (who && !who.on)
        return {
          reply: `${who.name} is off. Turn ${who.name} on first, or give this to someone else.`,
        };
      const task = newTask({ title: intent.title, owner: intent.agentId, due: intent.due });
      if (s.rules.tasks) {
        s.request({
          title: `New task: ${task.title}`,
          kind: "agent",
          from: "AYRA",
          detail: "Your rules ask me to check before I add a task.",
          effect: { type: "task", task },
        });
        return {
          reply: "Your rules say I need your approval for that. It's waiting for you.",
          view: "approvals/pending",
        };
      }
      s.change(
        "tasks",
        `Added task "${task.title}"${who ? ` for ${who.name}` : ""}`,
        (d) => void d.tasks.unshift(task),
        "info",
        "AYRA",
      );
      return {
        reply: `Added "${task.title}"${who ? ` for ${who.name}` : ""}${task.due ? `, due ${day(task.due).toLowerCase()}` : ""}. It's in the queue.`,
        view: "tasks/board",
      };
    }
    case "meeting": {
      const blocked = off("meetings", "Meetings Center");
      if (blocked) return blocked;
      const meeting: Meeting = {
        id: uid(),
        title: intent.title,
        at: intent.at,
        minutes: 30,
        guests: [],
        agenda: "",
        notes: "",
        decisions: [],
        actions: [],
        held: false,
      };
      if (s.rules.meetings) {
        s.request({
          title: `Meeting: ${meeting.title}`,
          kind: "agent",
          from: "AYRA",
          detail: dayTime(meeting.at),
          effect: { type: "meeting", meeting },
        });
        return {
          reply: "Your rules say I need your approval for meetings. It's waiting for you.",
          view: "approvals/pending",
        };
      }
      s.change(
        "meetings",
        `Scheduled "${meeting.title}"`,
        (d) => void d.meetings.push(meeting),
        "info",
        "AYRA",
      );
      return {
        reply: `"${meeting.title}" is on your calendar: ${dayTime(meeting.at)}. No invitations were sent.`,
        view: "meetings/calendar",
      };
    }
    case "agentPower": {
      const who = s.agents.find((a) => a.id === intent.agentId);
      if (!who) return { reply: "I don't know that agent." };
      if (who.on === intent.on)
        return { reply: `${who.name} is already ${intent.on ? "on" : "off"}.` };
      if (intent.on && s.rules.agentStart) {
        s.request({
          title: `Turn ${who.name} on`,
          kind: "critical",
          from: "AYRA",
          detail: `${who.name} handles ${who.role.toLowerCase()}.`,
          effect: { type: "agentOn", agentId: who.id },
        });
        return {
          reply: `Starting an agent needs your approval. ${who.name}'s request is waiting for you.`,
          view: "approvals/pending",
        };
      }
      s.change(
        "power",
        `Turned ${who.name} ${intent.on ? "on" : "off"}`,
        (d) => {
          const a = d.agents.find((x) => x.id === who.id);
          if (a) a.on = intent.on;
        },
        "info",
        "AYRA",
      );
      return { reply: `${who.name} is ${intent.on ? "on" : "off"}.` };
    }
    case "remember":
      if (!s.brainOn)
        return {
          reply: "BRAIN is off, so I'm not saving anything. Turn it on to let me remember.",
        };
      s.change(
        "system",
        `Saved a memory for ${partner?.name ?? "AYRA"}`,
        (d) =>
          void d.memories.unshift({
            id: uid(),
            scope: partner?.id ?? "ayra",
            text: intent.text,
            at: nowIso(),
            shared: [],
          }),
        "info",
        "AYRA",
      );
      return { reply: `${partner ? `${partner.name} will` : "I'll"} remember: ${intent.text}.` };
    case "recall": {
      if (!s.brainOn) return { reply: "BRAIN is off, so I can't look at my memories." };
      const q = intent.query.toLowerCase();
      const hits = memoriesFor(s.memories, partner?.id ?? "ayra").filter((m) =>
        m.text.toLowerCase().includes(q),
      );
      return {
        reply: hits.length
          ? hits
              .slice(0, 4)
              .map((h) => h.text)
              .join(". ") + "."
          : `${partner ? `${partner.name} has` : "I have"} nothing saved about that.`,
      };
    }
    case "refund": {
      const blocked = off("finance", "Finance & Billing");
      if (blocked) return blocked;
      const inv = s.invoices.find((i) => i.number === intent.number);
      if (!inv)
        return { reply: `I can't find invoice ${intent.number}.`, view: "finance/invoices" };
      if (inv.status !== "paid")
        return { reply: `${inv.number} isn't paid, so there is nothing to refund.` };
      requestRefund(inv, "AYRA");
      return {
        reply: `Refunds need your approval. ${inv.number} is waiting for you.`,
        view: "approvals/pending",
      };
    }
    case "pay": {
      const blocked = off("finance", "Finance & Billing");
      if (blocked) return blocked;
      if (!intent.amount) return { reply: "How much should I pay? Try: pay 5000 to Anita." };
      s.request({
        title: `Pay ${intent.to}`,
        kind: "financial",
        from: "AYRA",
        amount: intent.amount,
        detail: "Recorded in Payments once you approve. No bank is connected.",
        effect: { type: "pay", to: intent.to, amount: intent.amount },
      });
      return {
        reply: `Payments need your approval. ${money(intent.amount, s.currency)} to ${intent.to} is waiting for you.`,
        view: "approvals/pending",
      };
    }
    case "invoice": {
      const blocked = off("finance", "Finance & Billing");
      if (blocked) return blocked;
      const number = nextInvoiceNumber(s.invoices);
      s.change(
        "finance",
        `Drafted ${number} for ${intent.client}`,
        (d) =>
          void d.invoices.unshift({
            id: uid(),
            number,
            client: intent.client,
            item: "Services",
            amount: intent.amount,
            due: dayKey(addDays(new Date(), 14)),
            status: "draft",
          }),
        "info",
        "AYRA",
      );
      return {
        reply: `${number} for ${intent.client} is drafted at ${money(intent.amount, s.currency)}. Nothing was sent.`,
        view: "finance/invoices",
      };
    }
    case "restart":
      if (s.power.system && !s.power.emergency) return { reply: "The system is already running." };
      s.request({
        title: "Restart the system",
        kind: "critical",
        from: "AYRA",
        detail: "Turns the system on and restores the agents that were running.",
        effect: { type: "restart" },
      });
      return {
        reply: "A restart needs your approval. It's waiting for you.",
        view: "approvals/pending",
      };
    case "help":
      return {
        reply: `I can open any page, add tasks, plan meetings, draft invoices, turn agents on or off, remember things and brief you. In the Agent Browser I open websites, create projects and files, show the preview and save versions. Try: "ask Nova to call new leads by ${format(addDays(new Date(), 2), "EEEE")}".`,
      };
    case "unknown":
      if (partner)
        return {
          reply: `${partner.name} follows set commands only until you log in under Key and pick an AI brain. To give ${partner.name} work, say "add task" and what it is.`,
        };
      return {
        reply:
          'For open conversation, log in under Key and pick an AI brain under Brain. For now I follow set commands. Say "help" to hear them.',
      };
  }
}

export function requestRefund(inv: Invoice, from?: string) {
  const s = useBoss.getState();
  s.request({
    title: `Refund ${inv.number} to ${inv.client}`,
    kind: "financial",
    detail: inv.item,
    amount: inv.amount,
    effect: { type: "refund", invoiceId: inv.id },
    ...(from ? { from } : {}),
    ...(inv.example ? { example: true } : {}),
  });
}

export function nextInvoiceNumber(invoices: Invoice[]) {
  const top = invoices.reduce((n, i) => {
    const m = i.number.match(/^SV-(\d+)$/);
    return Math.max(n, Number(m?.[1] ?? 0));
  }, 1000);
  return `SV-${top + 1}`;
}
