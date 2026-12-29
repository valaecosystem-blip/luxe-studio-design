import { useState } from "react";

import { Button } from "@/components/ui/button";
import { uid } from "@/lib/boss/fmt";
import { SKILLS, TOOLS } from "@/lib/boss/modules";
import { useGo } from "@/lib/boss/nav";
import { useBrainReady } from "@/lib/boss/link";
import { linkId, useBoss } from "@/lib/boss/store";
import type { Agent } from "@/lib/boss/types";

import {
  Choice,
  Empty,
  FormDialog,
  Glass,
  Monogram,
  Pill,
  Row,
  SureButton,
  SwitchRow,
} from "../kit";
import { EventList } from "./reports";

export function AgentsView({ sub }: { sub: string }) {
  if (sub === "skills")
    return (
      <Abilities
        kind="skills"
        names={SKILLS}
        note="Switch on what each agent may be asked to do."
        title="Skills"
      />
    );
  if (sub === "tools")
    return (
      <Abilities
        kind="tools"
        names={TOOLS}
        note="Browser and Code decide what you can ask of an agent in the Agent Browser. The others apply once connected."
        title="Tools"
      />
    );
  if (sub === "links") return <Links />;
  return <Registry />;
}

function Registry() {
  const { agents, tasks, power, change } = useBoss();
  const go = useGo();
  const brain = useBrainReady();
  const update = (a: Agent, text: string, fn: (x: Agent) => void) =>
    change("agents", text, (s) => {
      const x = s.agents.find((y) => y.id === a.id);
      if (x) fn(x);
    });
  const fields = (a?: Agent) => [
    { name: "name", label: "Name", required: true, value: a?.name ?? "" },
    {
      name: "role",
      label: "What this agent handles",
      required: true,
      value: a?.role ?? "",
      placeholder: "Sales",
    },
  ];
  return (
    <Glass
      title="Your agents"
      note={
        brain
          ? "They work on a task when you press Run Now in AYRA's Task button, or at its set time."
          : "They are ready to receive work. Log in under Key to give them an AI brain."
      }
      action={
        <FormDialog
          title="Add an agent"
          submit="Add agent"
          trigger={<Button size="sm">Add agent</Button>}
          fields={fields()}
          onSubmit={(v) =>
            change(
              "agents",
              `Added the agent ${v["name"]}`,
              (s) =>
                void s.agents.push({
                  id: uid(),
                  name: v["name"] ?? "",
                  role: v["role"] ?? "",
                  on: false,
                  skills: {},
                  tools: {},
                  scope: [],
                }),
            )
          }
        />
      }
    >
      <ul>
        {agents.map((a) => {
          const open = tasks.filter((t) => t.owner === a.id && t.status !== "done").length;
          const skills = SKILLS.filter((k) => a.skills[k]);
          return (
            <Row
              key={a.id}
              lead={<Monogram name={a.name} on={a.on} />}
              title={a.name}
              tag={<Pill tone={a.on ? "mint" : "plain"}>{a.on ? "On" : "Off"}</Pill>}
              detail={`${a.role}. ${skills.length ? skills.join(", ") : "No skills yet"}. ${open === 1 ? "1 open task" : `${open} open tasks`}`}
            >
              <FormDialog
                title={`Edit ${a.name}`}
                submit="Save"
                trigger={
                  <Button size="sm" variant="ghost">
                    Edit
                  </Button>
                }
                fields={fields(a)}
                onSubmit={(v) =>
                  update(a, `Updated the agent ${v["name"]}`, (x) => {
                    x.name = v["name"] ?? x.name;
                    x.role = v["role"] ?? x.role;
                  })
                }
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={!power.system}
                onClick={() =>
                  change(
                    "power",
                    `Turned ${a.name} ${a.on ? "off" : "on"}`,
                    (s) => {
                      const x = s.agents.find((y) => y.id === a.id);
                      if (x) x.on = !a.on;
                    },
                    "warn",
                  )
                }
              >
                Turn {a.on ? "off" : "on"}
              </Button>
              {open === 0 && (
                <SureButton
                  onSure={() =>
                    change(
                      "agents",
                      `Removed the agent ${a.name}`,
                      (s) => {
                        s.agents = s.agents.filter((x) => x.id !== a.id);
                        s.links = s.links.filter((l) => !l.split("|").includes(a.id));
                        for (const k of s.keys) k.access = k.access.filter((x) => x !== a.id);
                      },
                      "warn",
                    )
                  }
                >
                  Remove
                </SureButton>
              )}
            </Row>
          );
        })}
      </ul>
      {!power.system && (
        <Button className="mt-5" variant="lime" onClick={() => go("power/switches")}>
          The system is off. Open Power Control
        </Button>
      )}
    </Glass>
  );
}

function usePicked() {
  const agents = useBoss((s) => s.agents);
  const [id, setId] = useState("");
  const agent = agents.find((a) => a.id === id) ?? agents[0];
  const picker = agent && (
    <Choice
      label="Agent"
      value={agent.id}
      onChange={setId}
      options={agents.map((a) => ({ id: a.id, name: a.name }))}
    />
  );
  return { agents, agent, picker };
}

function Abilities({
  kind,
  names,
  note,
  title,
}: {
  kind: "skills" | "tools";
  names: string[];
  note: string;
  title: string;
}) {
  const change = useBoss((s) => s.change);
  const { agent, picker } = usePicked();
  if (!agent) return <Empty>Add an agent first.</Empty>;
  return (
    <Glass title={title} note={note}>
      {picker}
      <ul className="mt-5 grid gap-x-10 @3xl:grid-cols-2">
        {names.map((n) => (
          <SwitchRow
            key={n}
            title={n}
            on={!!agent[kind][n]}
            onChange={(on) =>
              change("agents", `${agent.name}: ${n} ${on ? "on" : "off"}`, (s) => {
                const x = s.agents.find((y) => y.id === agent.id);
                if (x) x[kind][n] = on;
              })
            }
          />
        ))}
      </ul>
    </Glass>
  );
}

function Links() {
  const { links, events, change } = useBoss();
  const { agents, agent, picker } = usePicked();
  if (!agent) return <Empty>Add an agent first.</Empty>;
  const handoffs = events
    .filter((e) => e.module === "tasks" && / moved from | given to /.test(e.text))
    .slice(0, 12);
  return (
    <div className="grid gap-4 @3xl:grid-cols-2">
      <Glass title="Who can work together" note="Linked agents may pass tasks to each other.">
        {picker}
        <ul className="mt-5">
          {agents
            .filter((a) => a.id !== agent.id)
            .map((a) => {
              const id = linkId(a.id, agent.id);
              return (
                <SwitchRow
                  key={a.id}
                  lead={<Monogram name={a.name} on={a.on} />}
                  title={`${agent.name} and ${a.name}`}
                  detail={a.role}
                  on={links.includes(id)}
                  onChange={(on) =>
                    change(
                      "agents",
                      `${on ? "Linked" : "Unlinked"} ${agent.name} and ${a.name}`,
                      (s) => {
                        s.links = on ? [...s.links, id] : s.links.filter((l) => l !== id);
                      },
                    )
                  }
                />
              );
            })}
        </ul>
      </Glass>
      <Glass title="Work passed on">
        {handoffs.length ? (
          <EventList events={handoffs} />
        ) : (
          <Empty>
            When a task moves from one agent to another, it shows here. Agents don't talk by
            themselves yet.
          </Empty>
        )}
      </Glass>
    </div>
  );
}
