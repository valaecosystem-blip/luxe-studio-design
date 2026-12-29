import agentsIcon from "@/assets/icon-agents.webp.asset.json";
import approvalsIcon from "@/assets/icon-approvals.webp.asset.json";
import financeIcon from "@/assets/icon-finance.webp.asset.json";
import meetingsIcon from "@/assets/icon-meetings.webp.asset.json";
import monitorIcon from "@/assets/icon-monitor.webp.asset.json";
import powerIcon from "@/assets/icon-power.webp.asset.json";
import reportsIcon from "@/assets/icon-reports.webp.asset.json";
import rolesIcon from "@/assets/icon-roles.webp.asset.json";
import tasksIcon from "@/assets/icon-tasks.webp.asset.json";

import type { ModuleId } from "./types";

export type BossModule = {
  id: ModuleId;
  n: string;
  name: string;
  short: string;
  icon: string;
  /** Words AYRA and search match on, besides the name. */
  words: string[];
  subs: { id: string; name: string }[];
};

export const MODULES: BossModule[] = [
  {
    id: "approvals",
    n: "01",
    name: "Approvals Center",
    short: "Approvals",
    icon: approvalsIcon.url,
    words: ["approval", "approve", "decision"],
    subs: [
      { id: "pending", name: "Waiting" },
      { id: "decided", name: "Decided" },
      { id: "rules", name: "Rules" },
    ],
  },
  {
    id: "roles",
    n: "02",
    name: "Roles & Permissions",
    short: "Roles",
    icon: rolesIcon.url,
    words: ["role", "permission", "people", "user", "department", "staff", "team"],
    subs: [
      { id: "people", name: "People" },
      { id: "access", name: "Role access" },
      { id: "departments", name: "Departments" },
      { id: "scopes", name: "Agent access" },
    ],
  },
  {
    id: "power",
    n: "03",
    name: "Power Control",
    short: "Power",
    icon: powerIcon.url,
    words: ["power", "switch", "kill", "emergency"],
    subs: [
      { id: "switches", name: "Switches" },
      { id: "emergency", name: "Emergency" },
      { id: "history", name: "Power history" },
    ],
  },
  {
    id: "agents",
    n: "04",
    name: "Skills & Agent Control",
    short: "Agents",
    icon: agentsIcon.url,
    words: ["agent", "skill", "tool"],
    subs: [
      { id: "registry", name: "Agents" },
      { id: "skills", name: "Skills" },
      { id: "tools", name: "Tools" },
      { id: "links", name: "Communication" },
    ],
  },
  {
    id: "finance",
    n: "05",
    name: "Finance & Billing",
    short: "Finance",
    icon: financeIcon.url,
    words: [
      "finance",
      "billing",
      "money",
      "invoice",
      "revenue",
      "payment",
      "subscription",
      "licence",
      "license",
    ],
    subs: [
      { id: "overview", name: "Overview" },
      { id: "transactions", name: "Payments" },
      { id: "invoices", name: "Invoices" },
      { id: "subscriptions", name: "Subscriptions" },
      { id: "licences", name: "Licences" },
      { id: "refunds", name: "Refunds" },
    ],
  },
  {
    id: "meetings",
    n: "06",
    name: "Meetings Center",
    short: "Meetings",
    icon: meetingsIcon.url,
    words: ["meeting", "calendar", "minutes", "agenda", "schedule"],
    subs: [
      { id: "calendar", name: "Calendar" },
      { id: "list", name: "All meetings" },
      { id: "followups", name: "Follow-ups" },
    ],
  },
  {
    id: "tasks",
    n: "07",
    name: "Tasks & Workflows",
    short: "Tasks",
    icon: tasksIcon.url,
    words: ["task", "workflow", "automation", "queue"],
    subs: [
      { id: "board", name: "Board" },
      { id: "recovery", name: "Failed & blocked" },
      { id: "workflows", name: "Automations" },
    ],
  },
  {
    id: "monitor",
    n: "08",
    name: "System Monitoring",
    short: "Monitoring",
    icon: monitorIcon.url,
    words: ["monitor", "health", "system", "error", "log"],
    subs: [
      { id: "live", name: "Live health" },
      { id: "services", name: "Services" },
      { id: "agents", name: "Agent status" },
      { id: "errors", name: "Errors" },
    ],
  },
  {
    id: "reports",
    n: "09",
    name: "Reports & Audit History",
    short: "Reports",
    icon: reportsIcon.url,
    words: ["report", "audit", "history", "activity"],
    subs: [
      { id: "summary", name: "Summary" },
      { id: "decisions", name: "Decision records" },
      { id: "audit", name: "Audit history" },
    ],
  },
];

export const moduleById = (id: string) => MODULES.find((m) => m.id === id);

type ViewInfo = {
  view: string;
  module: BossModule | undefined;
  sub: { id: string; name: string } | undefined;
};

/** A view is "home", "preferences" or "<module>/<submodule>". */
export function readView(view: string): ViewInfo {
  const [id = "", subId] = view.split("/");
  const module = moduleById(id);
  if (!module) {
    return { view: view === "preferences" ? view : "home", module: undefined, sub: undefined };
  }
  const sub = module.subs.find((s) => s.id === subId) ?? module.subs[0];
  return { view: `${module.id}/${sub?.id ?? ""}`, module, sub };
}

export function viewTitle(view: string) {
  if (view === "browser") return "Agent Browser";
  const v = readView(view);
  if (!v.module) return v.view === "home" ? "Overview" : "Preferences";
  return `${v.module.short}: ${v.sub?.name ?? ""}`;
}

export const SKILLS = [
  "Write messages",
  "Research",
  "Bookkeeping",
  "Customer replies",
  "Planning",
  "Design",
  "Build software",
  "Reporting",
];

export const TOOLS = ["Email", "Calendar", "Browser", "Files", "Payments", "Code"];
