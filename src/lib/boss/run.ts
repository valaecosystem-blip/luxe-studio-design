import { doWork, parseWork } from "@/lib/browser/commands";
import { openWeb } from "@/lib/browser/workspace";

import { answer, briefing, parse, type Answer } from "./ayra";
import { askBrain, showPassword } from "./brain.functions";
import type { SentFile } from "./brain-input";
import { dayKey, nowIso, uid } from "./fmt";
import { useLink } from "./link";
import { memoriesFor } from "./memory";
import { expressionFor } from "./expression";
import { dueTasks, nextRun } from "./schedule";
import { play } from "./sound";
import { useBoss } from "./store";
import type { ChatLine, Meeting, VaultKey } from "./types";
import { currentTurn, hush, listen, speak, useAyra } from "./voice";

const LOOKING = ["open", "brief", "waiting", "recall", "help", "unknown"];
const LOGIN = /^(?:please\s+)?(?:log ?in|sign in)\s+(?:to|into|at|on)\s+(.+?)[.!]*$/i;

const isKnown = (text: string) =>
  LOGIN.test(text) ||
  !!parseWork(text) ||
  parse(text, useBoss.getState().agents).type !== "unknown";

/** Whether a sentence changes something, so Manual mode has to ask first. */
export function changesThings(text: string) {
  if (LOGIN.test(text)) return true;
  const work = parseWork(text);
  if (work) return !["site", "browser", "openFile", "preview"].includes(work.type);
  return !LOOKING.includes(parse(text, useBoss.getState().agents).type);
}

function loginNamed(name: string) {
  const q = name.toLowerCase();
  return useBoss
    .getState()
    .keys.find((k) => k.label.toLowerCase().includes(q) || k.url.toLowerCase().includes(q));
}

/** Auto works alone, except with a login whose Auto-Approve the Boss switched off. */
export function mustAsk(text: string) {
  if (!changesThings(text)) return false;
  if (!useBoss.getState().prefs.auto) return true;
  const m = text.match(LOGIN);
  return !!m && loginNamed(m[1] ?? "")?.auto === false;
}

/** Opens a saved website and puts its password on the clipboard, ready to paste. */
export async function openLogin(k: VaultKey, by?: string) {
  let copied = false;
  if (k.saved) {
    const { password } = await showPassword({ data: { id: k.id } });
    if (password)
      copied = await navigator.clipboard.writeText(password).then(
        () => true,
        () => false,
      );
  }
  openWeb(k.url, by);
  return copied;
}

async function carryOut(text: string, who: string): Promise<Answer> {
  const login = text.match(LOGIN);
  if (login) {
    const s = useBoss.getState();
    const k = loginNamed(login[1] ?? "");
    if (!s.keyOn) return { reply: "KEY is off, so I can't use any login." };
    if (!k) return { reply: `I have no saved login called ${login[1]}. Add it in Key.` };
    if (who !== "ayra" && !k.access.includes(who))
      return { reply: `This agent isn't allowed to use ${k.label}. You can allow it in Key.` };
    const copied = await openLogin(k, "AYRA");
    return {
      reply: `${k.label} is open.${copied ? " Its password is copied, so just paste it." : ""}`,
      view: "browser",
    };
  }
  const work = parseWork(text);
  return work ? doWork(work, who) : answer(text, who);
}

type Reply = Answer & { ask?: string; stuck?: boolean };

