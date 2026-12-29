import { addMonths, addYears, format, parseISO, startOfMonth, subMonths } from "date-fns";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Button } from "@/components/ui/button";
import { nextInvoiceNumber, requestRefund } from "@/lib/boss/ayra";
import { day, dayKey, money, uid } from "@/lib/boss/fmt";
import { useGo } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";
import type { Invoice, Subscription, Transaction } from "@/lib/boss/types";

import {
  Choice,
  Empty,
  ExampleTag,
  FormDialog,
  Glass,
  Pill,
  Row,
  SureButton,
  type Field,
  type Tone,
} from "../kit";
import { Licences } from "./licences";

export function FinanceView({ sub }: { sub: string }) {
  if (sub === "transactions") return <Payments />;
  if (sub === "invoices") return <Invoices />;
  if (sub === "subscriptions") return <Subscriptions />;
  if (sub === "licences") return <Licences />;
  if (sub === "refunds") return <Refunds />;
  return <Overview />;
}

const sum = (list: { amount: number }[]) => list.reduce((n, x) => n + x.amount, 0);

function PaymentForm({ t }: { t?: Transaction }) {
  const change = useBoss((s) => s.change);
  return (
    <FormDialog
      title={t ? "Edit payment" : "Record a payment"}
      submit={t ? "Save" : "Record payment"}
      trigger={
        <Button size="sm" variant={t ? "ghost" : "default"}>
          {t ? "Edit" : "Record payment"}
        </Button>
      }
      fields={[
        {
          name: "type",
          label: "Direction",
          type: "select",
          value: t?.type ?? "in",
          options: [
            { value: "in", label: "Money in" },
            { value: "out", label: "Money out" },
          ],
        },
        { name: "label", label: "Description", required: true, value: t?.label ?? "" },
        {
          name: "amount",
          label: "Amount",
          type: "number",
          required: true,
          value: t ? String(t.amount) : "",
        },
        { name: "category", label: "Category", placeholder: "Projects", value: t?.category ?? "" },
        {
          name: "date",
          label: "Date",
          type: "date",
          required: true,
          value: t?.date ?? dayKey(new Date()),
        },
      ]}
      onSubmit={(v) => {
        const next = {
          type: v["type"] === "out" ? ("out" as const) : ("in" as const),
          label: v["label"] ?? "",
          amount: Number(v["amount"]),
          category: v["category"] || "General",
          date: v["date"] ?? dayKey(new Date()),
        };
        change("finance", `${t ? "Edited" : "Recorded"} payment: ${next.label}`, (s) => {
          const x = s.transactions.find((y) => y.id === t?.id);
          if (x) Object.assign(x, next);
          else s.transactions.unshift({ id: uid(), ...next });
        });
      }}
    />
  );
}

