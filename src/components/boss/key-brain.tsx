import { useServerFn } from "@tanstack/react-start";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import {
  Asterisk,
  Check,
  Eye,
  EyeOff,
  Github,
  Mic,
  Plus,
  Save,
  SquareTerminal,
  Trash2,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { forgetPassword, keepPassword, showPassword } from "@/lib/boss/brain.functions";
import { nowIso, uid } from "@/lib/boss/fmt";
import { signIn, signOut, useLink } from "@/lib/boss/link";
import { memoriesFor } from "@/lib/boss/memory";
import { useGo } from "@/lib/boss/nav";
import { openLogin } from "@/lib/boss/run";
import { useBoss } from "@/lib/boss/store";
import type { BrainId, VaultKey } from "@/lib/boss/types";
import { listen, stopListening, useAyra } from "@/lib/boss/voice";
import { checkSite } from "@/lib/browser/site.functions";
import { cn } from "@/lib/utils";

import { FormDialog, SureButton, SwitchRow } from "./kit";

function siteOf(raw: string) {
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return u.hostname.includes(".") ? u : null;
  } catch {
    return null;
  }
}

export function SiteIcon({ url, label, icon }: { url: string; label: string; icon?: string }) {
  const [broken, setBroken] = useState(0);
  const tries = icon
    ? [icon, `${siteOf(url)?.origin}/favicon.ico`]
    : [`${siteOf(url)?.origin}/favicon.ico`];
  const src = tries[broken];
  const site = siteOf(url);
  return (
    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-offwhite font-semibold text-ink">
      {site && src ? (
        <img
          src={src}
          alt=""
          className="size-6"
          loading="lazy"
          onError={() => setBroken((n) => n + 1)}
        />
      ) : (
        label.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}

/** Small toggles for which agents may use a key or read a memory. */
function AgentChips({
  picked,
  onToggle,
  label,
  ayra = false,
}: {
  picked: string[];
  onToggle: (id: string) => void;
  label: string;
  ayra?: boolean;
}) {
  const team = useBoss((s) => s.agents);
  const agents = ayra ? [{ id: "ayra", name: "AYRA" }, ...team] : team;
  return (
    <div role="group" aria-label={label} className="mt-2.5 flex flex-wrap gap-1.5">
      {agents.map((a) => (
        <button
          key={a.id}
          type="button"
          aria-pressed={picked.includes(a.id)}
          onClick={() => onToggle(a.id)}
          className={cn(
            "h-7 cursor-pointer rounded-md px-2.5 text-xs font-semibold transition-colors pointer-coarse:h-9",
            picked.includes(a.id)
              ? "bg-mint text-ink"
              : "bg-muted text-muted-foreground hover:text-foreground",
          )}
        >
          {a.name}
        </button>
      ))}
    </div>
  );
}

const flip = (list: string[], id: string) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

const GOOGLE = [
  [
    "#4285F4",
    "M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z",
  ],
  [
    "#34A853",
    "M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z",
  ],
  [
    "#FBBC05",
    "M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z",
  ],
  [
    "#EA4335",
    "M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z",
  ],
];
const GoogleMark = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24">
    {GOOGLE.map(([fill, d]) => (
      <path key={fill} fill={fill} d={d} />
    ))}
  </svg>
);

function Provider({
  icon,
  name,
  status,
  on,
  onPress,
  label,
}: {
  icon: ReactNode;
  name: string;
  status: string;
  on: boolean;
  onPress: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={`${label}. ${status}`}
      onClick={onPress}
      className="flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-foreground/8 [&_svg]:size-4.5 [&_svg]:shrink-0"
    >
      {icon}
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span
          className={cn(
            "flex items-center gap-1 text-xs [&_svg]:size-3",
            on ? "text-mint" : "text-muted-foreground",
          )}
        >
          {on && <Check />}
          <span className="truncate">{status}</span>
        </span>
      </span>
    </button>
  );
}

export function KeyPanel() {
  const { keys, keyOn, brain, change } = useBoss();
  const link = useLink();
  const boss = link.state === "boss";
  const [adding, setAdding] = useState<{ url?: string } | null>(null);
  const [bad, setBad] = useState("");
  const look = useServerFn(checkSite);
  const google = boss && link.via.includes("google");
  const cloud = boss && link.via.some((v) => v !== "google");

  const pickBrain = (id: BrainId, name: string) => {
    change("agents", `Chose ${name} as AYRA's brain`, (s) => void (s.brain = id));
    if (!boss) void signIn("google");
    else toast.success(`${name} is answering now`);
  };
  const add = async (v: Record<string, string>) => {
    const site = siteOf(v["url"] ?? "");
    if (!site) {
      setBad("That website address doesn't look right. Try something like example.com.");
      return;
    }
    setBad("");
    const id = uid();
    let saved = false;
    if (v["password"])
      try {
        await keepPassword({ data: { id, password: v["password"] } });
        saved = true;
      } catch {
        setBad("The password couldn't be saved. The website and ID are kept; please try again.");
      }
    // The website tells its own name and icon. If it doesn't answer, its address will do.
    const found = await look({ data: { url: site.origin } }).catch(() => null);
    const label = (found?.ok && found.title.split(/ [|\u2013\u2014-] /)[0]) || site.hostname;
    change("roles", `Saved the login ${label}`, (s) => {
      s.keys.unshift({
        id,
        url: site.href,
        label,
        ...(found?.ok ? { icon: found.icon } : {}),
        login: v["login"] ?? "",
        saved,
        auto: true,
        access: [],
        at: nowIso(),
      });
    });
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Provider
          icon={<GoogleMark />}
          name="Google"
          label="Continue with Google"
          on={google}
          status={google ? "Connected" : "Tap to log in"}
          onPress={() => void signIn("google")}
        />
        <Provider
          icon={<LovableMark />}
          name="Cloud"
          label="Continue with Lovable"
          on={cloud}
          status={cloud ? "Connected" : "Tap to log in"}
          onPress={() => void signIn("lovable")}
        />
        <Provider
          icon={<Asterisk />}
          name="Claude"
          label="Use Claude"
          on={boss}
          status={!boss ? "Tap to log in" : brain === "claude" ? "Answering" : "Ready"}
          onPress={() => pickBrain("claude", "Claude")}
        />
        <Provider
          icon={<SquareTerminal />}
          name="Codex"
          label="Use Codex"
          on={boss}
          status={!boss ? "Tap to log in" : brain === "codex" ? "Answering" : "Ready"}
          onPress={() => pickBrain("codex", "Codex")}
        />
        <Provider
          icon={<Github />}
          name="GitHub / Copilot"
          label="Save your GitHub login"
          on={false}
          status="Save login only"
          onPress={() => setAdding({ url: "github.com/login" })}
        />
        <Provider
          icon={<Plus />}
          name="Social or Website"
          label="Add a social or website login"
          on={false}
          status="Add any login"
          onPress={() => setAdding({})}
        />
      </div>
      {boss && (
        <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="min-w-0 truncate">{link.email}</span>
          <button
            type="button"
            className="shrink-0 cursor-pointer underline underline-offset-4 hover:text-foreground"
            onClick={() => void signOut()}
          >
            Log out
          </button>
        </p>
      )}
      {(link.problem || bad) && (
        <p role="alert" className="text-sm text-destructive">
          {link.problem || bad}
          {link.state === "other" && (
            <Button size="sm" variant="ghost" onClick={() => void signOut()}>
              Log out
            </Button>
          )}
        </p>
      )}
      <Button className="h-10 w-full rounded-lg" onClick={() => setAdding({})}>
        <Plus /> Add Login
      </Button>
      {adding && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setAdding(null)}
          title="Add Login"
          description={
            boss
              ? "The password is encrypted. Only you can see it."
              : "Connect Google or Cloud first to save a password too."
          }
          submit="Save Login"
          fields={[
            {
              name: "url",
              label: "Website",
              required: true,
              placeholder: "example.com",
              value: adding.url ?? "",
            },
            { name: "login", label: "ID", placeholder: "Email, phone or username" },
            ...(boss ? [{ name: "password", label: "Password", type: "password" as const }] : []),
          ]}
          onSubmit={add}
        />
      )}
      <ul className={cn("space-y-2", !keyOn && "opacity-55")}>
        {keys.map((k) => (
          <Login key={k.id} k={k} />
        ))}
      </ul>
      <ul>
        <SwitchRow
          title="Let AYRA use logins"
          on={keyOn}
          onChange={(on) =>
            change("power", `Turned KEY ${on ? "on" : "off"}`, (s) => void (s.keyOn = on))
          }
        />
      </ul>
    </div>
  );
}

