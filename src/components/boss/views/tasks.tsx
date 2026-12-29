import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { day, dayKey } from "@/lib/boss/fmt";
import { useBrainReady } from "@/lib/boss/link";
import { newTask, useBoss } from "@/lib/boss/store";
import type { State, Task, TaskStatus } from "@/lib/boss/types";
import { cn } from "@/lib/utils";

import { Empty, ExampleTag, FormDialog, Glass, Pill, SureButton, SwitchRow } from "../kit";

export function TasksView({ sub }: { sub: string }) {
  if (sub === "recovery") return <Recovery />;
  if (sub === "workflows") return <Automations />;
  return <Board />;
}

/** Whether a task sits behind another one, directly or further up the line. */
const waitsFor = (t: Task, id: string, tasks: Task[], seen = 0): boolean =>
  t.after === id ||
  (seen < tasks.length && tasks.some((x) => x.id === t.after && waitsFor(x, id, tasks, seen + 1)));

/** Adds a task, or edits one. Who does it is changed on the card, where the hand-over rules apply. */
function TaskForm({ t }: { t?: Task }) {
  const { agents, people, tasks, change } = useBoss();
  const or = (x?: string) => (x && x !== "none" ? x : "");
  return (
    <FormDialog
      title={t ? "Edit task" : "New task"}
      submit={t ? "Save" : "Add task"}
      trigger={
        <Button size="sm" variant={t ? "ghost" : "default"}>
          {t ? "Edit" : "New task"}
        </Button>
      }
      fields={[
        { name: "title", label: "What has to be done", required: true, value: t?.title ?? "" },
        ...(t
          ? []
          : [
              {
                name: "owner",
                label: "Who does it",
                type: "select" as const,
                value: "none",
                options: [
                  { value: "none", label: "Decide later" },
                  ...agents
                    .filter((a) => a.on)
                    .map((a) => ({ value: a.id, label: `${a.name}, ${a.role}` })),
                  ...people.filter((p) => p.active).map((p) => ({ value: p.id, label: p.name })),
                ],
              },
            ]),
        ...(t?.run
          ? []
          : [{ name: "due", label: "Due date", type: "date" as const, value: t?.due ?? "" }]),
        {
          name: "after",
          label: "Wait for another task",
          type: "select",
          value: tasks.some((x) => x.id === t?.after) ? (t?.after ?? "none") : "none",
          options: [
            { value: "none", label: "No, start any time" },
            ...tasks
              .filter(
                (x) =>
                  x.id === t?.after ||
                  (x.status !== "done" && x.id !== t?.id && !(t && waitsFor(x, t.id, tasks))),
              )
              .map((x) => ({ value: x.id, label: x.title })),
          ],
        },
      ]}
      onSubmit={(v) => {
        const title = v["title"] ?? "";
        const after = or(v["after"]);
        change("tasks", `${t ? "Edited" : "Added"} task "${title}"`, (s) => {
          if (!t) {
            s.tasks.unshift(newTask({ title, owner: or(v["owner"]), due: v["due"] ?? "", after }));
            return;
          }
          const x = s.tasks.find((y) => y.id === t.id);
          if (x) Object.assign(x, { title, after, due: v["due"] ?? x.due });
        });
      }}
    />
  );
}

const NEXT: Partial<Record<TaskStatus, { to: TaskStatus; name: string }>> = {
  queued: { to: "doing", name: "Start" },
  doing: { to: "review", name: "Ready to check" },
  review: { to: "done", name: "Checked, done" },
};

