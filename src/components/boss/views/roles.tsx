import { useState } from "react";

import { Button } from "@/components/ui/button";
import { uid } from "@/lib/boss/fmt";
import { MODULES } from "@/lib/boss/modules";
import { useBoss } from "@/lib/boss/store";
import type { Access, ModuleId, Person } from "@/lib/boss/types";
import { cn } from "@/lib/utils";

import {
  Choice,
  Empty,
  ExampleTag,
  FormDialog,
  Glass,
  Monogram,
  Pill,
  Row,
  SureButton,
  type Field,
} from "../kit";

export function RolesView({ sub }: { sub: string }) {
  if (sub === "access") return <RoleAccess />;
  if (sub === "departments") return <Departments />;
  if (sub === "scopes") return <Scopes />;
  return <People />;
}

export function ModuleIcon({ src, className }: { src: string; className?: string }) {
  return (
    <img
      src={src}
      alt=""
      className={cn("size-9 shrink-0 object-contain", className)}
      loading="lazy"
    />
  );
}

function People() {
  const { people, roles, departments, change } = useBoss();
  const fields = (p?: Person): Field[] => [
    { name: "name", label: "Name", required: true, value: p?.name ?? "" },
    { name: "email", label: "Email", type: "email", required: true, value: p?.email ?? "" },
    {
      name: "roleId",
      label: "Role",
      type: "select",
      value: p?.roleId ?? "viewer",
      options: roles.map((r) => ({ value: r.id, label: r.name })),
    },
    {
      name: "department",
      label: "Department",
      type: "select",
      value: p?.department ?? departments[0]?.id ?? "",
      options: departments.map((d) => ({ value: d.id, label: d.name })),
    },
  ];
  const read = (v: Record<string, string>) => ({
    name: v["name"] ?? "",
    email: v["email"] ?? "",
    roleId: v["roleId"] ?? "viewer",
    department: v["department"] ?? "",
  });
  return (
    <Glass
      title="People"
      note="Nobody else can sign in yet. These choices take effect when accounts are connected."
      action={
        <FormDialog
          title="Add a person"
          submit="Add person"
          trigger={<Button size="sm">Add person</Button>}
          fields={fields()}
          onSubmit={(v) =>
            change(
              "roles",
              `Added ${v["name"]}`,
              (s) => void s.people.push({ id: uid(), active: true, ...read(v) }),
            )
          }
        />
      }
    >
      {people.length === 0 ? (
        <Empty>You are the only person here. Add your team to give each of them a role.</Empty>
      ) : (
        <ul>
          {people.map((p) => (
            <Row
              key={p.id}
              lead={<Monogram name={p.name} on={p.active} />}
              title={p.name}
              tag={
                <>
                  <Pill>{roles.find((r) => r.id === p.roleId)?.name ?? "No role"}</Pill>
                  <ExampleTag show={p.example} />
                </>
              }
              detail={`${p.email}. ${departments.find((d) => d.id === p.department)?.name ?? "No department"}`}
            >
              <FormDialog
                title={`Edit ${p.name}`}
                submit="Save"
                trigger={
                  <Button size="sm" variant="ghost">
                    Edit
                  </Button>
                }
                fields={fields(p)}
                onSubmit={(v) =>
                  change("roles", `Updated ${v["name"]}`, (s) => {
                    const x = s.people.find((y) => y.id === p.id);
                    if (x) Object.assign(x, read(v));
                  })
                }
              />
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  change(
                    "roles",
                    `${p.active ? "Paused" : "Restored"} access for ${p.name}`,
                    (s) => {
                      const x = s.people.find((y) => y.id === p.id);
                      if (x) x.active = !p.active;
                    },
                  )
                }
              >
                {p.active ? "Pause" : "Restore"}
              </Button>
              <SureButton
                onSure={() =>
                  change(
                    "roles",
                    `Removed ${p.name}`,
                    (s) => void (s.people = s.people.filter((x) => x.id !== p.id)),
                    "warn",
                  )
                }
              >
                Remove
              </SureButton>
            </Row>
          ))}
        </ul>
      )}
    </Glass>
  );
}

const ACCESS: { id: Access; name: string }[] = [
  { id: "none", name: "Hidden" },
  { id: "view", name: "Can see" },
  { id: "manage", name: "Can change" },
];