function Overview() {
  const { transactions, invoices, subscriptions, currency } = useBoss();
  const go = useGo();
  const now = new Date();
  const months = [5, 4, 3, 2, 1, 0].map((n) => {
    const key = format(startOfMonth(subMonths(now, n)), "yyyy-MM");
    const mine = transactions.filter((t) => t.date.startsWith(key));
    return {
      name: format(parseISO(`${key}-01`), "MMM"),
      in: sum(mine.filter((t) => t.type === "in")),
      out: sum(mine.filter((t) => t.type === "out")),
    };
  });
  const month = months[5] ?? { in: 0, out: 0 };
  const owed = invoices.filter((i) => i.status === "sent");
  const late = owed.filter((i) => i.due < dayKey(now));
  const monthly = sum(
    subscriptions
      .filter((s) => s.active)
      .map((s) => ({ amount: s.cycle === "year" ? s.amount / 12 : s.amount })),
  );
  const figures = [
    { name: "In this month", value: month.in },
    { name: "Out this month", value: month.out },
    { name: late.length ? `Owed to you, ${late.length} late` : "Owed to you", value: sum(owed) },
    { name: "Subscriptions a month", value: monthly },
  ];
  return (
    <div className="space-y-4">
      <Glass>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-6 @3xl:grid-cols-4">
          {figures.map((f) => (
            <div key={f.name} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{f.name}</dt>
              <dd className="mt-1.5 text-3xl font-medium tracking-tighter break-words">
                {money(f.value, currency, f.value >= 100000)}
              </dd>
            </div>
          ))}
        </dl>
      </Glass>
      <Glass title="Last six months" action={<PaymentForm />}>
        {transactions.length === 0 ? (
          <Empty
            action={
              <Button size="sm" variant="secondary" onClick={() => go("finance/invoices")}>
                Open invoices
              </Button>
            }
          >
            No money recorded yet. Record a payment, or mark an invoice as paid, and the months fill
            in.
          </Empty>
        ) : (
          <>
            <div className="mb-3 flex gap-5 text-sm">
              <span className="flex items-center gap-2">
                <span className="size-3 rounded-sm bg-mint" />
                Money in
              </span>
              <span className="flex items-center gap-2">
                <span className="size-3 rounded-sm bg-offwhite" />
                Money out
              </span>
            </div>
            <div
              className="h-64"
              role="img"
              aria-label={months
                .map((m) => `${m.name}: ${money(m.in, currency)} in, ${money(m.out, currency)} out`)
                .join(". ")}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={months}
                  barGap={3}
                  margin={{ left: 0, right: 0, top: 6, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 13 }}
                  />
                  <YAxis
                    width={62}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                    tickFormatter={(v: number) => money(v, currency, true)}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)" }}
                    contentStyle={{
                      background: "var(--popover)",
                      border: "1px solid var(--border)",
                      borderRadius: 10,
                      color: "var(--foreground)",
                    }}
                    formatter={(v: number, name: string) => [
                      money(v, currency),
                      name === "in" ? "Money in" : "Money out",
                    ]}
                  />
                  <Bar dataKey="in" fill="var(--mint)" radius={[5, 5, 0, 0]} maxBarSize={30} />
                  <Bar dataKey="out" fill="var(--offwhite)" radius={[5, 5, 0, 0]} maxBarSize={30} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </Glass>
    </div>
  );
}

function Payments() {
  const { transactions, currency, change } = useBoss();
  const [show, setShow] = useState<"all" | "in" | "out">("all");
  const list = transactions
    .filter((t) => show === "all" || t.type === show)
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <Glass
      title="Payments"
      note="A record you keep. No bank or payment service is connected yet."
      action={<PaymentForm />}
    >
      {transactions.length > 0 && (
        <div className="mb-5">
          <Choice
            label="Which payments"
            value={show}
            onChange={setShow}
            options={[
              { id: "all", name: "All" },
              { id: "in", name: "Money in" },
              { id: "out", name: "Money out" },
            ]}
          />
        </div>
      )}
      {list.length === 0 ? (
        <Empty>{transactions.length ? "No payment matches." : "No payments recorded yet."}</Empty>
      ) : (
        <ul>
          {list.map((t) => (
            <Row
              key={t.id}
              title={t.label}
              tag={<ExampleTag show={t.example} />}
              detail={`${t.category}, ${day(t.date)}`}
            >
              <span
                className={
                  t.type === "in" ? "text-lg font-medium text-mint" : "text-lg font-medium"
                }
              >
                {t.type === "in" ? "+" : "-"}
                {money(t.amount, currency)}
              </span>
              <PaymentForm t={t} />
              <SureButton
                onSure={() =>
                  change(
                    "finance",
                    `Removed payment record: ${t.label}`,
                    (s) => void (s.transactions = s.transactions.filter((x) => x.id !== t.id)),
                    "warn",
                  )
                }
              >
                Remove
              </SureButton>
            </Row>
          ))}
        </ul>
      )}
    </Glass>
  );
}

const INVOICE: Record<Invoice["status"] | "late", { name: string; tone: Tone }> = {
  draft: { name: "Draft", tone: "plain" },
  sent: { name: "Sent", tone: "iris" },
  late: { name: "Late", tone: "red" },
  paid: { name: "Paid", tone: "mint" },
  refunded: { name: "Refunded", tone: "plain" },
};

