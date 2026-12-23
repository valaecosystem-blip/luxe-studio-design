import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { dayKey, dayTime, nowIso, uid } from "@/lib/boss/fmt";
import { newTask, useBoss } from "@/lib/boss/store";
import type { Meeting } from "@/lib/boss/types";
import { cn } from "@/lib/utils";

import { Empty, ExampleTag, FormDialog, Glass, Pill, Row, SureButton } from "../kit";

export function MeetingsView({ sub }: { sub: string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [newDay, setNewDay] = useState<string | null>(null);
  const change = useBoss((s) => s.change);
  return (
    <>
      {sub === "list" ? (
        <List open={setOpenId} add={() => setNewDay(dayKey(new Date()))} />
      ) : sub === "followups" ? (
        <FollowUps open={setOpenId} />
      ) : (
        <Calendar open={setOpenId} add={setNewDay} />
      )}
      <FormDialog
        open={newDay !== null}
        onOpenChange={(o) => !o && setNewDay(null)}
        title="New meeting"
        description="Saved to your calendar. Invitations aren't sent yet."
        submit="Add meeting"
        fields={[
          { name: "title", label: "What is it about", required: true },
          {
            name: "at",
            label: "When",
            type: "datetime-local",
            required: true,
            value: `${newDay ?? dayKey(new Date())}T10:00`,
          },
          {
            name: "minutes",
            label: "Length",
            type: "select",
            value: "30",
            options: ["15", "30", "45", "60", "90"].map((m) => ({
              value: m,
              label: `${m} minutes`,
            })),
          },
          { name: "guests", label: "Who joins, separated by commas", placeholder: "Orbit, Meera" },
          { name: "agenda", label: "Agenda", type: "textarea" },
        ]}
        onSubmit={(v) =>
          change(
            "meetings",
            `Scheduled "${v["title"]}"`,
            (s) =>
              void s.meetings.push({
                id: uid(),
                title: v["title"] ?? "",
                at: new Date(v["at"] ?? "").toISOString(),
                minutes: Number(v["minutes"]),
                guests: (v["guests"] ?? "")
                  .split(",")
                  .map((g) => g.trim())
                  .filter(Boolean),
                agenda: v["agenda"] ?? "",
                notes: "",
                decisions: [],
                actions: [],
                held: false,
              }),
          )
        }
      />
      <MeetingDialog id={openId} close={() => setOpenId(null)} />
    </>
  );
}

function Calendar({ open, add }: { open: (id: string) => void; add: (day: string) => void }) {
  const meetings = useBoss((s) => s.meetings);
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const days = eachDayOfInterval({
    start: startOfWeek(month, { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  });
  return (
    <Glass
      title={format(month, "MMMM yyyy")}
      action={
        <div className="flex items-center gap-2">
          <Button
            size="icon-sm"
            variant="secondary"
            aria-label="Previous month"
            onClick={() => setMonth(addMonths(month, -1))}
          >
            <ChevronLeft />
          </Button>
          <Button
            size="icon-sm"
            variant="secondary"
            aria-label="Next month"
            onClick={() => setMonth(addMonths(month, 1))}
          >
            <ChevronRight />
          </Button>
          <Button size="sm" className="ml-1" onClick={() => add(dayKey(new Date()))}>
            New meeting
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-7 gap-1 text-sm">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="px-1.5 pb-1 text-muted-foreground">
            {d}
          </div>
        ))}
        {days.map((d) => {
          const mine = meetings
            .filter((m) => dayKey(parseISO(m.at)) === dayKey(d))
            .sort((a, b) => a.at.localeCompare(b.at));
          return (
            <div
              key={d.toISOString()}
              className={cn(
                "group well relative min-h-16 min-w-0 rounded-lg p-1.5 @3xl:min-h-24",
                !isSameMonth(d, month) && "opacity-40",
              )}
            >
              <button
                type="button"
                onClick={() => add(dayKey(d))}
                aria-label={`Add a meeting on ${format(d, "d MMMM")}`}
                className="absolute inset-0 cursor-pointer rounded-lg transition-colors hover:bg-foreground/6"
              >
                <Plus
                  aria-hidden
                  className="absolute top-2 right-2 size-3.5 opacity-0 group-hover:opacity-70"
                />
              </button>
              <span
                className={cn(
                  "pointer-events-none relative grid size-6 place-items-center rounded-md font-medium",
                  isToday(d) && "bg-lime text-ink",
                )}
              >
                {format(d, "d")}
              </span>
              {mine.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => open(m.id)}
                  title={m.title}
                  className="relative mt-1 block w-full cursor-pointer truncate rounded-md bg-mint px-1.5 py-1 text-left text-xs font-semibold text-ink hover:brightness-110"
                >
                  {m.title}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </Glass>
  );
}

function List({ open, add }: { open: (id: string) => void; add: () => void }) {
  const meetings = useBoss((s) => s.meetings);
  const now = nowIso();
  const coming = meetings
    .filter((m) => !m.held && m.at >= now)
    .sort((a, b) => a.at.localeCompare(b.at));
  const past = meetings
    .filter((m) => m.held || m.at < now)
    .sort((a, b) => b.at.localeCompare(a.at));
  const rows = (list: Meeting[]) => (
    <ul>
      {list.map((m) => (
        <Row
          key={m.id}
          title={m.title}
          tag={
            <>
              {m.held && <Pill tone="mint">Held</Pill>}
              <ExampleTag show={m.example} />
            </>
          }
          detail={`${dayTime(m.at)}, ${m.minutes} minutes${m.guests.length ? `. With ${m.guests.join(", ")}` : ""}`}
        >
          <Button size="sm" variant="secondary" onClick={() => open(m.id)}>
            {m.held || m.at < now ? "Minutes" : "Open"}
          </Button>
        </Row>
      ))}
    </ul>
  );
  return (
    <div className="grid gap-4 @4xl:grid-cols-2">
      <Glass
        title="Coming up"
        action={
          <Button size="sm" onClick={add}>
            New meeting
          </Button>
        }
      >
        {coming.length ? (
          rows(coming)
        ) : (
          <Empty>No meetings are planned. Tell AYRA "schedule a meeting tomorrow at 4pm".</Empty>
        )}
      </Glass>
      <Glass title="Earlier">
        {past.length ? rows(past) : <Empty>Past meetings and their minutes are kept here.</Empty>}
      </Glass>
    </div>
  );
}

function FollowUps({ open }: { open: (id: string) => void }) {
  const { meetings, change } = useBoss();
  const items = meetings
    .flatMap((m) => m.actions.map((a) => ({ m, a })))
    .sort((x, y) => Number(x.a.done) - Number(y.a.done));
  return (
    <Glass title="Follow-ups" note="Everything agreed in a meeting that someone still has to do.">
      {items.length === 0 ? (
        <Empty>Nothing to follow up. Add action items inside a meeting and they appear here.</Empty>
      ) : (
        <ul>
          {items.map(({ m, a }) => (
            <Row
              key={a.id}
              lead={
                <Checkbox
                  checked={a.done}
                  aria-label={`${a.text} is done`}
                  className="size-5"
                  onCheckedChange={(c) =>
                    change(
                      "meetings",
                      `${c ? "Finished" : "Reopened"} follow-up: ${a.text}`,
                      (s) => {
                        const x = s.meetings
                          .find((y) => y.id === m.id)
                          ?.actions.find((y) => y.id === a.id);
                        if (x) x.done = c === true;
                      },
                      c ? "good" : "info",
                    )
                  }
                />
              }
              title={
                <span className={a.done ? "text-muted-foreground line-through" : ""}>{a.text}</span>
              }
              detail={`${a.owner || "No one yet"}, from ${m.title}`}
            >
              <Button size="sm" variant="ghost" onClick={() => open(m.id)}>
                Open meeting
              </Button>
            </Row>
          ))}
        </ul>
      )}
    </Glass>
  );
}

function MeetingDialog({ id, close }: { id: string | null; close: () => void }) {
  const { meetings, workflows, change, quiet } = useBoss();
  const [decision, setDecision] = useState("");
  const [action, setAction] = useState("");
  const [owner, setOwner] = useState("");
  const m = meetings.find((x) => x.id === id);
  const edit = (text: string, fn: (x: Meeting) => void) =>
    change("meetings", text, (s) => {
      const x = s.meetings.find((y) => y.id === id);
      if (x) fn(x);
    });
  const type = (key: "agenda" | "notes", value: string) =>
    quiet((s) => {
      const x = s.meetings.find((y) => y.id === id);
      if (x) x[key] = value;
    });
  return (
    <Dialog open={!!m} onOpenChange={(o) => !o && close()}>
      {m && (
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="pr-8 text-2xl">{m.title}</DialogTitle>
            <DialogDescription>
              {dayTime(m.at)}, {m.minutes} minutes
              {m.guests.length ? `. With ${m.guests.join(", ")}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="agenda">Agenda</Label>
              <Textarea
                id="agenda"
                rows={5}
                value={m.agenda}
                onChange={(e) => type("agenda", e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="notes">Notes and minutes</Label>
              <Textarea
                id="notes"
                rows={5}
                value={m.notes}
                onChange={(e) => type("notes", e.target.value)}
              />
            </div>
          </div>
          <div>
            <h4 className="font-semibold">Decisions</h4>
            <ul className="mt-2 space-y-1.5">
              {m.decisions.map((d, i) => (
                <li key={`${i}-${d}`} className="well rounded-lg px-3 py-2 text-sm">
                  {d}
                </li>
              ))}
            </ul>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!decision.trim()) return;
                edit(
                  `Decided in "${m.title}": ${decision.trim()}`,
                  (x) => void x.decisions.push(decision.trim()),
                );
                setDecision("");
              }}
            >
              <Input
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
                aria-label="New decision"
                placeholder="What was decided"
              />
              <Button type="submit" variant="secondary" className="h-10">
                Add
              </Button>
            </form>
          </div>
          <div>
            <h4 className="font-semibold">Action items</h4>
            <ul className="mt-2 space-y-1.5">
              {m.actions.map((a) => (
                <li key={a.id} className="well rounded-lg px-3 py-2 text-sm">
                  {a.text} <span className="text-muted-foreground">{a.owner}</span>
                </li>
              ))}
            </ul>
            <form
              className="mt-2 flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const text = action.trim();
                if (!text) return;
                change("meetings", `Action item from "${m.title}": ${text}`, (s) => {
                  s.meetings
                    .find((y) => y.id === id)
                    ?.actions.push({ id: uid(), text, owner: owner.trim(), done: false });
                  if (workflows.actions) {
                    const who = s.agents.find(
                      (x) => x.on && x.name.toLowerCase() === owner.trim().toLowerCase(),
                    );
                    s.tasks.unshift(
                      newTask({
                        title: text,
                        owner: who?.id ?? "",
                        ...(m.example ? { example: true } : {}),
                      }),
                    );
                  }
                });
                setAction("");
                setOwner("");
              }}
            >
              <Input
                value={action}
                onChange={(e) => setAction(e.target.value)}
                aria-label="New action item"
                placeholder="What has to be done"
                className="min-w-40 flex-2"
              />
              <Input
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                aria-label="Who does it"
                placeholder="Who"
                className="min-w-24 flex-1"
              />
              <Button type="submit" variant="secondary" className="h-10">
                Add
              </Button>
            </form>
            {workflows.actions && (
              <p className="mt-2 text-sm text-muted-foreground">
                Each action item also becomes a task.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5 border-t pt-5">
            <Button
              onClick={() =>
                edit(
                  `${m.held ? "Reopened" : "Marked as held"}: "${m.title}"`,
                  (x) => void (x.held = !m.held),
                )
              }
            >
              {m.held ? "Reopen meeting" : "Mark as held"}
            </Button>
            <SureButton
              size="default"
              onSure={() => {
                change(
                  "meetings",
                  `Cancelled "${m.title}"`,
                  (s) => void (s.meetings = s.meetings.filter((x) => x.id !== m.id)),
                  "warn",
                );
                close();
              }}
            >
              Cancel meeting
            </SureButton>
            <p className="text-sm text-muted-foreground">
              Written summaries by AYRA need her AI brain.
            </p>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