function TaskCard({ t }: { t: Task }) {
  const { agents, people, tasks, moveTask, handOff, change } = useBoss();
  const next = NEXT[t.status];
  const tell = (problem: string | null) => problem && toast.error(problem);
  const late = t.due && t.due < dayKey(new Date()) && t.status !== "done";
  const before = tasks.find((x) => x.id === t.after);
  return (
    <li className="glass rounded-xl p-3.5">
      <p className="leading-snug font-medium break-words">{t.title}</p>
      <div className="mt-2 flex flex-wrap gap-1.5 empty:hidden">
        {t.due && (
          <Pill tone={late ? "red" : "plain"}>{late ? `Late, ${day(t.due)}` : day(t.due)}</Pill>
        )}
        {before && before.status !== "done" && <Pill tone="lime">Waits for another task</Pill>}
        {t.status === "blocked" && <Pill tone="red">Blocked</Pill>}
        {t.status === "failed" && <Pill tone="red">Failed</Pill>}
        <ExampleTag show={t.example} />
      </div>
      <div className="mt-3">
        <Select
          value={t.owner || "none"}
          onValueChange={(v) => tell(handOff(t.id, v === "none" ? "" : v))}
        >
          <SelectTrigger aria-label={`Who does "${t.title}"`} className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No one yet</SelectItem>
            {agents.map((a) => (
              <SelectItem key={a.id} value={a.id} disabled={!a.on}>
                {a.name}
              </SelectItem>
            ))}
            {people.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {next && (
          <Button size="sm" onClick={() => tell(moveTask(t.id, next.to))}>
            {next.name}
          </Button>
        )}
        {t.status === "review" && (
          <Button size="sm" variant="secondary" onClick={() => tell(moveTask(t.id, "doing"))}>
            Not right yet
          </Button>
        )}
        {t.status === "doing" && (
          <>
            <Button size="sm" variant="ghost" onClick={() => tell(moveTask(t.id, "blocked"))}>
              Blocked
            </Button>
            <Button size="sm" variant="ghost" onClick={() => tell(moveTask(t.id, "failed"))}>
              Failed
            </Button>
          </>
        )}
        {(t.status === "blocked" || t.status === "failed") && (
          <Button size="sm" onClick={() => tell(moveTask(t.id, "queued"))}>
            Try again
          </Button>
        )}
        {t.status !== "done" && <TaskForm t={t} />}
        {t.status !== "doing" && t.status !== "review" && (
          <SureButton
            onSure={() =>
              change(
                "tasks",
                `Deleted task "${t.title}"`,
                (s) => void (s.tasks = s.tasks.filter((x) => x.id !== t.id)),
                "warn",
              )
            }
          >
            Delete
          </SureButton>
        )}
      </div>
    </li>
  );
}

const COLUMNS: { id: TaskStatus; name: string; bar: string }[] = [
  { id: "queued", name: "Queue", bar: "bg-offwhite" },
  { id: "doing", name: "In progress", bar: "bg-iris" },
  { id: "review", name: "To check", bar: "bg-lime" },
  { id: "done", name: "Done", bar: "bg-mint" },
];

function Board() {
  const tasks = useBoss((s) => s.tasks);
  const brain = useBrainReady();
  const stuck = tasks.filter((t) => t.status === "blocked" || t.status === "failed").length;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[60ch] text-sm text-muted-foreground">
          {brain
            ? "Move tasks along by hand, or press Task beside AYRA to run one or set its time."
            : "You move tasks along by hand. Log in under Key to let agents work on them."}
          {stuck > 0 && ` ${stuck} ${stuck === 1 ? "is" : "are"} in Failed & blocked.`}
        </p>
        <TaskForm />
      </div>
      {tasks.length === 0 ? (
        <Empty>No tasks yet. Add one, or tell AYRA "ask Orbit to plan the week by Friday".</Empty>
      ) : (
        <div className="grid items-start gap-4 @xl:grid-cols-2 @5xl:grid-cols-4">
          {COLUMNS.map((c) => {
            const list = tasks.filter((t) => t.status === c.id);
            return (
              <section key={c.id} className="well min-w-0 rounded-2xl p-3">
                <h3 className="flex items-center gap-2.5 px-1 pb-3 font-semibold">
                  <span aria-hidden className={cn("h-4 w-1.5 rounded-full", c.bar)} />
                  {c.name}
                  <span className="ml-auto text-muted-foreground">{list.length}</span>
                </h3>
                <ul className="space-y-3">
                  {list.map((t) => (
                    <TaskCard key={t.id} t={t} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Recovery() {
  const tasks = useBoss((s) => s.tasks);
  const list = tasks.filter((t) => t.status === "blocked" || t.status === "failed");
  if (!list.length)
    return (
      <Empty>
        Nothing is stuck. Tasks you mark as failed or blocked come here so you can try again.
      </Empty>
    );
  return (
    <ul className="grid gap-4 @xl:grid-cols-2 @4xl:grid-cols-3">
      {list.map((t) => (
        <TaskCard key={t.id} t={t} />
      ))}
    </ul>
  );
}

const FLOWS: { id: keyof State["workflows"]; title: string; detail: string }[] = [
  { id: "rejected", title: "When you reject a request", detail: "Add a follow-up task." },
  {
    id: "overdue",
    title: "When an invoice is late",
    detail: "Add a task to remind the client, once per invoice.",
  },
  { id: "actions", title: "When a meeting has an action item", detail: "Turn it into a task." },
  {
    id: "retry",
    title: "When a task fails the first time",
    detail: "Put it back in the queue once.",
  },
];

function Automations() {
  const { workflows, change } = useBoss();
  return (
    <Glass title="Automations" note="These run by themselves while the panel is open.">
      <ul>
        {FLOWS.map((f) => (
          <SwitchRow
            key={f.id}
            title={f.title}
            detail={f.detail}
            on={workflows[f.id]}
            onChange={(on) =>
              change(
                "tasks",
                `Automation "${f.title}" ${on ? "on" : "off"}`,
                (s) => void (s.workflows[f.id] = on),
              )
            }
          />
        ))}
      </ul>
    </Glass>
  );
}
