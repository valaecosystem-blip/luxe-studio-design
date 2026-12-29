import { useState } from "react";

import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MODULES } from "@/lib/boss/modules";
import { useGo, useTell } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";

type Hit = { id: string; name: string; note: string; view: string; icon?: string };

/** Search across pages and records, and hand anything else to AYRA. */
export function CommandCenter({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [q, setQ] = useState("");
  const s = useBoss();
  const go = useGo();
  const tell = useTell();
  const done = (fn: () => void) => {
    onOpenChange(false);
    setQ("");
    fn();
  };
  const icon = (id: string) => MODULES.find((m) => m.id === id)?.icon ?? "";
  const pages: Hit[] = MODULES.flatMap((m) =>
    m.subs.map((x) => ({
      id: `${m.id}/${x.id}`,
      name: x.name,
      note: m.name,
      view: `${m.id}/${x.id}`,
      icon: m.icon,
    })),
  );
  pages.push({
    id: "browser",
    name: "Agent Browser",
    note: "Websites, code and files",
    view: "browser",
    icon: icon("monitor"),
  });
  const records: Hit[] = [
    ...s.approvals.map((a) => ({
      id: a.id,
      name: a.title,
      note: "Approval",
      view: a.status === "pending" ? "approvals/pending" : "approvals/decided",
      icon: icon("approvals"),
    })),
    ...s.tasks.map((t) => ({
      id: t.id,
      name: t.title,
      note: "Task",
      view: "tasks/board",
      icon: icon("tasks"),
    })),
    ...s.invoices.map((i) => ({
      id: i.id,
      name: `${i.number}, ${i.client}`,
      note: "Invoice",
      view: "finance/invoices",
      icon: icon("finance"),
    })),
    ...s.licences.map((l) => ({
      id: l.id,
      name: `${l.holder}, ${l.key}`,
      note: "Licence",
      view: "finance/licences",
      icon: icon("finance"),
    })),
    ...s.subscriptions.map((x) => ({
      id: x.id,
      name: `${x.client}, ${x.plan}`,
      note: "Subscription",
      view: "finance/subscriptions",
      icon: icon("finance"),
    })),
    ...s.meetings.map((m) => ({
      id: m.id,
      name: m.title,
      note: "Meeting",
      view: "meetings/list",
      icon: icon("meetings"),
    })),
    ...s.people.map((p) => ({
      id: p.id,
      name: p.name,
      note: "Person",
      view: "roles/people",
      icon: icon("roles"),
    })),
    ...s.agents.map((a) => ({
      id: a.id,
      name: a.name,
      note: `Agent, ${a.role}`,
      view: "agents/registry",
      icon: icon("agents"),
    })),
  ];
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const match = (h: Hit) => words.every((w) => `${h.name} ${h.note}`.toLowerCase().includes(w));
  const foundPages = pages.filter(match).slice(0, q ? 6 : 9);
  const found = q ? records.filter(match).slice(0, 8) : [];
  const row = (h: Hit) => (
    <CommandItem
      key={h.id}
      value={h.id}
      onSelect={() => done(() => go(h.view))}
      className="gap-3 rounded-lg px-3 py-2.5"
    >
      <img src={h.icon} alt="" className="size-7 object-contain" />
      <span className="min-w-0 truncate font-medium">{h.name}</span>
      <span className="ml-auto shrink-0 text-sm text-muted-foreground">{h.note}</span>
    </CommandItem>
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[12%] max-w-xl translate-y-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Search or give an instruction</DialogTitle>
        <DialogDescription className="sr-only">
          Find a page or record, or tell AYRA what to do.
        </DialogDescription>
        <Command shouldFilter={false}>
          <CommandInput
            value={q}
            onValueChange={setQ}
            placeholder="Search or give an instruction"
            className="h-14 text-base"
          />
          <CommandList className="max-h-[60dvh] p-2">
            {found.length > 0 && <CommandGroup heading="Records">{found.map(row)}</CommandGroup>}
            {foundPages.length > 0 && (
              <CommandGroup heading="Pages">{foundPages.map(row)}</CommandGroup>
            )}
            {q.trim() && (
              <CommandGroup heading="AYRA">
                <CommandItem
                  value="ask-ayra"
                  onSelect={() => done(() => tell(q))}
                  className="rounded-lg px-3 py-2.5 font-medium"
                >
                  Tell AYRA: "{q.trim()}"
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
