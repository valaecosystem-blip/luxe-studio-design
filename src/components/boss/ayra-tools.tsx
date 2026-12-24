import { addDays } from "date-fns";
import {
  CalendarDays,
  Clock,
  Mic,
  Pause,
  Play,
  Plus,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { dayKey, dayTime } from "@/lib/boss/fmt";
import { runTask, talk } from "@/lib/boss/run";
import { newTask, useBoss } from "@/lib/boss/store";
import type { Repeat, Task } from "@/lib/boss/types";
import { hush, stopListening, useAyra } from "@/lib/boss/voice";

import { SureButton } from "./kit";

const REPEATS: Record<Repeat, string> = {
  once: "Does not repeat",
  day: "Daily",
  week: "Weekly",
  month: "Monthly",
};
const STATUS: Partial<Record<Task["status"], string>> = {
  doing: "Working on it",
  review: "Ready for you to check",
  failed: "Failed",
  blocked: "Blocked",
};

export function TaskPanel() {
  const { tasks, change } = useBoss();
  const [adding, setAdding] = useState(false);
  const mine = tasks.filter((t) => t.status !== "done");
  const edit = (id: string, text: string, fn: (t: Task) => void) =>
    change("tasks", text, (s) => {
      const t = s.tasks.find((x) => x.id === id);
      if (t) fn(t);
    });
  return (
    <div className="space-y-3">
      {adding ? (
        <NewTask done={() => setAdding(false)} />
      ) : (
        <Button className="h-10 w-full rounded-lg" onClick={() => setAdding(true)}>
          <Plus /> New Task
        </Button>
      )}
      {!mine.length && !adding && <p className="text-sm text-muted-foreground">No tasks yet.</p>}
      <ul className="space-y-2">
        {mine.map((t) => (
          <li key={t.id} className="rounded-lg border p-3">
            <p className="text-sm font-medium break-words">{t.title}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {[
                t.run?.paused ? "Paused" : STATUS[t.status],
                t.run && t.status === "queued" && dayTime(t.run.at),
                t.run && t.run.repeat !== "once" && REPEATS[t.run.repeat],
              ]
                .filter(Boolean)
                .join(", ") || "No time set"}
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              {t.status === "queued" && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-lg px-2"
                  onClick={() => void runTask(t.id)}
                >
                  <Play /> Run Now
                </Button>
              )}
              {t.run && t.status === "queued" && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-lg px-2"
                  onClick={() =>
                    edit(t.id, `${t.run?.paused ? "Resumed" : "Paused"} "${t.title}"`, (x) => {
                      if (x.run) x.run.paused = !x.run.paused;
                    })
                  }
                >
                  {t.run.paused ? <Clock /> : <Pause />} {t.run.paused ? "Resume" : "Pause"}
                </Button>
              )}
              <SureButton
                className="rounded-lg px-2"
                onSure={() =>
                  change(
                    "tasks",
                    `Deleted "${t.title}"`,
                    (s) => void (s.tasks = s.tasks.filter((x) => x.id !== t.id)),
                  )
                }
              >
                <Trash2 /> Delete
              </SureButton>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NewTask({ done }: { done: () => void }) {
  const change = useBoss((s) => s.change);
  const today = dayKey(new Date());
  const tomorrow = dayKey(addDays(new Date(), 1));
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today);
  const [time, setTime] = useState(() => {
    const t = new Date(Date.now() + 3_600_000);
    // Late in the evening the next full hour belongs to tomorrow; stay on the chosen day.
    const hour = dayKey(t) === dayKey(new Date()) ? t.getHours() : 23;
    return `${String(hour).padStart(2, "0")}:${hour === 23 ? "59" : "00"}`;
  });
  const [repeat, setRepeat] = useState<Repeat>("once");
  const [bad, setBad] = useState("");
  const save = (e: FormEvent) => {
    e.preventDefault();
    const at = new Date(`${date}T${time}`);
    if (!title.trim()) return setBad("Write what AYRA should do.");
    if (Number.isNaN(at.getTime())) return setBad("Pick a date and a time.");
    if (at < new Date()) return setBad("That time has passed. Pick a later one.");
    const task = newTask({
      title: title.trim(),
      due: date,
      run: { at: at.toISOString(), repeat, paused: false },
    });
    change("tasks", `Scheduled "${task.title}"`, (s) => void s.tasks.unshift(task));
    done();
  };
  return (
    <form onSubmit={save} className="space-y-3 rounded-lg border p-3">
      <Input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        aria-label="What should AYRA do"
        placeholder="What should AYRA do?"
        className="h-10 rounded-lg"
      />
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["Today", today],
            ["Tomorrow", tomorrow],
          ] as const
        ).map(([name, d]) => (
          <Button
            key={name}
            size="sm"
            variant={date === d ? "default" : "secondary"}
            aria-pressed={date === d}
            className="rounded-lg"
            onClick={() => setDate(d)}
            type="button"
          >
            {name}
          </Button>
        ))}
      </div>
      <label className="block text-xs text-muted-foreground">
        <span className="mb-1 flex items-center gap-1">
          <CalendarDays className="size-3.5" /> Pick Date
        </span>
        <Input
          type="date"
          min={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="h-10 rounded-lg text-foreground"
        />
      </label>
      <label className="block text-xs text-muted-foreground">
        <span className="mb-1 flex items-center gap-1">
          <Clock className="size-3.5" /> Set Time
        </span>
        <Input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="h-10 rounded-lg text-foreground"
        />
      </label>
      <Select value={repeat} onValueChange={(v) => setRepeat(v as Repeat)}>
        <SelectTrigger aria-label="Repeat" className="h-10 rounded-lg">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(REPEATS) as Repeat[]).map((r) => (
            <SelectItem key={r} value={r}>
              {REPEATS[r]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {bad && (
        <p role="alert" className="text-sm text-destructive">
          {bad}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" className="flex-1 rounded-lg">
          Save Task
        </Button>
        <Button type="button" size="sm" variant="ghost" className="rounded-lg" onClick={done}>
          Cancel
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Runs on time while this panel is open.</p>
    </form>
  );
}

export function MicPanel() {
  const { mode, heard, problem } = useAyra();
  const voice = useBoss((s) => s.prefs.voice);
  const quiet = useBoss((s) => s.quiet);
  const listening = mode === "listening";
  return (
    <div className="space-y-3">
      <Button
        variant={listening ? "lime" : "default"}
        className="h-12 w-full rounded-lg"
        onClick={() => (listening ? stopListening() : talk())}
      >
        <Mic /> {listening ? "Listening... tap when done" : "Tap to Speak"}
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          className="rounded-lg"
          disabled={!listening && mode !== "speaking"}
          onClick={() => {
            stopListening();
            hush();
          }}
        >
          <Square /> Stop Voice
        </Button>
        <Button
          variant="secondary"
          className="rounded-lg"
          aria-pressed={!voice}
          onClick={() => {
            if (voice) hush();
            quiet((s) => void (s.prefs.voice = !voice));
          }}
        >
          {voice ? <VolumeX /> : <Volume2 />} {voice ? "Mute" : "Unmute"}
        </Button>
      </div>
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {heard ||
          (voice ? "AYRA speaks her replies aloud." : "AYRA is muted. She replies in text.")}
      </p>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}
