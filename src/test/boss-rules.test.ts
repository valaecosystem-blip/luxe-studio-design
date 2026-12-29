import { beforeEach, describe, expect, it } from "vitest";

import { answer, parse } from "@/lib/boss/ayra";
import { memoriesFor } from "@/lib/boss/memory";
import { licenceState, newKey } from "@/lib/boss/licence";
import { mustAsk, runDue, settleAsk } from "@/lib/boss/run";
import { dueTasks, nextRun } from "@/lib/boss/schedule";
import { newTask, useBoss } from "@/lib/boss/store";

const s = () => useBoss.getState();
const paidInvoice = () =>
  s().quiet((d) => {
    d.invoices.push({
      id: "i1",
      number: "SV-1001",
      client: "Acme",
      item: "App",
      amount: 500,
      due: "2030-01-01",
      status: "paid",
    });
  });

beforeEach(() => s().reset());

describe("approval rules", () => {
  it("AYRA cannot refund until the Boss approves", () => {
    paidInvoice();
    answer("refund SV-1001");
    expect(s().invoices[0]?.status).toBe("paid");
    expect(s().transactions).toHaveLength(0);
    s().decide(s().approvals[0]?.id ?? "", "approved", "");
    expect(s().invoices[0]?.status).toBe("refunded");
    expect(s().transactions[0]?.amount).toBe(500);
  });

  it("a rejected payment is never recorded", () => {
    answer("pay 5000 to Anita");
    s().decide(s().approvals[0]?.id ?? "", "rejected", "Not now");
    expect(s().transactions).toHaveLength(0);
    expect(s().approvals[0]?.status).toBe("rejected");
  });
});

describe("power", () => {
  it("the kill switch stops every agent and recovery restores only those that were on", () => {
    s().quiet((d) => {
      const a = d.agents[0];
      if (a) a.on = false;
    });
    s().killSwitch();
    expect(s().agents.some((a) => a.on)).toBe(false);
    answer("ask Nova to call leads");
    expect(s().tasks).toHaveLength(0);
    s().recover();
    expect(s().agents.filter((a) => a.on)).toHaveLength(s().agents.length - 1);
  });
});

describe("tasks", () => {
  it("waits for the task before it and needs a check before done", () => {
    s().quiet((d) => {
      d.tasks.push(
        newTask({ id: "a", title: "First" }),
        newTask({ id: "b", title: "Second", after: "a" }),
      );
    });
    expect(s().moveTask("b", "doing")).toContain("First");
    expect(s().moveTask("a", "done")).not.toBeNull();
    s().moveTask("a", "review");
    expect(s().moveTask("a", "done")).toBeNull();
    expect(s().moveTask("b", "doing")).toBeNull();
  });

  it("agents pass work only when they are linked", () => {
    s().quiet((d) => void d.tasks.push(newTask({ id: "a", title: "Job", owner: "nova" })));
    expect(s().handOff("a", "pixel")).not.toBeNull();
    s().quiet((d) => void d.links.push("nova|pixel"));
    expect(s().handOff("a", "pixel")).toBeNull();
    expect(s().tasks[0]?.owner).toBe("pixel");
  });
});

describe("real data only", () => {
  it("starts empty, and removing examples leaves the Boss's own records", () => {
    expect(
      [s().approvals, s().transactions, s().tasks, s().meetings, s().events].flat(),
    ).toHaveLength(0);
    answer("add task Call the bank");
    s().setExamples(true);
    expect(s().tasks.length).toBeGreaterThan(1);
    s().setExamples(false);
    expect(s().tasks.map((t) => t.title)).toEqual(["Call the bank"]);
  });
});

describe("AYRA's commands", () => {
  const agents = [{ id: "nova", name: "Nova" }];
  const now = new Date(2026, 11, 23, 9, 0);
  it("reads who, what and when", () => {
    expect(parse("AYRA, ask Nova to call new leads by tomorrow", agents, now)).toEqual({
      type: "task",
      title: "Call new leads",
      agentId: "nova",
      due: "2026-12-24",
    });
    const m = parse("schedule a meeting with Kaveri tomorrow at 4pm", agents, now);
    expect(m).toMatchObject({
      type: "meeting",
      title: "Kaveri",
      at: new Date(2026, 11, 24, 16, 0).toISOString(),
    });
    expect(parse("turn off Nova", agents, now)).toEqual({
      type: "agentPower",
      agentId: "nova",
      on: false,
    });
    expect(parse("open finance", agents, now)).toEqual({ type: "open", view: "finance" });
    expect(parse("invoice for Acme 25,000", agents, now)).toEqual({
      type: "invoice",
      client: "Acme",
      amount: 25000,
    });
    expect(parse("why is the sky blue today my friend", agents, now)).toEqual({ type: "unknown" });
  });
});

describe("BRAIN", () => {
  it("keeps an agent's memory to itself until the Boss shares it", () => {
    s().quiet((d) => {
      d.memories.push({
        id: "m1",
        scope: "nova",
        text: "Acme prefers calls",
        at: "2030-01-01",
        shared: [],
      });
    });
    expect(memoriesFor(s().memories, "nova")).toHaveLength(1);
    expect(memoriesFor(s().memories, "ledger")).toHaveLength(0);
    expect(answer("what do you remember about Acme").reply).not.toContain("prefers calls");
    s().quiet((d) => void d.memories[0]?.shared.push("ayra"));
    expect(answer("what do you remember about Acme").reply).toContain("prefers calls");
  });
});

