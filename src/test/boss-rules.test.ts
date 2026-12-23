import { beforeEach, describe, expect, it } from "vitest";

import { answer, parse } from "@/lib/boss/ayra";
import { memoriesFor } from "@/lib/boss/memory";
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
