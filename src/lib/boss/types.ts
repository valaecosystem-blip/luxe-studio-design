export type ModuleId =
  | "approvals"
  | "roles"
  | "power"
  | "agents"
  | "finance"
  | "meetings"
  | "tasks"
  | "monitor"
  | "reports";

/** Where a history line belongs: a module, the panel itself, or the Agent Browser. */
export type EventModule = ModuleId | "system" | "browser";

export type Level = "info" | "good" | "warn" | "critical";

export type BossEvent = {
  id: string;
  at: string;
  actor: string;
  module: EventModule;
  text: string;
  level: Level;
};

export type Agent = {
  id: string;
  name: string;
  role: string;
  on: boolean;
  skills: Record<string, boolean>;
  tools: Record<string, boolean>;
  scope: ModuleId[];
};

/** What happens when the Boss approves a request. Nothing here runs before that. */
export type Effect =
  | { type: "refund"; invoiceId: string }
  | { type: "pay"; to: string; amount: number }
  | { type: "agentOn"; agentId: string }
  | { type: "restart" }
  | { type: "task"; task: Task }
  | { type: "meeting"; meeting: Meeting }
  | { type: "fileJob"; job: FileJob };

/** A file change the Boss approved. The Agent Browser carries it out, then removes it here. */
export type FileJob =
  | { id: string; type: "deleteFile"; projectId: string; path: string }
  | { id: string; type: "deleteProject"; projectId: string; name: string };

export type Approval = {
  id: string;
  title: string;
  kind: "agent" | "critical" | "financial";
  from: string;
  detail: string;
  amount?: number;
  status: "pending" | "approved" | "rejected" | "changes";
  note: string;
  createdAt: string;
  decidedAt?: string;
  effect?: Effect;
  example?: boolean;
};

export type Transaction = {
  id: string;
  type: "in" | "out";
  label: string;
  category: string;
  amount: number;
  date: string;
  example?: boolean;
};

export type Invoice = {
  id: string;
  number: string;
  client: string;
  item: string;
  amount: number;
  due: string;
  status: "draft" | "sent" | "paid" | "refunded";
  reminded?: boolean;
  example?: boolean;
};

export type Subscription = {
  id: string;
  client: string;
  plan: string;
  amount: number;
  cycle: "month" | "year";
  next: string;
  active: boolean;
  example?: boolean;
};

export type ActionItem = { id: string; text: string; owner: string; done: boolean };

export type Meeting = {
  id: string;
  title: string;
  at: string;
  minutes: number;
  guests: string[];
  agenda: string;
  notes: string;
  decisions: string[];
  actions: ActionItem[];
  held: boolean;
  example?: boolean;
};

export type TaskStatus = "queued" | "doing" | "blocked" | "failed" | "review" | "done";

export type Task = {
  id: string;
  title: string;
  owner: string;
  due: string;
  after: string;
  status: TaskStatus;
  retries: number;
  createdAt: string;
  example?: boolean;
};

export type Person = {
  id: string;
  name: string;
  email: string;
  roleId: string;
  department: string;
  active: boolean;
  example?: boolean;
};

export type Access = "none" | "view" | "manage";
export type Role = { id: string; name: string; access: Record<ModuleId, Access> };
export type Department = { id: string; name: string; modules: ModuleId[] };

export type Memory = { id: string; scope: string; text: string; at: string; shared: string[] };
export type VaultKey = {
  id: string;
  url: string;
  label: string;
  login: string;
  icon?: string;
  access: string[];
  at: string;
};

export type ChatLine = {
  id: string;
  who: "boss" | "ayra";
  text: string;
  at: string;
  view?: string;
  /** Who the Boss was working with; missing means AYRA. */
  with?: string;
};
export type AppError = { id: string; at: string; text: string };

export type PaneId = "main" | "split";
export type ToolId =
  "files" | "search" | "projects" | "tabs" | "git" | "key" | "brain" | "extensions" | "settings";
export type DockId = "terminal" | "console" | "page" | "activity";
export type ExtensionId = "lines" | "wrap" | "complete" | "check" | "tidy";

export type WorkTab = {
  id: string;
  pane: PaneId;
  kind: "start" | "web" | "file" | "preview";
  /** Addresses visited in a web tab, and which one is showing. */
  history: string[];
  at: number;
  title: string;
  projectId: string;
  path: string;
};

export type BrowserState = {
  on: boolean;
  projects: { id: string; name: string; createdAt: string }[];
  projectId: string;
  tabs: WorkTab[];
  active: Record<PaneId, string>;
  focus: PaneId;
  tool: ToolId | null;
  dock: DockId | null;
  saved: { url: string; title: string }[];
  ext: Record<ExtensionId, boolean>;
  jobs: FileJob[];
};

export type State = {
  browser: BrowserState;
  /** Who the Boss is working with in AYRA's panel: "ayra" or an agent's id. */
  talkTo: string;
  bossName: string;
  currency: string;
  agents: Agent[];
  links: string[];
  people: Person[];
  roles: Role[];
  departments: Department[];
  power: {
    system: boolean;
    emergency: boolean;
    modules: Record<ModuleId, boolean>;
    /** Agents that were on when the kill switch was used, so recovery can restore them. */
    paused: string[];
  };
  rules: { agentStart: boolean; meetings: boolean; tasks: boolean };
  workflows: { rejected: boolean; overdue: boolean; actions: boolean; retry: boolean };
  approvals: Approval[];
  transactions: Transaction[];
  invoices: Invoice[];
  subscriptions: Subscription[];
  meetings: Meeting[];
  tasks: Task[];
  keyOn: boolean;
  brainOn: boolean;
  keys: VaultKey[];
  memories: Memory[];
  events: BossEvent[];
  errors: AppError[];
  chat: ChatLine[];
  seenAt: string;
  examples: boolean;
  tabs: string[];
  prefs: {
    side: "left" | "right";
    ayraOpen: boolean;
    sound: boolean;
    volume: number;
    voice: boolean;
    motion: boolean;
  };
};
