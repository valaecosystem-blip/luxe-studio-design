import { Download } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dayKey, dayTime, money } from "@/lib/boss/fmt";
import { MODULES } from "@/lib/boss/modules";
import { useGo } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";
import type { BossEvent } from "@/lib/boss/types";
import { cn } from "@/lib/utils";

import { Choice, Empty, Glass, Row } from "../kit";
import { DecisionList } from "./approvals";
import { ModuleIcon } from "./roles";

const DOT = {
  info: "bg-muted-foreground",
  good: "bg-mint",
  warn: "bg-lime",
  critical: "bg-destructive",
};

export function EventList({ events }: { events: BossEvent[] }) {
  return (
    <ol>
      {events.map((e) => (
        <li key={e.id} className="flex gap-3.5 border-b py-3 first:pt-0 last:border-0 last:pb-0">
          <span aria-hidden className={cn("mt-2 size-2 shrink-0 rounded-full", DOT[e.level])} />
          <div className="min-w-0">
            <p className="leading-snug break-words">{e.text}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {e.actor}, {dayTime(e.at)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function saveCsv(name: string, rows: string[][]) {
  // A leading =, +, - or @ would run as a formula in a spreadsheet, so it is quoted as text.
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const blob = new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}-${dayKey(new Date())}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function ReportsView({ sub }: { sub: string }) {
  if (sub === "decisions") {
    return (
      <Glass title="Decision records">
        <DecisionList empty="No decisions recorded yet. Each approval you decide becomes a permanent record here." />
      </Glass>
    );
  }
  if (sub === "audit") return <Audit />;
  return <Summary />;
}

function Summary() {
  const s = useBoss();
  const go = useGo();
  const total = (type: "in" | "out") =>
    s.transactions.filter((t) => t.type === type).reduce((n, t) => n + t.amount, 0);
  const rows: { id: string; view: string; name: string; line: string; data: () => string[][] }[] = [
    {
      id: "approvals",
      view: "approvals/decided",
      name: "Approvals report",
      line: `${s.approvals.filter((a) => a.status === "approved").length} approved, ${s.approvals.filter((a) => a.status === "rejected").length} rejected, ${s.approvals.filter((a) => a.status === "pending").length} waiting`,
      data: () => [
        ["Request", "Type", "From", "Status", "Amount", "Note", "Asked", "Decided", "Example"],
        ...s.approvals.map((a) => [
          a.title,
          a.kind,
          a.from,
          a.status,
          String(a.amount ?? ""),
          a.note,
          a.createdAt,
          a.decidedAt ?? "",
          a.example ? "yes" : "",
        ]),
      ],
    },
    {
      id: "finance",
      view: "finance/overview",
      name: "Financial report",
      line: `${money(total("in"), s.currency)} in, ${money(total("out"), s.currency)} out`,
      data: () => [
        ["Date", "Direction", "Description", "Category", "Amount", "Currency", "Example"],
        ...s.transactions.map((t) => [
          t.date,
          t.type,
          t.label,
          t.category,
          String(t.amount),
          s.currency,
          t.example ? "yes" : "",
        ]),
      ],
    },
    {
      id: "tasks",
      view: "tasks/board",
      name: "Task report",
      line: `${s.tasks.filter((t) => t.status === "done").length} done, ${s.tasks.filter((t) => t.status !== "done").length} open`,
      data: () => [
        ["Task", "Owner", "Due", "Status", "Created", "Example"],
        ...s.tasks.map((t) => [
          t.title,
          s.agents.find((a) => a.id === t.owner)?.name ?? "",
          t.due,
          t.status,
          t.createdAt,
          t.example ? "yes" : "",
        ]),
      ],
    },
    {
      id: "meetings",
      view: "meetings/list",
      name: "Meeting report",
      line: `${s.meetings.filter((m) => m.held).length} held, ${s.meetings.filter((m) => !m.held).length} planned`,
      data: () => [
        ["Meeting", "When", "Guests", "Notes", "Decisions", "Held", "Example"],
        ...s.meetings.map((m) => [
          m.title,
          m.at,
          m.guests.join("; "),
          m.notes,
          m.decisions.join("; "),
          m.held ? "yes" : "no",
          m.example ? "yes" : "",
        ]),
      ],
    },
    {
      id: "agents",
      view: "agents/registry",
      name: "Agent report",
      line: `${s.agents.filter((a) => a.on).length} on, ${s.agents.filter((a) => !a.on).length} off`,
      data: () => [
        ["Agent", "Handles", "On", "Open tasks", "Done tasks"],
        ...s.agents.map((a) => [
          a.name,
          a.role,
          a.on ? "yes" : "no",
          String(s.tasks.filter((t) => t.owner === a.id && t.status !== "done").length),
          String(s.tasks.filter((t) => t.owner === a.id && t.status === "done").length),
        ]),
      ],
    },
  ];
  return (
    <Glass
      title="Reports"
      note="Counted from your own records. Download any of them as a spreadsheet."
    >
      <ul>
        {rows.map((r) => (
          <Row
            key={r.id}
            title={r.name}
            detail={r.line}
            lead={<ModuleIcon src={MODULES.find((m) => m.id === r.id)?.icon ?? ""} />}
          >
            <Button size="sm" variant="ghost" onClick={() => go(r.view)}>
              Open
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => saveCsv(r.name.toLowerCase().replace(/ /g, "-"), r.data())}
              aria-label={`Download ${r.name}`}
            >
              <Download /> Download
            </Button>
          </Row>
        ))}
      </ul>
    </Glass>
  );
}

function Audit() {
  const events = useBoss((s) => s.events);
  const [who, setWho] = useState<"all" | "boss" | "ayra" | "auto">("all");
  const [q, setQ] = useState("");
  const [count, setCount] = useState(50);
  const shown = events.filter((e) => {
    const auto = e.actor === "Automation";
    const ayra = e.actor === "AYRA";
    if (who === "ayra" ? !ayra : who === "auto" ? !auto : who === "boss" ? ayra || auto : false)
      return false;
    return `${e.text} ${e.actor}`.toLowerCase().includes(q.toLowerCase());
  });
  return (
    <Glass
      title="Audit history"
      note="Everything done in this panel, newest first. It cannot be edited."
      action={
        <Button
          size="sm"
          variant="secondary"
          disabled={!shown.length}
          onClick={() =>
            saveCsv("audit-history", [
              ["When", "Who", "Module", "What", "Level"],
              ...shown.map((e) => [e.at, e.actor, e.module, e.text, e.level]),
            ])
          }
        >
          <Download /> Download
        </Button>
      }
    >
      <div className="mb-5 flex flex-wrap gap-3">
        <Choice
          label="Who"
          value={who}
          onChange={setWho}
          options={[
            { id: "all", name: "Everyone" },
            { id: "boss", name: "You" },
            { id: "ayra", name: "AYRA" },
            { id: "auto", name: "Automations" },
          ]}
        />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search the history"
          placeholder="Search the history"
          className="max-w-64 min-w-40 flex-1"
        />
      </div>
      {shown.length ? (
        <EventList events={shown.slice(0, count)} />
      ) : (
        <Empty>Nothing matches.</Empty>
      )}
      {shown.length > count && (
        <Button className="mt-5" variant="secondary" onClick={() => setCount(count + 100)}>
          Show older
        </Button>
      )}
    </Glass>
  );
}
