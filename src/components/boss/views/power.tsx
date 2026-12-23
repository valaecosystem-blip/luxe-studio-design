import { Globe, Power } from "lucide-react";

import { Button } from "@/components/ui/button";
import { MODULES } from "@/lib/boss/modules";
import { useGo } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";
import { cn } from "@/lib/utils";

import { Empty, Glass, HoldButton, Monogram, SwitchRow } from "../kit";
import { EventList } from "./reports";
import { ModuleIcon } from "./roles";

export function PowerView({ sub }: { sub: string }) {
  if (sub === "emergency") return <Emergency />;
  if (sub === "history") return <History />;
  return <Switches />;
}

export function PowerDial({ size = "size-28" }: { size?: string }) {
  const { power, change } = useBoss();
  const on = power.system;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "Turn the whole system off" : "Turn the whole system on"}
      disabled={power.emergency}
      onClick={() =>
        change(
          "power",
          `Turned the whole system ${on ? "off" : "on"}`,
          (s) => void (s.power.system = !on),
          on ? "critical" : "good",
        )
      }
      className={cn(
        "key grid shrink-0 cursor-pointer place-items-center rounded-full disabled:cursor-not-allowed disabled:opacity-60",
        size,
        on ? "text-ink [--face:var(--mint)]" : "text-muted-foreground [--face:var(--charcoal)]",
      )}
    >
      <Power className="size-[38%]" strokeWidth={2.2} />
    </button>
  );
}

function Switches() {
  const { power, agents, browser, change } = useBoss();
  const go = useGo();
  const locked = power.emergency || !power.system;
  return (
    <div className="space-y-4">
      <Glass>
        <div className="flex flex-wrap items-center gap-6">
          <PowerDial />
          <div className="min-w-0 flex-1 basis-56">
            <h3 className="text-2xl font-semibold">
              {power.emergency
                ? "Emergency stop is active"
                : power.system
                  ? "The system is on"
                  : "The system is off"}
            </h3>
            <p className="mt-1.5 max-w-[52ch] text-muted-foreground">
              {power.emergency
                ? "Every agent is off. Bring the system back from the Emergency page."
                : power.system
                  ? "AYRA may carry out your instructions within your rules."
                  : "AYRA can answer you but cannot change anything until you turn this on."}
            </p>
            {power.emergency && (
              <Button className="mt-4" variant="lime" onClick={() => go("power/emergency")}>
                Go to recovery
              </Button>
            )}
          </div>
        </div>
      </Glass>
      <div className="grid gap-4 @3xl:grid-cols-2">
        <Glass title="Modules">
          <ul>
            {MODULES.filter((m) => m.id !== "power").map((m) => (
              <SwitchRow
                key={m.id}
                lead={<ModuleIcon src={m.icon} />}
                title={m.name}
                on={power.modules[m.id]}
                disabled={locked}
                onChange={(on) =>
                  change(
                    "power",
                    `Turned ${m.name} ${on ? "on" : "off"}`,
                    (s) => void (s.power.modules[m.id] = on),
                    "warn",
                  )
                }
              />
            ))}
            <SwitchRow
              lead={
                <Globe
                  aria-hidden
                  className="mx-1 size-7 text-muted-foreground"
                  strokeWidth={1.6}
                />
              }
              title="Agent Browser"
              on={browser.on}
              disabled={locked}
              onChange={(on) =>
                change(
                  "power",
                  `Turned Agent Browser ${on ? "on" : "off"}`,
                  (s) => void (s.browser.on = on),
                  "warn",
                )
              }
            />
          </ul>
        </Glass>
        <Glass title="Agents">
          <ul>
            {agents.map((a) => (
              <SwitchRow
                key={a.id}
                lead={<Monogram name={a.name} on={a.on} />}
                title={a.name}
                detail={a.role}
                on={a.on}
                disabled={locked}
                onChange={(on) =>
                  change(
                    "power",
                    `Turned ${a.name} ${on ? "on" : "off"}`,
                    (s) => {
                      const x = s.agents.find((y) => y.id === a.id);
                      if (x) x.on = on;
                    },
                    "warn",
                  )
                }
              />
            ))}
          </ul>
        </Glass>
      </div>
    </div>
  );
}

function Emergency() {
  const { power, agents, killSwitch, recover } = useBoss();
  return (
    <Glass>
      <div className="flex flex-wrap items-center gap-8 py-2">
        <HoldButton onHeld={killSwitch} disabled={power.emergency}>
          {power.emergency ? "Stopped" : "Hold to stop everything"}
        </HoldButton>
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="text-2xl font-semibold">Emergency stop</h3>
          <p className="mt-2 max-w-[52ch] text-muted-foreground">
            Hold the button for a moment. It switches off the system and all {agents.length} agents
            at once. Your records stay safe.
          </p>
          {power.emergency && (
            <div className="mt-5">
              <p className="font-medium">
                {power.paused.length === 1 ? "1 agent" : `${power.paused.length} agents`} will come
                back on when you restart.
              </p>
              <Button className="mt-3" onClick={recover}>
                Restart and recover
              </Button>
            </div>
          )}
        </div>
      </div>
    </Glass>
  );
}

function History() {
  const events = useBoss((s) => s.events);
  const list = events.filter((e) => e.module === "power");
  return (
    <Glass title="Power history">
      {list.length ? (
        <EventList events={list} />
      ) : (
        <Empty>Every switch you or AYRA flips is listed here with its time.</Empty>
      )}
    </Glass>
  );
}