function Login({ k }: { k: VaultKey }) {
  const { change } = useBoss();
  const boss = useLink((s) => s.state === "boss");
  const [seen, setSeen] = useState("");
  const [busy, setBusy] = useState(false);
  const look = useServerFn(checkSite);
  const go = useGo();
  const edit = (text: string, fn: (x: VaultKey) => void) =>
    change("roles", text, (s) => {
      const x = s.keys.find((y) => y.id === k.id);
      if (x) fn(x);
    });
  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    await work().catch(() => toast.error("That didn't work. Check your login and try again."));
    setBusy(false);
  };
  const show = () =>
    attempt(async () => {
      if (seen) return setSeen("");
      const { password } = await showPassword({ data: { id: k.id } });
      if (password) setSeen(password);
      else toast.error("No password is saved for this login.");
    });
  const test = () =>
    attempt(async () => {
      const found = await look({ data: { url: k.url } });
      if (!found.ok) {
        toast.error(`${k.label} didn't answer. Check the website address.`);
        return;
      }
      const copied = await openLogin(k);
      toast.success(
        copied
          ? `${k.label} is open. The password is copied: paste it to log in.`
          : `${k.label} answers and is open. Log in there to test it.`,
      );
      go("browser");
    });
  const remove = () =>
    attempt(async () => {
      if (k.saved) await forgetPassword({ data: { id: k.id } });
      change(
        "roles",
        `Deleted the login ${k.label}`,
        (s) => void (s.keys = s.keys.filter((x) => x.id !== k.id)),
      );
    });
  return (
    <li className="rounded-lg border p-3">
      <div className="flex items-center gap-3">
        <SiteIcon url={k.url} label={k.label} {...(k.icon ? { icon: k.icon } : {})} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{k.label}</p>
          <p className="truncate text-xs text-muted-foreground">
            {k.login || siteOf(k.url)?.hostname}
          </p>
        </div>
      </div>
      {k.saved && (
        <div className="mt-2 flex items-center gap-2 rounded-lg border pl-3">
          <span className="min-w-0 flex-1 truncate font-mono text-sm">{seen || "••••••••"}</span>
          <Button
            size="icon-sm"
            variant="ghost"
            className="rounded-lg"
            disabled={!boss || busy}
            aria-label={seen ? "Hide password" : "Show password"}
            onClick={() => void show()}
          >
            {seen ? <EyeOff /> : <Eye />}
          </Button>
        </div>
      )}
      <ul className="mt-3">
        <SwitchRow
          title="Auto-Approve"
          on={k.auto !== false}
          onChange={(on) =>
            edit(
              `Turned Auto-Approve ${on ? "on" : "off"} for ${k.label}`,
              (x) => void (x.auto = on),
            )
          }
        />
      </ul>
      <div className="mt-3 flex gap-2">
        <Button
          size="sm"
          variant="secondary"
          className="flex-1 rounded-lg"
          disabled={busy || (!!k.saved && !boss)}
          onClick={() => void test()}
        >
          Test Login
        </Button>
        <SureButton
          className="rounded-lg"
          disabled={busy || (!!k.saved && !boss)}
          onSure={() => void remove()}
        >
          <Trash2 /> Delete
        </SureButton>
      </div>
      <details className="mt-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer py-1">Agents who may use it</summary>
        <AgentChips
          label={`Agents who may use ${k.label}`}
          picked={k.access}
          onToggle={(id) =>
            edit(`Changed who may use ${k.label}`, (x) => void (x.access = flip(x.access, id)))
          }
        />
      </details>
    </li>
  );
}