async function respond(text: string, who: string, files: SentFile[]): Promise<Reply> {
  const s = useBoss.getState();
  if (!files.length && isKnown(text))
    return mustAsk(text) ? { reply: `Shall I do this? "${text}"`, ask: text } : carryOut(text, who);
  if (s.brain === "local" || useLink.getState().state !== "boss") {
    if (files.length)
      return {
        reply: "I can't read files until my AI brain is connected. Press Connect AI Brain.",
        stuck: true,
      };
    return { ...answer(text, who), stuck: true };
  }
  const partner = s.agents.find((a) => a.id === who);
  if (partner && !partner.on) return { reply: `${partner.name} is off. Turn ${partner.name} on.` };
  // The brain needs a question first, then turns of at most this size.
  const turns = s.chat
    .filter((l) => (l.with ?? "ayra") === who && l.at > s.clearedAt)
    .slice(-12)
    .map((l) => ({ who: l.who, text: l.text.slice(0, 12_000) }));
  while (turns[0]?.who === "ayra") turns.shift();
  if (turns.at(-1)?.text !== text) turns.push({ who: "boss", text });
  const r = await askBrain({
    data: {
      agent: s.brain,
      who: partner?.name ?? "AYRA",
      facts: [
        `Today is ${new Date().toString()}.`,
        briefing(s),
        `Agents: ${s.agents.map((a) => `${a.name} (${a.role}, ${a.on ? "on" : "off"})`).join(", ")}.`,
        `Saved logins: ${s.keys.map((k) => k.label).join(", ") || "none"}.`,
        `Open tasks: ${
          s.tasks
            .filter((t) => t.status !== "done")
            .slice(0, 20)
            .map((t) => t.title)
            .join("; ") || "none"
        }.`,
      ]
        .join("\n")
        .slice(0, 6000),
      notes: s.brainOn
        ? memoriesFor(s.memories, who)
            .slice(0, 60)
            .map((m) => m.text.slice(0, 4000))
        : [],
      turns,
      files,
    },
  });
  if (!r.ok) return { reply: r.error, stuck: true };
  if (!r.command || !isKnown(r.command)) return { reply: r.reply || "I have no answer to that." };
  if (mustAsk(r.command)) return { reply: `${r.reply} Shall I do it?`.trim(), ask: r.command };
  const done = await carryOut(r.command, who);
  return { ...done, reply: `${r.reply} ${done.reply}`.trim() };
}

function post(line: Pick<ChatLine, "who" | "text"> & Partial<ChatLine>, who: string) {
  useBoss.getState().quiet((s) => {
    s.chat.push({ id: uid(), at: nowIso(), with: who, ...line });
    s.chat = s.chat.slice(-200);
  });
}

const line = (r: Reply, taskId?: string): Pick<ChatLine, "who" | "text"> & Partial<ChatLine> => ({
  who: "ayra",
  text: r.reply,
  ...(r.view ? { view: r.view } : {}),
  ...(r.ask ? { ask: { command: r.ask, state: "open", ...(taskId ? { taskId } : {}) } } : {}),
});

const failed = (e: unknown): Reply => {
  console.error(e);
  return { reply: "Something went wrong and I couldn't do that. Please try again.", stuck: true };
};

const running = () => {
  const s = useBoss.getState();
  return s.prefs.running && s.power.system;
};
const STOPPED = "I'm stopped. Press Start AYRA and I'll get to work.";

/** One message from the Boss: AYRA carries it out, replies, and may point at a page. */
export function tellAyra(
  text: string,
  open?: (view: string) => void,
  files: (SentFile & { thumb?: string })[] = [],
) {
  const said = text.trim() || (files.length ? "Please look at this." : "");
  if (!said) return;
  hush();
  const who = useBoss.getState().talkTo;
  const mine = currentTurn();
  post(
    {
      who: "boss",
      text: said,
      ...(files.length
        ? { files: files.map((f) => ({ name: f.name, ...(f.thumb ? { thumb: f.thumb } : {}) })) }
        : {}),
    },
    who,
  );
  const reaction = expressionFor(said);
  useAyra.setState({
    mode: "thinking",
    expression: reaction === "neutral" ? "thinking" : reaction,
    heard: "",
    problem: "",
  });
  window.setTimeout(async () => {
    const r: Reply = running()
      ? await respond(
          said,
          who,
          files.map(({ name, kind, data }) => ({ name, kind, data })),
        ).catch(failed)
      : { reply: STOPPED };
    post(line(r), who);
    // The Boss moved on while she worked: keep the reply, but don't talk over him.
    if (mine !== currentTurn()) return;
    play("good");
    speak(r.reply);
    if (r.view) open?.(r.view);
  }, 420);
}

/** The Boss pressed "Do it" or "No" under a question in Manual mode. */
export async function settleAsk(id: string, yes: boolean, open?: (view: string) => void) {
  const s = useBoss.getState();
  const asked = s.chat.find((l) => l.id === id);
  if (asked?.ask?.state !== "open") return;
  const { command, taskId } = asked.ask;
  s.quiet((d) => {
    const l = d.chat.find((x) => x.id === id);
    if (l?.ask) l.ask.state = yes ? "yes" : "no";
  });
  if (!yes) {
    // "No" skips this turn: a repeating task comes back at its next time, any other one waits.
    s.quiet((d) => {
      const run = d.tasks.find((t) => t.id === taskId)?.run;
      if (!run) return;
      if (run.repeat === "once") run.paused = true;
      else run.at = nextRun(run.at, run.repeat, new Date());
      run.asked = "";
    });
    return;
  }
  if (taskId) return runTask(taskId);
  const who = asked.with ?? "ayra";
  if (!running()) return post({ who: "ayra", text: STOPPED }, who);
  const r = await carryOut(command, who).catch(failed);
  post(line(r), who);
  speak(r.reply);
  if (r.view) open?.(r.view);
}

