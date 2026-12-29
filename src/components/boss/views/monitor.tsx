import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { ago } from "@/lib/boss/fmt";
import { useBrainReady, useLink } from "@/lib/boss/link";
import { useBoss } from "@/lib/boss/store";

import { Empty, Glass, Monogram, Pill, Row } from "../kit";

export function MonitorView({ sub }: { sub: string }) {
  if (sub === "services") return <Services />;
  if (sub === "agents") return <AgentStatus />;
  if (sub === "errors") return <Errors />;
  return <Live />;
}

type Vitals = {
  fps: number[];
  ping: (number | null)[];
  online: boolean;
  savedKb: number;
  memoryMb: number | null;
};

/** Measured on this device, right now. Nothing here is estimated. */
function useVitals(): Vitals {
  const [v, setV] = useState<Vitals>({
    fps: [],
    ping: [],
    online: true,
    savedKb: 0,
    memoryMb: null,
  });
  useEffect(() => {
    let frames = 0;
    let raf = 0;
    let last = performance.now();
    const loop = () => {
      frames += 1;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const second = window.setInterval(() => {
      const now = performance.now();
      const fps = Math.round((frames * 1000) / (now - last));
      frames = 0;
      last = now;
      const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      const saved = Object.keys(localStorage).reduce(
        (n, k) => n + k.length + (localStorage.getItem(k)?.length ?? 0),
        0,
      );
      setV((p) => ({
        ...p,
        fps: [...p.fps, fps].slice(-60),
        online: navigator.onLine,
        savedKb: Math.round((saved * 2) / 1024),
        memoryMb: memory ? Math.round(memory.usedJSHeapSize / 1048576) : null,
      }));
    }, 1000);
    const ping = async () => {
      const t = performance.now();
      let ms: number | null = null;
      try {
        const r = await fetch(`/favicon.png?check=${Date.now()}`, {
          method: "HEAD",
          cache: "no-store",
        });
        if (r.ok) ms = Math.round(performance.now() - t);
      } catch {
        ms = null;
      }
      setV((p) => ({ ...p, ping: [...p.ping, ms].slice(-60) }));
    };
    void ping();
    const pings = window.setInterval(() => void ping(), 4000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(second);
      window.clearInterval(pings);
    };
  }, []);
  return v;
}

function Trace({ values, max, colour }: { values: number[]; max: number; colour: string }) {
  const top = Math.max(max, ...values);
  const pts = values.map(
    (y, i) => `${((i + 60 - values.length) / 59) * 300},${76 - (y / top) * 70}`,
  );
  return (
    <svg viewBox="0 0 300 80" preserveAspectRatio="none" className="mt-4 h-24 w-full" aria-hidden>
      {pts.length > 1 && (
        <>
          <polygon
            points={`${pts[0]?.split(",")[0]},80 ${pts.join(" ")} 300,80`}
            fill={colour}
            opacity="0.14"
          />
          <polyline
            points={pts.join(" ")}
            fill="none"
            stroke={colour}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

function Live() {
  const v = useVitals();
  const { errors, power, agents } = useBoss();
  const ping = v.ping.at(-1);
  const facts = [
    { name: "Internet", value: v.online ? "Connected" : "Offline" },
    { name: "Panel memory", value: v.memoryMb === null ? "Hidden by browser" : `${v.memoryMb} MB` },
    { name: "Saved records", value: `${v.savedKb} KB` },
    { name: "Errors caught", value: String(errors.length) },
    { name: "System", value: power.system ? "On" : "Off" },
    { name: "Agents on", value: `${agents.filter((a) => a.on).length} of ${agents.length}` },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-4 @2xl:grid-cols-2">
        <Glass title="Smoothness" note="Pictures drawn each second">
          <p className="numeral text-6xl">{v.fps.at(-1) ?? ""}</p>
          <Trace values={v.fps} max={60} colour="var(--mint)" />
        </Glass>
        <Glass title="App reply time" note="Checked every four seconds">
          <p className="numeral text-6xl">
            {ping === undefined ? "" : ping === null ? "No reply" : ping}
            {typeof ping === "number" && (
              <span className="ml-1.5 text-2xl tracking-tight text-muted-foreground">ms</span>
            )}
          </p>
          <Trace
            values={v.ping.filter((x): x is number => x !== null)}
            max={120}
            colour="var(--lime)"
          />
        </Glass>
      </div>
      <Glass title="This device">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 @2xl:grid-cols-3">
          {facts.map((f) => (
            <div key={f.name}>
              <dt className="text-sm text-muted-foreground">{f.name}</dt>
              <dd className="mt-1 text-xl font-medium">{f.value}</dd>
            </div>
          ))}
        </dl>
      </Glass>
    </div>
  );
}

const SERVICES = [
  {
    name: "Shared database",
    detail: "Keeps your records safe outside this browser and on every device.",
  },
  { name: "Team accounts", detail: "Lets your team in with the roles you set." },
  { name: "Email", detail: "Sends invoices, invitations and reminders." },
  { name: "Payments", detail: "Collects money and performs refunds." },
  { name: "Containers and servers", detail: "Reports the health of your running software." },
];

function Services() {
  const browser = useBoss((s) => s.browser);
  const brain = useBrainReady();
  const login = useLink((s) => s.state === "boss");
  const vault = useBoss((s) => s.keys.filter((k) => k.saved).length);
  const live = [
    {
      name: "AI brain",
      on: brain,
      detail: "Lets AYRA and the agents answer freely. Log in under Key and pick one under Brain.",
    },
    { name: "Your login", on: login, detail: "Opens the AI brain and your password vault." },
    {
      name: "Password vault",
      on: login,
      detail: `Encrypted storage for logins. ${vault === 1 ? "1 password" : `${vault} passwords`} kept.`,
    },
  ];
  return (
    <Glass title="Services" note="Health checks start as soon as a service is connected.">
      <ul>
        <Row
          title="This panel"
          detail="Running in your browser."
          tag={<Pill tone="mint">Running</Pill>}
        />
        <Row
          title="Agent Browser"
          detail={`${browser.projects.length === 1 ? "1 project" : `${browser.projects.length} projects`} and ${browser.tabs.length === 1 ? "1 open tab" : `${browser.tabs.length} open tabs`} on this device.`}
          tag={<Pill tone={browser.on ? "mint" : "plain"}>{browser.on ? "Running" : "Off"}</Pill>}
        />
        {live.map((s) => (
          <Row
            key={s.name}
            title={s.name}
            detail={s.detail}
            tag={<Pill tone={s.on ? "mint" : "plain"}>{s.on ? "Connected" : "Log in to use"}</Pill>}
          />
        ))}
        {SERVICES.map((s) => (
          <Row key={s.name} title={s.name} detail={s.detail} tag={<Pill>Not connected</Pill>} />
        ))}
      </ul>
    </Glass>
  );
}

function AgentStatus() {
  const { agents, tasks, events } = useBoss();
  const brain = useBrainReady();
  return (
    <Glass title="Agent status">
      <ul>
        {agents.map((a) => {
          const mine = tasks.filter((t) => t.owner === a.id);
          const last = events.find((e) => e.text.includes(a.name));
          return (
            <Row
              key={a.id}
              lead={<Monogram name={a.name} on={a.on} />}
              title={a.name}
              tag={
                <Pill tone={a.on ? "lime" : "plain"}>
                  {a.on ? (brain ? "On" : "On, set commands only") : "Off"}
                </Pill>
              }
              detail={`${mine.filter((t) => t.status === "doing").length} in progress, ${mine.filter((t) => t.status === "failed" || t.status === "blocked").length} stuck, ${mine.filter((t) => t.status === "done").length} done. ${last ? `Last change ${ago(last.at)}` : "No activity yet"}`}
            />
          );
        })}
      </ul>
    </Glass>
  );
}

function Errors() {
  const { errors, change } = useBoss();
  return (
    <Glass
      title="Errors"
      note="Anything that goes wrong inside the panel is caught and listed here."
      action={
        errors.length > 0 && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => change("monitor", "Cleared the error list", (s) => void (s.errors = []))}
          >
            Clear list
          </Button>
        )
      }
    >
      {errors.length === 0 ? (
        <Empty>No errors caught.</Empty>
      ) : (
        <ul>
          {errors.map((e) => (
            <Row key={e.id} title={e.text} detail={ago(e.at)} />
          ))}
        </ul>
      )}
    </Glass>
  );
}
