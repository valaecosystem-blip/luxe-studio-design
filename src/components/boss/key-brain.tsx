import { useServerFn } from "@tanstack/react-start";
import { Search } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ago, nowIso, uid } from "@/lib/boss/fmt";
import { useGo } from "@/lib/boss/nav";
import { memoriesFor } from "@/lib/boss/memory";
import { useBoss } from "@/lib/boss/store";
import type { Memory, VaultKey } from "@/lib/boss/types";
import { checkSite } from "@/lib/browser/site.functions";
import { openWeb } from "@/lib/browser/workspace";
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

export function KeyPanel() {
  const { keys, keyOn, change } = useBoss();
  const [bad, setBad] = useState("");
  const look = useServerFn(checkSite);
  const go = useGo();
  const agentName = (id: string) => useBoss.getState().agents.find((a) => a.id === id)?.name ?? id;
  const toggle = (k: VaultKey, id: string) =>
    change(
      "roles",
      `${k.access.includes(id) ? "Removed" : "Gave"} ${agentName(id)} access to ${k.label}`,
      (s) => {
        const key = s.keys.find((x) => x.id === k.id);
        if (key) key.access = flip(key.access, id);
      },
    );
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5">
      <ul>
        <SwitchRow
          title="KEY"
          detail={keyOn ? "Chosen agents may use these accounts" : "No agent may use any account"}
          on={keyOn}
          onChange={(on) =>
            change("power", `Turned KEY ${on ? "on" : "off"}`, (s) => void (s.keyOn = on))
          }
        />
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">
        Register your accounts here. Passwords can't be saved yet; they need secure storage
        connected first.
      </p>
      <div className="mt-4">
        <FormDialog
          title="Add an account"
          description="Do not type a password here. Only the website and the login name are saved."
          submit="Add account"
          trigger={<Button size="sm">Add account</Button>}
          fields={[
            { name: "url", label: "Website", required: true, placeholder: "example.com" },
            {
              name: "label",
              label: "Name",
              placeholder: "Leave empty to use the website's own name",
            },
            { name: "login", label: "Login name", placeholder: "name@company.com" },
          ]}
          onSubmit={async (v) => {
            const site = siteOf(v["url"] ?? "");
            if (!site) {
              setBad("That website address doesn't look right. Try something like example.com.");
              return;
            }
            setBad("");
            // The website tells its own name and icon. If it doesn't answer, its address will do.
            const found = await look({ data: { url: site.origin } }).catch(() => null);
            const label =
              v["label"] ||
              (found?.ok && found.title.split(/ [|\u2013\u2014-] /)[0]) ||
              site.hostname;
            change("roles", `Registered the account ${label}`, (s) => {
              s.keys.unshift({
                id: uid(),
                url: site.origin,
                label,
                ...(found?.ok ? { icon: found.icon } : {}),
                login: v["login"] ?? "",
                access: [],
                at: nowIso(),
              });
            });
          }}
        />
        {bad && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {bad}
          </p>
        )}
      </div>
      <ul className={cn("mt-4", !keyOn && "opacity-55")}>
        {keys.map((k) => (
          <li key={k.id} className="border-t py-3.5">
            <div className="flex items-center gap-3">
              <SiteIcon url={k.url} label={k.label} {...(k.icon ? { icon: k.icon } : {})} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{k.label}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {k.login || siteOf(k.url)?.hostname}
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  openWeb(k.url);
                  go("browser");
                }}
              >
                Open
              </Button>
              <SureButton
                onSure={() =>
                  change(
                    "roles",
                    `Removed the account ${k.label}`,
                    (s) => void (s.keys = s.keys.filter((x) => x.id !== k.id)),
                  )
                }
              >
                Remove
              </SureButton>
            </div>
            <AgentChips
              label={`Agents who may use ${k.label}`}
              picked={k.access}
              onToggle={(id) => toggle(k, id)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BrainPanel() {
  const { memories, agents, brainOn, change } = useBoss();
  const [q, setQ] = useState("");
  const picked = useBoss((s) => s.talkTo);
  const setWho = (id: string) => useBoss.getState().quiet((s) => void (s.talkTo = id));
  // An agent removed while selected falls back to AYRA.
  const who = agents.some((a) => a.id === picked) ? picked : "ayra";
  const owners = [
    { value: "ayra", label: "AYRA" },
    ...agents.map((a) => ({ value: a.id, label: a.name })),
  ];
  const nameOf = (id: string) => owners.find((o) => o.value === id)?.label ?? id;
  const own = memoriesFor(memories, who);
  const hits = own.filter((m) => m.text.toLowerCase().includes(q.toLowerCase()));
  const edit = (m: Memory, text: string) =>
    change("system", `Edited a memory of ${nameOf(m.scope)}`, (s) => {
      const x = s.memories.find((y) => y.id === m.id);
      if (x) x.text = text;
    });
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5">
      <ul>
        <SwitchRow
          title="BRAIN"
          detail={brainOn ? "AYRA saves and uses memories" : "Memories are kept but not used"}
          on={brainOn}
          onChange={(on) =>
            change("power", `Turned BRAIN ${on ? "on" : "off"}`, (s) => void (s.brainOn = on))
          }
        />
      </ul>
      <p className="mt-4 text-sm font-semibold">Whose memory</p>
      <AgentChips ayra label="Whose memory" picked={[who]} onToggle={setWho} />
      <div className="mt-4 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search memories"
            placeholder="Search memories"
            className="pl-9"
          />
        </div>
        <FormDialog
          title="Add a memory"
          submit="Save memory"
          trigger={<Button>Add</Button>}
          fields={[
            {
              name: "scope",
              label: "Who should remember it",
              type: "select",
              options: owners,
              value: who,
            },
            { name: "text", label: "What to remember", type: "textarea", required: true },
          ]}
          onSubmit={(v) =>
            change(
              "system",
              `Added a memory for ${nameOf(v["scope"] ?? "ayra")}`,
              (s) =>
                void s.memories.unshift({
                  id: uid(),
                  scope: v["scope"] || "ayra",
                  text: v["text"] ?? "",
                  at: nowIso(),
                  shared: [],
                }),
            )
          }
        />
      </div>
      {hits.length === 0 && (
        <p className="mt-5 text-sm text-muted-foreground">
          {own.length
            ? "No memory matches that."
            : who === "ayra"
              ? 'Nothing saved yet. Tell AYRA "remember that..." or add one here.'
              : `${nameOf(who)} has no memories yet. Nobody else's are shown here.`}
        </p>
      )}
      <ul className={cn("mt-4", !brainOn && "opacity-55")}>
        {hits.map((m) => (
          <li key={m.id} className="border-t py-3.5">
            <p className="leading-snug">{m.text}</p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>
                {nameOf(m.scope)}, {ago(m.at)}
              </span>
              <span className="flex">
                <FormDialog
                  title="Edit memory"
                  submit="Save"
                  trigger={
                    <Button size="sm" variant="ghost">
                      Edit
                    </Button>
                  }
                  fields={[
                    {
                      name: "text",
                      label: "What to remember",
                      type: "textarea",
                      required: true,
                      value: m.text,
                    },
                  ]}
                  onSubmit={(v) => edit(m, v["text"] ?? m.text)}
                />
                <SureButton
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
              </span>
            </div>
            <AgentChips
              ayra
              label="Agents who may read this"
              picked={[m.scope, ...m.shared]}
              onToggle={(id) => {
                if (id === m.scope) return;
                change(
                  "system",
                  `${m.shared.includes(id) ? "Stopped sharing" : "Shared"} a memory with ${nameOf(id)}`,
                  (s) => {
                    const x = s.memories.find((y) => y.id === m.id);
                    if (x) x.shared = flip(x.shared, id);
                  },
                );
              }}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