function printInvoice(i: Invoice, currency: string) {
  const esc = (t: string) =>
    t.replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c,
    );
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  frame.title = "Invoice to print";
  frame.srcdoc = `<!doctype html><title>${esc(i.number)}</title><style>
    body{font:15px/1.5 "Host Grotesk",Arial,sans-serif;color:#1f2a44;margin:56px}h1{font-size:44px;letter-spacing:-.04em;margin:0 0 4px}
    table{width:100%;border-collapse:collapse;margin-top:44px}td,th{text-align:left;padding:14px 0;border-bottom:1px solid #dbdbdb}
    td:last-child,th:last-child{text-align:right}.t{font-size:26px;font-weight:600}.r{display:flex;justify-content:space-between;margin-top:36px}</style>
    <h1>Invoice</h1><div>${esc(i.number)}</div><div class="r"><div><b>Software Vala</b><br>The Name of Trust</div><div><b>${esc(i.client)}</b><br>Due ${esc(day(i.due))}</div></div>
    <table><tr><th>Item</th><th>Amount</th></tr><tr><td>${esc(i.item)}</td><td>${esc(money(i.amount, currency))}</td></tr><tr><td class="t">Total</td><td class="t">${esc(money(i.amount, currency))}</td></tr></table>`;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    window.setTimeout(() => frame.remove(), 60_000);
  };
  document.body.append(frame);
}

const invoiceFields = (i?: Invoice): Field[] => [
  { name: "client", label: "Client", required: true, value: i?.client ?? "" },
  { name: "item", label: "For what", required: true, value: i?.item ?? "" },
  {
    name: "amount",
    label: "Amount",
    type: "number",
    required: true,
    value: i ? String(i.amount) : "",
  },
  {
    name: "due",
    label: "Due date",
    type: "date",
    required: true,
    value: i?.due ?? dayKey(addMonths(new Date(), 1)),
  },
];

