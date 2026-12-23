import { addDays, addMonths, format, set, startOfMonth, subMonths } from "date-fns";

import { dayKey } from "./fmt";
import type { Approval, Invoice, Meeting, Person, Subscription, Task, Transaction } from "./types";

/** Records shown only while the Boss has examples switched on. All carry `example`. */
export function exampleRecords() {
  const now = new Date();
  const d = (n: number) => dayKey(addDays(now, n));
  const at = (n: number, h: number) =>
    set(addDays(now, n), { hours: h, minutes: 0, seconds: 0 }).toISOString();
  const example = true;
  const transactions: Transaction[] = [5, 4, 3, 2, 1, 0].flatMap((m, i) => {
    const month = format(startOfMonth(subMonths(now, m)), "yyyy-MM");
    return [
      {
        id: `ex-in-${m}`,
        type: "in" as const,
        label: "Client projects",
        category: "Projects",
        amount: 310000 + i * 46000,
        date: `${month}-01`,
        example,
      },
      {
        id: `ex-out-${m}`,
        type: "out" as const,
        label: "Hosting and salaries",
        category: "Running costs",
        amount: 190000 + i * 14000,
        date: `${month}-01`,
        example,
      },
    ];
  });
  const invoices: Invoice[] = [
    {
      id: "ex-i1",
      number: "EX-101",
      client: "Kaveri Textiles",
      item: "Billing software, phase 2",
      amount: 185000,
      due: d(6),
      status: "sent",
      example,
    },
    {
      id: "ex-i2",
      number: "EX-102",
      client: "Northline Clinics",
      item: "Appointment app",
      amount: 92000,
      due: d(-9),
      status: "paid",
      example,
    },
    {
      id: "ex-i3",
      number: "EX-103",
      client: "Saffron Foods",
      item: "Website care",
      amount: 24000,
      due: d(14),
      status: "draft",
      example,
    },
  ];
  const approvals: Approval[] = [
    {
      id: "ex-a1",
      title: "Refund EX-102 to Northline Clinics",
      kind: "financial",
      from: "Ledger",
      detail: "The client moved the launch to next quarter.",
      amount: 92000,
      status: "pending",
      note: "",
      createdAt: at(0, 9),
      effect: { type: "refund", invoiceId: "ex-i2" },
      example,
    },
    {
      id: "ex-a2",
      title: "Give Forge access to the code tool",
      kind: "agent",
      from: "AYRA",
      detail: "Needed to finish the billing software update.",
      status: "pending",
      note: "",
      createdAt: at(-1, 16),
      example,
    },
  ];
  const subscriptions: Subscription[] = [
    {
      id: "ex-s1",
      client: "Saffron Foods",
      plan: "Website care",
      amount: 8000,
      cycle: "month",
      next: dayKey(addMonths(now, 1)),
      active: true,
      example,
    },
    {
      id: "ex-s2",
      client: "Kaveri Textiles",
      plan: "Support, priority",
      amount: 120000,
      cycle: "year",
      next: dayKey(addMonths(now, 5)),
      active: true,
      example,
    },
  ];
  const meetings: Meeting[] = [
    {
      id: "ex-m1",
      title: "Kaveri Textiles review",
      at: at(1, 11),
      minutes: 45,
      guests: ["Orbit", "Nova"],
      agenda: "Phase 2 progress\nPayment dates",
      notes: "",
      decisions: [],
      actions: [],
      held: false,
      example,
    },
    {
      id: "ex-m2",
      title: "Weekly plan",
      at: at(3, 10),
      minutes: 30,
      guests: ["Orbit"],
      agenda: "Priorities for the week",
      notes: "",
      decisions: [],
      actions: [],
      held: false,
      example,
    },
  ];
  const task = (
    id: string,
    title: string,
    owner: string,
    status: Task["status"],
    due: number,
    after = "",
  ): Task => ({
    id,
    title,
    owner,
    status,
    due: d(due),
    after,
    retries: 0,
    createdAt: at(-2, 12),
    example,
  });
  const tasks: Task[] = [
    task("ex-t1", "Finish invoice printing", "forge", "doing", 2),
    task("ex-t2", "Test invoice printing with Kaveri", "halo", "queued", 4, "ex-t1"),
    task("ex-t3", "New home page for Saffron Foods", "pixel", "review", 1),
    task("ex-t4", "Follow up five new enquiries", "nova", "blocked", 0),
  ];
  const people: Person[] = [
    {
      id: "ex-p1",
      name: "Meera Joshi",
      email: "meera@example.com",
      roleId: "manager",
      department: "delivery",
      active: true,
      example,
    },
    {
      id: "ex-p2",
      name: "Arun Nair",
      email: "arun@example.com",
      roleId: "finance",
      department: "accounts",
      active: true,
      example,
    },
  ];
  return { transactions, invoices, approvals, subscriptions, meetings, tasks, people };
}
