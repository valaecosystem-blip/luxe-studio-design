import type { ComponentType } from "react";

import { Button } from "@/components/ui/button";
import { readView } from "@/lib/boss/modules";
import { useGo } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";
import type { ModuleId } from "@/lib/boss/types";

import { Choice, Empty } from "./kit";
import { AgentsView } from "./views/agents";
import { ApprovalsView } from "./views/approvals";
import { FinanceView } from "./views/finance";
import { HomeView } from "./views/home";
import { MeetingsView } from "./views/meetings";
import { MonitorView } from "./views/monitor";
import { PowerView } from "./views/power";
import { PreferencesView } from "./views/preferences";
import { ReportsView } from "./views/reports";
import { RolesView } from "./views/roles";
import { TasksView } from "./views/tasks";

const VIEWS: Record<ModuleId, ComponentType<{ sub: string }>> = {
  approvals: ApprovalsView,
  roles: RolesView,
  power: PowerView,
  agents: AgentsView,
  finance: FinanceView,
  meetings: MeetingsView,
  tasks: TasksView,
  monitor: MonitorView,
  reports: ReportsView,
};

/** Shows whatever a view name points at, inside whichever pane it was opened in. */
export function View({ view }: { view: string }) {
  const { module, sub, view: id } = readView(view);
  const on = useBoss((s) => (module ? s.power.modules[module.id] : true));
  const go = useGo();
  if (!module) return id === "preferences" ? <PreferencesView /> : <HomeView />;
  const Body = VIEWS[module.id];
  return (
    <div>
      <header className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-4">
        <img
          src={module.icon}
          alt=""
          className="size-16 object-contain drop-shadow-[0_12px_10px_oklch(0.08_0.03_264/70%)]"
        />
        <h1 className="min-w-0 flex-1 basis-52 text-3xl leading-none font-medium tracking-[-0.04em] @2xl:text-4xl">
          {module.name}
        </h1>
        <Choice
          label={`${module.short} pages`}
          value={sub?.id ?? ""}
          onChange={(s) => go(`${module.id}/${s}`)}
          options={module.subs}
        />
      </header>
      {on ? (
        <div key={sub?.id} className="view-in">
          <Body sub={sub?.id ?? ""} />
        </div>
      ) : (
        <Empty action={<Button onClick={() => go("power/switches")}>Open Power Control</Button>}>
          {module.name} is switched off. Its records are safe; turn it on in Power Control to use
          it.
        </Empty>
      )}
    </div>
  );
}
