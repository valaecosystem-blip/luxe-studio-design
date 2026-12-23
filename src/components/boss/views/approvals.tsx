import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ago, dayTime, money } from "@/lib/boss/fmt";
import { useBoss } from "@/lib/boss/store";
import type { Approval } from "@/lib/boss/types";

import {
  Choice,
  Empty,
  ExampleTag,
  FormDialog,
  Glass,
  Pill,
  Row,
  SwitchRow,
  type Tone,
} from "../kit";

const KIND: Record<Approval["kind"], { name: string; tone: Tone }> = {
  financial: { name: "Financial", tone: "lime" },
  critical: { name: "Critical", tone: "red" },
  agent: { name: "Agent action", tone: "mint" },
};
const STATUS: Record<Approval["status"], { name: string; tone: Tone }> = {
  pending: { name: "Waiting", tone: "lime" },
  approved: { name: "Approved", tone: "mint" },
  rejected: { name: "Rejected", tone: "red" },
  changes: { name: "Changes asked", tone: "iris" },
};

export function ApprovalsView({ sub }: { sub: string }) {
  if (sub === "decided") return <Decided />;
  if (sub === "rules") return <Rules />;
  return <Waiting />;
}

function NewRequest() {
  const request = useBoss((s) => s.request);
  return (
    <FormDialog
      title="New approval request"
      submit="Send for approval"
      trigger={
        <Button size="sm" variant="secondary">
          New request
        </Button>
      }
      fields={[
        { name: "title", label: "What needs a decision", required: true },
        {
          name: "kind",
          label: "Type",
          type: "select",
          options: Object.entries(KIND).map(([value, k]) => ({ value, label: k.name })),
        },
        { name: "amount", label: "Amount, if it involves money", type: "number" },
        { name: "detail", label: "Why", type: "textarea" },
      ]}
      onSubmit={(v) =>
        request({
          title: v["title"] ?? "",
          kind: (v["kind"] as Approval["kind"]) || "financial",
          detail: v["detail"] ?? "",
          ...(v["amount"] ? { amount: Number(v["amount"]) } : {}),
        })
      }
    />
  );
}

function Waiting() {
  const { approvals, currency, decide } = useBoss();
  const [kind, setKind] = useState<"all" | Approval["kind"]>("all");
  const pending = approvals.filter((a) => a.status === "pending");
  const shown = pending.filter((a) => kind === "all" || a.kind === kind);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Choice
          label="Type of request"
          value={kind}
          onChange={setKind}
          options={[
            { id: "all", name: `All ${pending.length}` },
            { id: "financial", name: "Financial" },
            { id: "critical", name: "Critical" },
            { id: "agent", name: "Agents" },
          ]}
        />
        <NewRequest />
      </div>
      {shown.length === 0 && (
        <Empty>
          Nothing is waiting for you here. Refunds, payments and restarts arrive here before they
          happen.
        </Empty>
      )}
      {shown.map((a) => (
        <article key={a.id} className="glass rounded-2xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
            <div className="min-w-0 flex-1 basis-60">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={KIND[a.kind].tone}>{KIND[a.kind].name}</Pill>
                <ExampleTag show={a.example} />
              </div>
              <h3 className="mt-3 text-xl font-semibold break-words">{a.title}</h3>
              <p className="mt-1.5 max-w-[60ch] text-muted-foreground">{a.detail}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                From {a.from}, {ago(a.createdAt)}
              </p>
            </div>
            {a.amount !== undefined && (
              <p className="text-4xl font-medium tracking-tighter">{money(a.amount, currency)}</p>
            )}
          </div>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Button onClick={() => decide(a.id, "approved", "")}>Approve</Button>
            <FormDialog
              title="Ask for changes"
              description={a.title}
              submit="Send back"
              trigger={<Button variant="secondary">Ask for changes</Button>}
              fields={[
                { name: "note", label: "What should change", type: "textarea", required: true },
              ]}
              onSubmit={(v) => decide(a.id, "changes", v["note"] ?? "")}
            />
            <FormDialog
              title="Reject this request"
              description={a.title}
              submit="Reject"
              trigger={<Button variant="destructive">Reject</Button>}
              fields={[{ name: "note", label: "Reason, kept in your records", type: "textarea" }]}
              onSubmit={(v) => decide(a.id, "rejected", v["note"] ?? "")}
            />
          </div>
        </article>
      ))}
    </div>
  );
}

export function DecisionList({ empty }: { empty: string }) {
  const { approvals, currency, resend } = useBoss();
  const done = approvals
    .filter((a) => a.status !== "pending")
    .sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));
  if (!done.length) return <Empty>{empty}</Empty>;
  return (
    <ul>
      {done.map((a) => (
        <Row
          key={a.id}
          title={a.title}
          tag={
            <>
              <Pill tone={STATUS[a.status].tone}>{STATUS[a.status].name}</Pill>
              <ExampleTag show={a.example} />
            </>
          }
          detail={
            <>
              From {a.from}. {a.decidedAt && dayTime(a.decidedAt)}
              {a.note && <span className="mt-1 block text-foreground">{a.note}</span>}
            </>
          }
        >
          {a.amount !== undefined && (
            <span className="text-lg font-medium">{money(a.amount, currency)}</span>
          )}
          {a.status === "changes" && (
            <Button size="sm" variant="secondary" onClick={() => resend(a.id)}>
              Send again
            </Button>
          )}
        </Row>
      ))}
    </ul>
  );
}

function Decided() {
  return (
    <Glass title="Decided">
      <DecisionList empty="Your decisions will be listed here, each with its reason and time." />
    </Glass>
  );
}

function Rules() {
  const { rules, change } = useBoss();
  const set = (key: keyof typeof rules, on: boolean, text: string) =>
    change(
      "approvals",
      `${on ? "AYRA must now ask" : "AYRA no longer has to ask"} before ${text}`,
      (s) => void (s.rules[key] = on),
      "warn",
    );
  return (
    <div className="grid gap-4 @3xl:grid-cols-2">
      <Glass title="Always needs you" note="These cannot be switched off.">
        <ul>
          <Row title="Refunds" detail="No refund is recorded until you approve it." />
          <Row title="Payments AYRA prepares" detail="Every amount, large or small." />
          <Row title="Restarting the system" detail="After an emergency stop or a shutdown." />
        </ul>
      </Glass>
      <Glass title="AYRA asks first" note="Choose what she may do on her own.">
        <ul>
          <SwitchRow
            title="Turning an agent on"
            on={rules.agentStart}
            onChange={(on) => set("agentStart", on, "turning an agent on")}
          />
          <SwitchRow
            title="Adding a task"
            on={rules.tasks}
            onChange={(on) => set("tasks", on, "adding a task")}
          />
          <SwitchRow
            title="Scheduling a meeting"
            on={rules.meetings}
            onChange={(on) => set("meetings", on, "scheduling a meeting")}
          />
        </ul>
      </Glass>
    </div>
  );
}