describe("AYRA's modes and schedule", () => {
  it("Manual asks before every change, Auto only for logins without Auto-Approve", () => {
    s().quiet((d) => {
      d.keys.push({
        id: "k",
        url: "https://github.com",
        label: "GitHub",
        login: "",
        access: [],
        at: "",
        auto: false,
      });
      d.prefs.auto = false;
    });
    expect(mustAsk("add task Call the bank")).toBe(true);
    expect(mustAsk("open finance")).toBe(false);
    s().quiet((d) => void (d.prefs.auto = true));
    expect(mustAsk("add task Call the bank")).toBe(false);
    expect(mustAsk("log in to GitHub")).toBe(true);
    s().quiet((d) => void (d.keys[0] && (d.keys[0].auto = true)));
    expect(mustAsk("log in to GitHub")).toBe(false);
  });

  it("starts only tasks that are due and not paused, and repeats them from now on", () => {
    const now = new Date(2026, 11, 24, 9, 0);
    const run = (h: number, paused = false) => ({
      at: new Date(2026, 11, 24, h, 0).toISOString(),
      repeat: "day" as const,
      paused,
    });
    const list = [
      newTask({ id: "due", title: "a", run: run(8) }),
      newTask({ id: "later", title: "b", run: run(10) }),
      newTask({ id: "paused", title: "c", run: run(8, true) }),
      newTask({ id: "plain", title: "d" }),
    ];
    expect(dueTasks(list, now).map((t) => t.id)).toEqual(["due"]);
    const missed = new Date(2026, 11, 20, 8, 0).toISOString();
    expect(nextRun(missed, "day", now)).toBe(new Date(2026, 11, 25, 8, 0).toISOString());
    expect(nextRun(missed, "week", now)).toBe(new Date(2026, 11, 27, 8, 0).toISOString());
  });

  it("runs a due task in Auto, but only asks in Manual, and does nothing when stopped", async () => {
    const plan = () =>
      s().quiet((d) => {
        d.tasks = [
          newTask({
            id: "t",
            title: "remember that rent is due",
            run: { at: "2020-01-01T08:00:00.000Z", repeat: "once", paused: false },
          }),
        ];
      });
    plan();
    s().quiet((d) => void (d.prefs.running = false));
    await runDue();
    expect(s().memories).toHaveLength(0);
    s().quiet((d) => {
      d.prefs.running = true;
      d.prefs.auto = false;
    });
    await runDue();
    await runDue();
    expect(s().memories).toHaveLength(0);
    expect(s().chat.filter((l) => l.ask?.state === "open")).toHaveLength(1);
    s().quiet((d) => void (d.prefs.auto = true));
    await runDue();
    expect(s().memories).toHaveLength(1);
    expect(s().tasks[0]?.status).toBe("review");
  });
});

describe("AYRA understands her own examples", () => {
  const agents = [{ id: "orbit", name: "Orbit" }];
  const kind = (t: string) => parse(t, agents).type;
  it("gives work as a task even when it says plan, invoice or refund", () => {
    expect(parse("ask Orbit to plan the week by Friday", agents)).toMatchObject({
      type: "task",
      agentId: "orbit",
      title: "Plan the week",
    });
    expect(kind("add task send invoice to Acme 500")).toBe("task");
    expect(kind("add task schedule the launch tomorrow")).toBe("task");
  });
  it("opens the calendar for 'show my schedule' and still plans meetings", () => {
    expect(parse("show my schedule", agents)).toMatchObject({ type: "open", view: "meetings" });
    expect(kind("schedule a meeting with Meera tomorrow at 4pm")).toBe("meeting");
    expect(kind("plan a meeting on Monday")).toBe("meeting");
  });
});

describe("saying No to a scheduled task", () => {
  const ask = async (repeat: "once" | "day") => {
    s().quiet((d) => {
      d.prefs.auto = false;
      d.tasks.push(
        newTask({
          title: "Brief me",
          run: { at: "2026-01-01T09:00:00.000Z", repeat, paused: false },
        }),
      );
    });
    await runDue();
    await settleAsk(s().chat.at(-1)?.id ?? "", false);
    return s().tasks[0]?.run;
  };
  it("skips one turn of a repeating task and keeps it going", async () => {
    const run = await ask("day");
    expect(run?.paused).toBe(false);
    expect(run?.asked).toBe("");
    expect(new Date(run?.at ?? 0).getTime()).toBeGreaterThan(Date.now());
  });
  it("pauses a one-time task", async () => {
    expect((await ask("once"))?.paused).toBe(true);
  });
  it("a scheduled task waits for the one before it", () => {
    const first = newTask({ title: "First" });
    const next = newTask({
      title: "Next",
      after: first.id,
      run: { at: "2026-01-01T09:00:00.000Z", repeat: "once", paused: false },
    });
    expect(dueTasks([first, next], new Date())).toHaveLength(0);
    expect(dueTasks([{ ...first, status: "done" }, next], new Date())).toHaveLength(1);
  });
});

describe("licences", () => {
  it("shows suspended, expired and late payment before active", () => {
    const l = { suspended: false, expires: "2027-01-01", subscriptionId: "s1" };
    const sub = { id: "s1", next: "2026-06-01", active: true };
    expect(licenceState(l, [sub], "2026-05-01")).toBe("active");
    expect(licenceState(l, [sub], "2026-07-01")).toBe("late");
    expect(licenceState(l, [], "2027-02-01")).toBe("expired");
    expect(licenceState({ ...l, suspended: true }, [sub], "2027-02-01")).toBe("suspended");
    expect(newKey()).toMatch(/^SV(-[A-HJ-NP-Z2-9]{4}){4}$/);
  });
});