function Invoices() {
  const { invoices, currency, change } = useBoss();
  const today = dayKey(new Date());
  const [show, setShow] = useState<keyof typeof INVOICE | "all">("all");
  const stateOf = (i: Invoice) => (i.status === "sent" && i.due < today ? "late" : i.status);
  const list = invoices.filter((i) => show === "all" || stateOf(i) === show);
  const move = (i: Invoice, status: "sent" | "paid") =>
    change(
      "finance",
      `Marked ${i.number} as ${status}`,
      (s) => {
        const x = s.invoices.find((y) => y.id === i.id);
        if (!x) return;
        x.status = status;
        if (status === "paid")
          s.transactions.unshift({
            id: uid(),
            type: "in",
            label: `${i.number}, ${i.client}`,
            category: "Invoice",
            amount: i.amount,
            date: today,
            ...(i.example ? { example: true } : {}),
          });
      },
      status === "paid" ? "good" : "info",
    );
  return (
    <Glass
      title="Invoices"
      note="Print one or save it as a PDF, then send it yourself. Sending from here isn't connected yet."
      action={
        <FormDialog
          title="New invoice"
          submit="Create invoice"
          trigger={<Button size="sm">New invoice</Button>}
          fields={invoiceFields()}
          onSubmit={(v) => {
            const number = nextInvoiceNumber(invoices);
            change(
              "finance",
              `Created ${number} for ${v["client"]}`,
              (s) =>
                void s.invoices.unshift({
                  id: uid(),
                  number,
                  client: v["client"] ?? "",
                  item: v["item"] ?? "",
                  amount: Number(v["amount"]),
                  due: v["due"] ?? today,
                  status: "draft",
                }),
            );
          }}
        />
      }
    >
      {invoices.length === 0 ? (
        <Empty>No invoices yet. Create one here, or tell AYRA "invoice for Acme 25000".</Empty>
      ) : (
        <ul>
          <li className="mb-5">
            <Choice
              label="Which invoices"
              value={show}
              onChange={setShow}
              options={[
                { id: "all", name: "All" },
                ...(["draft", "sent", "late", "paid", "refunded"] as const).map((id) => ({
                  id,
                  name: INVOICE[id].name,
                })),
              ]}
            />
          </li>
          {list.length === 0 && (
            <li>
              <Empty>No invoice matches.</Empty>
            </li>
          )}
          {list.map((i) => {
            const state = INVOICE[stateOf(i)];
            return (
              <Row
                key={i.id}
                title={`${i.number}, ${i.client}`}
                tag={
                  <>
                    <Pill tone={state.tone}>{state.name}</Pill>
                    <ExampleTag show={i.example} />
                  </>
                }
                detail={`${i.item}. Due ${day(i.due)}`}
              >
                <span className="text-lg font-medium">{money(i.amount, currency)}</span>
                {i.status === "draft" && (
                  <Button size="sm" variant="secondary" onClick={() => move(i, "sent")}>
                    Mark as sent
                  </Button>
                )}
                {i.status === "sent" && (
                  <Button size="sm" onClick={() => move(i, "paid")}>
                    Mark as paid
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => printInvoice(i, currency)}>
                  Print
                </Button>
                {(i.status === "draft" || i.status === "sent") && (
                  <FormDialog
                    title={`Edit ${i.number}`}
                    submit="Save"
                    trigger={
                      <Button size="sm" variant="ghost">
                        Edit
                      </Button>
                    }
                    fields={invoiceFields(i)}
                    onSubmit={(v) =>
                      change("finance", `Edited ${i.number}`, (s) => {
                        const x = s.invoices.find((y) => y.id === i.id);
                        if (!x) return;
                        x.client = v["client"] ?? x.client;
                        x.item = v["item"] ?? x.item;
                        x.amount = Number(v["amount"]);
                        // A new date may be late again later, so it can be reminded again.
                        if (v["due"] && v["due"] !== x.due) {
                          x.due = v["due"];
                          delete x.reminded;
                        }
                      })
                    }
                  />
                )}
                {i.status === "draft" && (
                  <SureButton
                    onSure={() =>
                      change(
                        "finance",
                        `Deleted draft ${i.number}`,
                        (s) => void (s.invoices = s.invoices.filter((x) => x.id !== i.id)),
                      )
                    }
                  >
                    Delete
                  </SureButton>
                )}
              </Row>
            );
          })}
        </ul>
      )}
    </Glass>
  );
}

const subscriptionFields = (x?: Subscription): Field[] => [
  { name: "client", label: "Client", required: true, value: x?.client ?? "" },
  { name: "plan", label: "Plan", required: true, value: x?.plan ?? "" },
  {
    name: "amount",
    label: "Amount",
    type: "number",
    required: true,
    value: x ? String(x.amount) : "",
  },
  {
    name: "cycle",
    label: "Repeats",
    type: "select",
    value: x?.cycle ?? "month",
    options: [
      { value: "month", label: "Every month" },
      { value: "year", label: "Every year" },
    ],
  },
  {
    name: "next",
    label: "Next payment",
    type: "date",
    required: true,
    value: x?.next ?? dayKey(addMonths(new Date(), 1)),
  },
];
const readSubscription = (v: Record<string, string>) => ({
  client: v["client"] ?? "",
  plan: v["plan"] ?? "",
  amount: Number(v["amount"]),
  cycle: v["cycle"] === "year" ? ("year" as const) : ("month" as const),
  next: v["next"] ?? "",
});

function Subscriptions() {
  const { subscriptions, currency, change } = useBoss();
  const edit = (sub: Subscription, text: string, fn: (x: Subscription) => void, pay = false) =>
    change(
      "finance",
      text,
      (s) => {
        const x = s.subscriptions.find((y) => y.id === sub.id);
        if (!x) return;
        if (pay)
          s.transactions.unshift({
            id: uid(),
            type: "in",
            label: `${x.plan}, ${x.client}`,
            category: "Subscription",
            amount: x.amount,
            date: dayKey(new Date()),
            ...(x.example ? { example: true } : {}),
          });
        fn(x);
      },
      pay ? "good" : "info",
    );
  return (
    <Glass
      title="Subscriptions"
      note="Clients aren't charged automatically. Record each payment when it arrives."
      action={
        <FormDialog
          title="New subscription"
          submit="Add subscription"
          trigger={<Button size="sm">New subscription</Button>}
          fields={subscriptionFields()}
          onSubmit={(v) =>
            change(
              "finance",
              `Added a subscription for ${v["client"]}`,
              (s) =>
                void s.subscriptions.unshift({
                  id: uid(),
                  ...readSubscription(v),
                  active: true,
                }),
            )
          }
        />
      }
    >
      {subscriptions.length === 0 ? (
        <Empty>No subscriptions yet. Add clients who pay you every month or year.</Empty>
      ) : (
        <ul>
          {subscriptions.map((x) => (
            <Row
              key={x.id}
              title={`${x.client}, ${x.plan}`}
              tag={
                <>
                  <Pill tone={x.active ? "mint" : "plain"}>{x.active ? "Active" : "Paused"}</Pill>
                  {x.active && x.next < dayKey(new Date()) && <Pill tone="red">Late</Pill>}
                  <ExampleTag show={x.example} />
                </>
              }
              detail={`Next payment ${day(x.next)}`}
            >
              <span className="text-lg font-medium">
                {money(x.amount, currency)}{" "}
                <span className="text-sm font-normal text-muted-foreground">a {x.cycle}</span>
              </span>
              {x.active && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    edit(
                      x,
                      `Recorded ${x.client}'s ${x.cycle}ly payment`,
                      (y) =>
                        void (y.next = dayKey(
                          (y.cycle === "year" ? addYears : addMonths)(parseISO(y.next), 1),
                        )),
                      true,
                    )
                  }
                >
                  Payment arrived
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  edit(
                    x,
                    `${x.active ? "Paused" : "Resumed"} ${x.client}'s subscription`,
                    (y) => void (y.active = !x.active),
                  )
                }
              >
                {x.active ? "Pause" : "Resume"}
              </Button>
              <FormDialog
                title={`Edit ${x.client}`}
                submit="Save"
                trigger={
                  <Button size="sm" variant="ghost">
                    Edit
                  </Button>
                }
                fields={subscriptionFields(x)}
                onSubmit={(v) =>
                  edit(
                    x,
                    `Edited ${x.client}'s subscription`,
                    (y) => void Object.assign(y, readSubscription(v)),
                  )
                }
              />
              <SureButton
                onSure={() =>
                  change(
                    "finance",
                    `Deleted ${x.client}'s subscription`,
                    (s) => {
                      s.subscriptions = s.subscriptions.filter((y) => y.id !== x.id);
                      for (const l of s.licences)
                        if (l.subscriptionId === x.id) l.subscriptionId = "";
                    },
                    "warn",
                  )
                }
              >
                Delete
              </SureButton>
            </Row>
          ))}
        </ul>
      )}
    </Glass>
  );
}