const BRAINS: { id: BrainId | "copilot"; name: string; use: string }[] = [
  { id: "cloud", name: "Cloud", use: "Best for everyday work" },
  { id: "claude", name: "Claude", use: "Long writing and careful thinking" },
  { id: "codex", name: "Codex", use: "Software and code" },
  { id: "local", name: "Local", use: "Set commands only, no AI, no cost" },
  { id: "copilot", name: "Copilot", use: "Not available yet" },
];

export function BrainPanel() {
  const { memories, agents, brainOn, brain, change } = useBoss();
  const boss = useLink((s) => s.state === "boss");
  const listening = useAyra((s) => s.mode === "listening");
  const problem = useAyra((s) => s.problem);
  // Whose memory is shown. Picking one here leaves the conversation where it is.
  const [picked, setPicked] = useState(() => useBoss.getState().talkTo);
  // An agent removed while selected falls back to AYRA.
  const who = agents.some((a) => a.id === picked) ? picked : "ayra";
  const nameOf = (id: string) => agents.find((a) => a.id === id)?.name ?? "AYRA";
  const own = memoriesFor(memories, who);
  const [draft, setDraft] = useState<string | null>(null);
  const [editing, setEditing] = useState("");
  const save = () => {
    const text = draft?.trim();
    if (!text) return;
    change("system", `${editing ? "Changed" : "Saved"} a requirement for ${nameOf(who)}`, (s) => {
      const old = s.memories.find((m) => m.id === editing);
      if (old) old.text = text;
      else s.memories.unshift({ id: uid(), scope: who, text, at: nowIso(), shared: [] });
    });
    setDraft(null);
    setEditing("");
    toast.success("Brain saved");
  };
  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="Active agent" className="space-y-1">
        {BRAINS.map((b) => (
          <button
            key={b.id}
            type="button"
            role="radio"
            aria-checked={brain === b.id}
            disabled={b.id === "copilot"}
            onClick={() =>
              b.id !== "copilot" &&
              change("agents", `Chose ${b.name} as AYRA's brain`, (s) => {
                if (b.id !== "copilot") s.brain = b.id;
              })
            }
            className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-transparent px-3 py-2 text-left transition-colors hover:bg-foreground/8 disabled:cursor-not-allowed disabled:opacity-50 aria-checked:border-mint aria-checked:bg-mint/12"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{b.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{b.use}</span>
            </span>
            {brain === b.id && <Check className="size-4 text-mint" />}
          </button>
        ))}
      </div>
      {!boss && brain !== "local" && (
        <p className="text-xs text-muted-foreground">
          Log in under Key first. Until then AYRA follows set commands.
        </p>
      )}
      {draft === null ? (
        <Button className="h-10 w-full rounded-lg" onClick={() => setDraft("")}>
          <Plus /> Add Requirement
        </Button>
      ) : (
        <div className="space-y-2">
          <Textarea
            autoFocus
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="Requirement"
            placeholder={`What should ${nameOf(who)} always remember?`}
            className="rounded-lg"
          />
          <div className="flex gap-2">
            <Button size="sm" className="flex-1 rounded-lg" disabled={!draft.trim()} onClick={save}>
              <Save /> Save Brain
            </Button>
            <Button
              size="sm"
              variant={listening ? "lime" : "secondary"}
              className="rounded-lg"
              onClick={() =>
                listening
                  ? stopListening()
                  : listen((said) => setDraft((d) => `${d ?? ""} ${said}`.trim()))
              }
            >
              <Mic /> {listening ? "Listening" : "Speak"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="rounded-lg"
              onClick={() => {
                setDraft(null);
                setEditing("");
              }}
            >
              Cancel
            </Button>
          </div>
          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          )}
        </div>
      )}
      <div>
        <p className="text-xs text-muted-foreground">Who should know it</p>
        <AgentChips ayra label="Who should know it" picked={[who]} onToggle={setPicked} />
      </div>
      <ul className={cn("space-y-2", !brainOn && "opacity-55")}>
        {own.map((m) => (
          <li key={m.id} className="rounded-lg border p-3">
            <p className="text-sm leading-snug break-words">{m.text}</p>
            <div className="mt-1 flex gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="rounded-lg px-2"
                onClick={() => {
                  setEditing(m.id);
                  setDraft(m.text);
                }}
              >
                Edit
              </Button>
              <SureButton
                className="rounded-lg px-2"
                onSure={() =>
                  change(
                    "system",
                    `Deleted a memory of ${nameOf(m.scope)}`,
                    (s) => void (s.memories = s.memories.filter((x) => x.id !== m.id)),
                  )
                }
              >
                Delete
              </SureButton>
            </div>
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer py-1">Share with</summary>
              <AgentChips
                ayra
                label="Agents who may read this"
                picked={[m.scope, ...m.shared]}
                onToggle={(id) => {
                  if (id === m.scope) return;
                  change("system", `Changed who may read a memory: ${nameOf(id)}`, (s) => {
                    const x = s.memories.find((y) => y.id === m.id);
                    if (x) x.shared = flip(x.shared, id);
                  });
                }}
              />
            </details>
          </li>
        ))}
      </ul>
      <ul>
        <SwitchRow
          title="Use these memories"
          on={brainOn}
          onChange={(on) =>
            change("power", `Turned BRAIN ${on ? "on" : "off"}`, (s) => void (s.brainOn = on))
          }
        />
      </ul>
      {memories.some((m) => m.scope === who) && (
        <SureButton
          variant="secondary"
          className="w-full rounded-lg"
          onSure={() =>
            change(
              "system",
              `Cleared the memory of ${nameOf(who)}`,
              (s) => void (s.memories = s.memories.filter((m) => m.scope !== who)),
            )
          }
        >
          <Trash2 /> Clear Memory
        </SureButton>
      )}
    </div>
  );
}