function RoleAccess() {
  const { roles, people, change } = useBoss();
  const [id, setId] = useState("manager");
  const role = roles.find((r) => r.id === id) ?? roles[0];
  if (!role) return null;
  const locked = role.id === "super";
  return (
    <Glass
      title="What each role can do"
      action={
        <FormDialog
          title="Add a role"
          submit="Add role"
          trigger={<Button size="sm">Add role</Button>}
          fields={[{ name: "name", label: "Role name", required: true }]}
          onSubmit={(v) => {
            const newId = uid();
            change(
              "roles",
              `Added the role ${v["name"]}`,
              (s) =>
                void s.roles.push({
                  id: newId,
                  name: v["name"] ?? "",
                  access: Object.fromEntries(MODULES.map((m) => [m.id, "none"])) as Record<
                    ModuleId,
                    Access
                  >,
                }),
            );
            setId(newId);
          }}
        />
      }
    >
      <Choice
        label="Role"
        value={role.id}
        onChange={setId}
        options={roles.map((r) => ({ id: r.id, name: r.name }))}
      />
      {!locked && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <FormDialog
            key={role.id}
            title={`Rename ${role.name}`}
            submit="Save"
            trigger={
              <Button size="sm" variant="ghost">
                Rename role
              </Button>
            }
            fields={[{ name: "name", label: "Role name", required: true, value: role.name }]}
            onSubmit={(v) =>
              change("roles", `Renamed the role ${role.name} to ${v["name"]}`, (s) => {
                const r = s.roles.find((x) => x.id === role.id);
                if (r) r.name = v["name"] || r.name;
              })
            }
          />
          {people.some((p) => p.roleId === role.id) ? (
            <span className="text-sm text-muted-foreground">
              Someone has this role, so it can't be removed.
            </span>
          ) : (
            <SureButton
              onSure={() =>
                change(
                  "roles",
                  `Removed the role ${role.name}`,
                  (s) => void (s.roles = s.roles.filter((r) => r.id !== role.id)),
                  "warn",
                )
              }
            >
              Remove role
            </SureButton>
          )}
        </div>
      )}
      {locked && (
        <p className="mt-3 text-sm text-muted-foreground">
          Super Admin always has full control. This is you.
        </p>
      )}
      <ul className="mt-5">
        {MODULES.map((m) => (
          <Row key={m.id} title={m.name} lead={<ModuleIcon src={m.icon} />}>
            <Choice
              small
              label={`${role.name} access to ${m.name}`}
              disabled={locked}
              value={role.access[m.id]}
              options={ACCESS}
              onChange={(a) =>
                change(
                  "roles",
                  `${role.name}: ${m.short} set to "${ACCESS.find((x) => x.id === a)?.name}"`,
                  (s) => {
                    const r = s.roles.find((x) => x.id === role.id);
                    if (r) r.access[m.id] = a;
                  },
                  "warn",
                )
              }
            />
          </Row>
        ))}
      </ul>
    </Glass>
  );
}

function ModuleChips({
  picked,
  onToggle,
  label,
}: {
  picked: ModuleId[];
  onToggle: (id: ModuleId) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="mt-3 flex flex-wrap gap-2">
      {MODULES.map((m) => {
        const on = picked.includes(m.id);
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(m.id)}
            className={cn(
              "h-8 cursor-pointer rounded-lg px-3 text-sm font-medium transition-colors pointer-coarse:h-10",
              on ? "bg-mint text-ink" : "bg-muted text-muted-foreground hover:text-foreground",
            )}
          >
            {m.short}
          </button>
        );
      })}
    </div>
  );
}

const flip = (list: ModuleId[], id: ModuleId) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
const short = (id: ModuleId) => MODULES.find((m) => m.id === id)?.short ?? id;

function Departments() {
  const { departments, people, change } = useBoss();
  return (
    <Glass
      title="Departments"
      note="Choose which modules each department works in."
      action={
        <FormDialog
          title="Add a department"
          submit="Add department"
          trigger={<Button size="sm">Add department</Button>}
          fields={[{ name: "name", label: "Name", required: true }]}
          onSubmit={(v) =>
            change(
              "roles",
              `Added the department ${v["name"]}`,
              (s) => void s.departments.push({ id: uid(), name: v["name"] ?? "", modules: [] }),
            )
          }
        />
      }
    >
      <ul>
        {departments.map((d) => {
          const n = people.filter((p) => p.department === d.id).length;
          return (
            <li key={d.id} className="border-b py-4 first:pt-0 last:border-0 last:pb-0">
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium">
                  {d.name}{" "}
                  <span className="ml-1.5 text-sm font-normal text-muted-foreground">
                    {n === 1 ? "1 person" : `${n} people`}
                  </span>
                </p>
                <span className="ml-auto" />
                <FormDialog
                  title={`Rename ${d.name}`}
                  submit="Save"
                  trigger={
                    <Button size="sm" variant="ghost">
                      Rename
                    </Button>
                  }
                  fields={[{ name: "name", label: "Name", required: true, value: d.name }]}
                  onSubmit={(v) =>
                    change("roles", `Renamed ${d.name} to ${v["name"]}`, (s) => {
                      const x = s.departments.find((y) => y.id === d.id);
                      if (x) x.name = v["name"] || x.name;
                    })
                  }
                />
                {n === 0 && (
                  <SureButton
                    onSure={() =>
                      change(
                        "roles",
                        `Removed the department ${d.name}`,
                        (s) => void (s.departments = s.departments.filter((x) => x.id !== d.id)),
                      )
                    }
                  >
                    Remove
                  </SureButton>
                )}
              </div>
              <ModuleChips
                label={`Modules for ${d.name}`}
                picked={d.modules}
                onToggle={(m) =>
                  change(
                    "roles",
                    `${d.name}: ${d.modules.includes(m) ? "removed" : "added"} ${short(m)}`,
                    (s) => {
                      const x = s.departments.find((y) => y.id === d.id);
                      if (x) x.modules = flip(x.modules, m);
                    },
                  )
                }
              />
            </li>
          );
        })}
      </ul>
    </Glass>
  );
}

function Scopes() {
  const { agents, change } = useBoss();
  return (
    <Glass title="Agent access" note="An agent only reaches the modules you light up.">
      <ul>
        {agents.map((a) => (
          <li key={a.id} className="border-b py-4 first:pt-0 last:border-0 last:pb-0">
            <div className="flex items-center gap-3">
              <Monogram name={a.name} on={a.on} />
              <div>
                <p className="font-medium">{a.name}</p>
                <p className="text-sm text-muted-foreground">{a.role}</p>
              </div>
            </div>
            <ModuleChips
              label={`Modules for ${a.name}`}
              picked={a.scope}
              onToggle={(m) =>
                change(
                  "roles",
                  `${a.name}: ${a.scope.includes(m) ? "removed" : "gave"} access to ${short(m)}`,
                  (s) => {
                    const x = s.agents.find((y) => y.id === a.id);
                    if (x) x.scope = flip(x.scope, m);
                  },
                  "warn",
                )
              }
            />
          </li>
        ))}
      </ul>
    </Glass>
  );
}