function Refunds() {
  const { invoices, approvals, currency } = useBoss();
  const go = useGo();
  const list = invoices.filter((i) => i.status === "paid" || i.status === "refunded");
  const waiting = (id: string) =>
    approvals.some(
      (a) => a.status === "pending" && a.effect?.type === "refund" && a.effect.invoiceId === id,
    );
  return (
    <Glass
      title="Refunds"
      note="A refund goes to Approvals first. Once approved it is recorded; the money itself moves outside this panel."
    >
      {list.length === 0 ? (
        <Empty>Only paid invoices can be refunded, and there are none yet.</Empty>
      ) : (
        <ul>
          {list.map((i) => (
            <Row
              key={i.id}
              title={`${i.number}, ${i.client}`}
              tag={
                <>
                  <Pill tone={INVOICE[i.status].tone}>{INVOICE[i.status].name}</Pill>
                  <ExampleTag show={i.example} />
                </>
              }
              detail={i.item}
            >
              <span className="text-lg font-medium">{money(i.amount, currency)}</span>
              {i.status === "paid" &&
                (waiting(i.id) ? (
                  <Button size="sm" variant="lime" onClick={() => go("approvals/pending")}>
                    Waiting for you
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => requestRefund(i)}>
                    Ask for refund
                  </Button>
                ))}
            </Row>
          ))}
        </ul>
      )}
    </Glass>
  );
}
