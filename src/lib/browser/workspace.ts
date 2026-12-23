import { uid } from "@/lib/boss/fmt";
import { useBoss } from "@/lib/boss/store";
import type { BrowserState, PaneId, WorkTab } from "@/lib/boss/types";

import { hostOf } from "./address";

/** Tabs and panes of the Agent Browser. File contents live in files.ts. */

const now = () => useBoss.getState().browser;
export const arrange = (fn: (b: BrowserState) => void) =>
  useBoss.getState().quiet((s) => fn(s.browser));

export const activeTab = (b: BrowserState, pane: PaneId) => {
  const mine = b.tabs.filter((t) => t.pane === pane);
  return mine.find((t) => t.id === b.active[pane]) ?? mine[0];
};

function show(b: BrowserState, tab: WorkTab) {
  b.active[tab.pane] = tab.id;
  b.focus = tab.pane;
}

export function selectTab(id: string) {
  arrange((b) => {
    const t = b.tabs.find((x) => x.id === id);
    if (t) show(b, t);
  });
}

export function addTab(part: Partial<WorkTab> & Pick<WorkTab, "kind">, pane?: PaneId) {
  const id = uid();
  arrange((b) => {
    const at = pane ?? (b.tabs.some((t) => t.pane === "split") ? b.focus : "main");
    const tab: WorkTab = {
      id,
      history: [],
      at: 0,
      title: "",
      projectId: "",
      path: "",
      ...part,
      pane: at,
    };
    // A fresh tab the Boss never used gives way to what he opened.
    const blank = activeTab(b, at);
    if (part.kind !== "start" && blank?.kind === "start") {
      b.tabs = b.tabs.filter((t) => t.id !== blank.id);
    }
    b.tabs.push(tab);
    show(b, tab);
  });
  return id;
}

export function closeTab(id: string) {
  arrange((b) => {
    const tab = b.tabs.find((t) => t.id === id);
    if (!tab) return;
    const mine = b.tabs.filter((t) => t.pane === tab.pane);
    const at = mine.findIndex((t) => t.id === id);
    const next = mine[at + 1] ?? mine[at - 1];
    b.tabs = b.tabs.filter((t) => t.id !== id);
    if (b.active[tab.pane] === id) b.active[tab.pane] = next?.id ?? "";
    if (!b.tabs.some((t) => t.pane === "main")) for (const t of b.tabs) t.pane = "main";
    if (!b.tabs.some((t) => t.pane === "split")) {
      b.active.split = "";
      b.focus = "main";
    }
    if (!b.active.main) b.active.main = b.tabs[0]?.id ?? "";
  });
}

/** Moves a tab in front of another, or to the end of a pane. */
export function placeTab(id: string, pane: PaneId, before?: string) {
  arrange((b) => {
    const tab = b.tabs.find((t) => t.id === id);
    if (!tab || id === before) return;
    const from = tab.pane;
    b.tabs = b.tabs.filter((t) => t.id !== id);
    tab.pane = pane;
    const at = before ? b.tabs.findIndex((t) => t.id === before) : -1;
    if (at === -1) b.tabs.push(tab);
    else b.tabs.splice(at, 0, tab);
    if (!b.tabs.some((t) => t.pane === "main")) for (const t of b.tabs) t.pane = "main";
    if (b.active[from] === id) b.active[from] = b.tabs.find((t) => t.pane === from)?.id ?? "";
    show(b, tab);
  });
}

export function openWeb(url: string, by?: string) {
  useBoss.getState().change("browser", `Opened ${hostOf(url)}`, () => undefined, "info", by);
  return addTab({ kind: "web", history: [url], title: hostOf(url) });
}

export function visit(id: string, url: string) {
  useBoss.getState().change("browser", `Opened ${hostOf(url)}`, (s) => {
    const t = s.browser.tabs.find((x) => x.id === id);
    if (!t) return;
    t.kind = "web";
    t.history = [...t.history.slice(0, t.at + 1), url].slice(-50);
    t.at = t.history.length - 1;
    t.title = hostOf(url);
  });
}

export function step(id: string, by: 1 | -1) {
  arrange((b) => {
    const t = b.tabs.find((x) => x.id === id);
    const url = t?.history[t.at + by];
    if (!t || !url) return;
    t.at += by;
    t.title = hostOf(url);
  });
}

export function openFile(projectId: string, path: string) {
  const open = now().tabs.find(
    (t) => t.kind === "file" && t.projectId === projectId && t.path === path,
  );
  if (open) selectTab(open.id);
  else addTab({ kind: "file", projectId, path, title: path.split("/").at(-1) ?? path });
}

export function openPreview(projectId: string, path = "index.html", pane?: PaneId) {
  const open = now().tabs.find((t) => t.kind === "preview" && t.projectId === projectId);
  if (!open) {
    addTab({ kind: "preview", projectId, path, title: "Preview" }, pane);
    return;
  }
  arrange((b) => {
    const t = b.tabs.find((x) => x.id === open.id);
    if (!t) return;
    t.path = path;
    show(b, t);
  });
}

/** Keeps open tabs true after files moved (to = new path) or went away (to = null). */
export function followFile(projectId: string, from: string, to: string | null) {
  const hit = now().tabs.filter(
    (t) =>
      t.kind === "file" &&
      t.projectId === projectId &&
      (!from || t.path === from || t.path.startsWith(`${from}/`)),
  );
  for (const t of hit) {
    if (to === null) closeTab(t.id);
    else
      arrange((b) => {
        const x = b.tabs.find((y) => y.id === t.id);
        if (!x) return;
        x.path = to + x.path.slice(from.length);
        x.title = x.path.split("/").at(-1) ?? x.path;
      });
  }
}