/** Works on one task now, and plans its next turn when it repeats. */
export async function runTask(id: string) {
  const s = useBoss.getState();
  const task = s.tasks.find((t) => t.id === id);
  if (!task) return;
  const who = s.agents.some((a) => a.id === task.owner) ? task.owner : "ayra";
  if (!running()) return post({ who: "ayra", text: STOPPED }, s.talkTo);
  if (task.status === "doing") return;
  const no = s.moveTask(id, "doing");
  if (no) return post({ who: "ayra", text: no }, s.talkTo);
  useAyra.setState({ mode: "thinking", expression: "thinking" });
  // Pressing Run Now, "Do it" or Auto mode is the permission, so nothing asks again here.
  const known = isKnown(task.title);
  let r: Reply = await (known ? carryOut(task.title, who) : respond(task.title, who, [])).catch(
    failed,
  );
  if (r.ask) r = await carryOut(r.ask, who).catch(failed);
  if (r.stuck) {
    s.moveTask(id, "queued");
    s.quiet((d) => {
      const t = d.tasks.find((x) => x.id === id);
      if (t?.run) t.run.paused = true;
    });
    post({ who: "ayra", text: `I paused "${task.title}". ${r.reply}` }, s.talkTo);
  } else {
    s.moveTask(id, "review");
    s.quiet((d) => {
      const t = d.tasks.find((x) => x.id === id);
      if (!t?.run || t.run.repeat === "once") return;
      t.run.at = nextRun(t.run.at, t.run.repeat, new Date());
      t.due = dayKey(new Date(t.run.at));
      t.run.asked = "";
      t.status = "queued";
    });
    post({ ...line({ reply: `"${task.title}": ${r.reply}` }) }, s.talkTo);
  }
  useAyra.setState({ mode: "idle", expression: "neutral" });
}

/** AYRA writes a meeting's minutes from what the Boss noted down, and nothing else. */
export async function writeMinutes(m: Meeting) {
  const s = useBoss.getState();
  if (s.brain === "local") throw new Error("Pick an AI brain under Brain first.");
  const r = await askBrain({
    data: {
      agent: s.brain,
      who: "AYRA",
      facts: `Meeting: ${m.title}, ${m.at}. Guests: ${m.guests.join(", ") || "none"}.`.slice(
        0,
        6000,
      ),
      notes: [],
      turns: [
        {
          who: "boss",
          text: [
            "Write short, clear minutes of this meeting. Use only what is below.",
            `Agenda: ${m.agenda || "none"}`,
            `Notes: ${m.notes || "none"}`,
            `Decisions: ${m.decisions.join("; ") || "none"}`,
            `Action items: ${m.actions.map((a) => `${a.text} (${a.owner || "no one yet"})`).join("; ") || "none"}`,
          ]
            .join("\n")
            .slice(0, 12_000),
        },
      ],
      files: [],
    },
  });
  if (!r.ok) throw new Error(r.error);
  return r.reply;
}

let busy = false;
/** Starts scheduled tasks whose time has come. Runs while the panel is open. */
export async function runDue(now = new Date()) {
  if (busy || !running()) return;
  busy = true;
  try {
    for (const t of dueTasks(useBoss.getState().tasks, now)) {
      const s = useBoss.getState();
      if (s.prefs.auto) {
        await runTask(t.id);
        continue;
      }
      if (t.run?.asked === t.run?.at) continue;
      s.quiet((d) => {
        const x = d.tasks.find((y) => y.id === t.id);
        if (x?.run) x.run.asked = x.run.at;
      });
      post(
        line({ reply: `It's time for "${t.title}". Shall I start?`, ask: t.title }, t.id),
        s.talkTo,
      );
    }
  } finally {
    busy = false;
  }
}

export const talk = (open?: (view: string) => void) => listen((said) => tellAyra(said, open));
