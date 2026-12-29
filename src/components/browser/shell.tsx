import { getRouteApi } from "@tanstack/react-router";
import { Columns2, FilePlus, Globe, LayoutGrid, Play, Plus, SquareTerminal, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useGo } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";
import { cleanPath, createFile, createProject, refresh, useFiles } from "@/lib/browser/files";
import {
  activeTab,
  addTab,
  arrange,
  closeTab,
  placeTab,
  openFile,
  openPreview,
  selectTab,
} from "@/lib/browser/workspace";
import type { PaneId } from "@/lib/boss/types";
import { cn } from "@/lib/utils";

import { AyraPanel } from "../boss/ayra-panel";
import { Choice, FormDialog } from "../boss/kit";
import { Spaces, useWide } from "../boss/shell";
import { Dock } from "./dock";
import { Editor } from "./editor";
import { Preview } from "./preview";
import { attempt, Tool, TOOLS } from "./tools";
import { AddressBar, WebTab } from "./web";

const route = getRouteApi("/browser");

/** The Agent Browser: websites, project files, versions, editor, preview and terminal beside AYRA. */
export default function BrowserShell() {
  const desktop = useWide(900);
  const { w } = route.useSearch();
  const navigate = route.useNavigate();
  const go = useGo();
  const { on, projectId } = useBoss((s) => s.browser);
  const ayraOpen = useBoss((s) => s.prefs.ayraOpen);
  const quiet = useBoss((s) => s.quiet);
  useEffect(() => void refresh(), [projectId]);

  if (!desktop && !w)
    return (
      <main className="h-full">
        <h1 className="sr-only">Agent Browser</h1>
        <AyraPanel
          phone
          corner={
            <Button
              size="icon-sm"
              variant="ghost"
              className="rounded-lg"
              aria-label="Workspace"
              onClick={() => void navigate({ search: { w: "work" } })}
            >
              <LayoutGrid />
            </Button>
          }
        />
      </main>
    );
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <h1 className="sr-only">Agent Browser</h1>
      <header className="flex shrink-0 items-center gap-2">
        <Spaces here="/browser" />
        {!desktop && on && (
          <Choice
            small
            label="Show"
            value={w === "tools" || w === "terminal" ? w : "work"}
            onChange={(id) => void navigate({ search: { w: id } })}
            options={[
              { id: "work", name: "Work" },
              { id: "tools", name: "Tools" },
              { id: "terminal", name: "Terminal" },
            ]}
          />
        )}
        <span className="flex-1" />
        {(!desktop || !ayraOpen) && (
          <Button
            onClick={() =>
              desktop ? quiet((s) => void (s.prefs.ayraOpen = true)) : void navigate({ search: {} })
            }
          >
            AYRA
          </Button>
        )}
      </header>
      <div className="flex min-h-0 flex-1 gap-3">
        {on ? (
          desktop ? (
            <Desk />
          ) : w === "tools" ? (
            <div className="glass flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl">
              <Rail flat />
              <div className="min-h-0 flex-1">
                <OpenTool onOpen={() => void navigate({ search: { w: "work" } })} />
              </div>
            </div>
          ) : w === "terminal" ? (
            <div className="min-w-0 flex-1 overflow-hidden rounded-2xl border">
              <Dock full />
            </div>
          ) : (
            <Work pane="main" all />
          )
        ) : (
          <div className="flex-1 p-6">
            <p className="mb-4">The Agent Browser is switched off.</p>
            <Button onClick={() => go("power/switches")}>Open Power Control</Button>
          </div>
        )}
        {desktop && ayraOpen && (
          <div className="w-[21rem] shrink-0 overflow-hidden rounded-xl border">
            <AyraPanel />
          </div>
        )}
      </div>
    </div>
  );
}

/** Buttons for the tools. On a computer nothing is open until one is pressed. */
function Rail({ flat = false }: { flat?: boolean }) {
  const { tool, dock } = useBoss((s) => s.browser);
  const now = flat ? (tool ?? "files") : tool;
  return (
    <nav
      aria-label="Agent Browser tools"
      className={cn(
        "flex shrink-0 gap-1 p-1.5",
        flat ? "overflow-x-auto border-b" : "glass flex-col rounded-2xl",
      )}
    >
      {TOOLS.map(({ id, name, Icon }) => (
        <Button
          key={id}
          size="icon-sm"
          variant="ghost"
          aria-label={name}
          title={name}
          aria-pressed={now === id}
          className={cn("size-10 shrink-0 rounded-xl", now === id && "bg-foreground/14 text-lime")}
          onClick={() => arrange((b) => void (b.tool = !flat && b.tool === id ? null : id))}
        >
          <Icon />
        </Button>
      ))}
      {!flat && (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Terminal and console"
          title="Terminal and console"
          aria-pressed={!!dock}
          className={cn("mt-auto size-10 rounded-xl", dock && "bg-foreground/14 text-lime")}
          onClick={() => arrange((b) => void (b.dock = b.dock ? null : "terminal"))}
        >
          <SquareTerminal />
        </Button>
      )}
    </nav>
  );
}

function OpenTool({ onOpen }: { onOpen: () => void }) {
  const tool = useBoss((s) => s.browser.tool) ?? "files";
  // A tool saved by an older version of the panel may no longer exist.
  return <Tool id={TOOLS.some((t) => t.id === tool) ? tool : "files"} onOpen={onOpen} />;
}

function Desk() {
  const { tool, dock, tabs } = useBoss((s) => s.browser);
  const roomy = useWide(1240);
  const split = tabs.some((t) => t.pane === "split");
  return (
    <>
      <Rail />
      <div className="relative flex min-w-0 flex-1 gap-3">
        {tool && (
          <div
            className={cn(
              "glass w-72 shrink-0 overflow-hidden rounded-2xl",
              !roomy && "absolute inset-y-0 left-0 z-30 bg-navy-deep shadow-2xl",
            )}
          >
            <OpenTool onOpen={() => !roomy && arrange((b) => void (b.tool = null))} />
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex min-h-0 flex-1 gap-3">
            <Work pane="main" />
            {split && <Work pane="split" />}
          </div>
          {dock && (
            <div className="shrink-0 overflow-hidden rounded-2xl border">
              <Dock />
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/** One side of the workspace. A phone has one side, so it shows the tabs of both. */
function Work({ pane, all = false }: { pane: PaneId; all?: boolean }) {
  const b = useBoss((s) => s.browser);
  const entries = useFiles((s) => s.entries);
  const mine = b.tabs.filter((t) => all || t.pane === pane);
  const split = b.tabs.some((t) => t.pane === "split");
  const tab = activeTab(b, all ? b.focus : pane) ?? mine[0];
  const project = b.projects.find((p) => p.id === b.projectId);
  // Websites already looked at stay loaded behind the tab in front.
  const [seen, setSeen] = useState<string[]>([]);
  const front = tab?.kind === "web" ? tab.id : "";
  useEffect(() => {
    if (front) setSeen((s) => (s.includes(front) ? s : [...s, front]));
  }, [front]);
  useEffect(() => {
    if (pane === "main" && !b.tabs.length) addTab({ kind: "start" });
  }, [pane, b.tabs.length]);
  const toggleSplit = () => {
    if (split) {
      for (const t of b.tabs.filter((x) => x.pane === "split")) placeTab(t.id, "main");
      return;
    }
    if (tab && mine.length > 1) placeTab(tab.id, "split");
    else addTab({ kind: "start" }, "split");
  };
  return (
    <main className="glass @container flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl">
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b p-1.5">
        {mine.map((t) => (
          <div
            key={t.id}
            className={cn(
              "flex h-9 shrink-0 items-center rounded-lg",
              t.id === tab?.id ? "bg-foreground/14" : "text-muted-foreground",
            )}
          >
            <button
              type="button"
              aria-pressed={t.id === tab?.id}
              onClick={() => selectTab(t.id)}
              className="h-full max-w-44 cursor-pointer truncate px-3 text-sm font-medium"
            >
              {t.title || "New tab"}
            </button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={`Close ${t.title || "New tab"}`}
              onClick={() => closeTab(t.id)}
            >
              <X />
            </Button>
          </div>
        ))}
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="New tab"
          onClick={() => addTab({ kind: "start" }, all ? undefined : pane)}
        >
          <Plus />
        </Button>
        {!all && (
          <Button
            size="icon-sm"
            variant={split ? "default" : "ghost"}
            className="ml-auto"
            aria-label={split ? "Close the split view" : "Split the workspace"}
            title={split ? "Close the split view" : "Split the workspace"}
            aria-pressed={split}
            onClick={toggleSplit}
          >
            <Columns2 />
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1">
        {mine
          .filter((t) => t.kind === "web" && (t.id === front || seen.includes(t.id)))
          .map((t) => (
            <div key={t.id} hidden={t.id !== front} className="h-full">
              <WebTab tab={t} />
            </div>
          ))}
        {tab?.kind === "file" && <Editor key={`${tab.id}-${tab.path}`} tab={tab} />}
        {tab?.kind === "preview" && <Preview key={tab.id} tab={tab} />}
        {tab?.kind === "start" && (
          <div className="h-full space-y-8 overflow-y-auto p-6">
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-xl font-medium">
                <Globe className="size-5" /> Open a website
              </h2>
              <AddressBar tab={tab} big />
            </section>
            <section>
              <h2 className="mb-3 text-xl font-medium">{project?.name ?? "Your projects"}</h2>
              <div className="mb-4 flex flex-wrap gap-2">
                {b.projects.map((p) => (
                  <Button
                    key={p.id}
                    size="sm"
                    variant={p.id === b.projectId ? "default" : "secondary"}
                    onClick={() => arrange((x) => void (x.projectId = p.id))}
                  >
                    {p.name}
                  </Button>
                ))}
                <FormDialog
                  title="New project"
                  submit="Create project"
                  trigger={
                    <Button size="sm" variant="secondary">
                      <Plus /> New project
                    </Button>
                  }
                  fields={[{ name: "name", label: "Name", required: true }]}
                  onSubmit={(v) => attempt(createProject(v["name"] ?? "", "page"))}
                />
              </div>
              {project && (
                <>
                  <ul className="mb-4">
                    {entries
                      .filter((e) => !e.dir)
                      .map((e) => (
                        <li key={e.path}>
                          <button
                            type="button"
                            onClick={() => openFile(project.id, e.path)}
                            className="w-full cursor-pointer rounded-lg px-3 py-2 text-left hover:bg-foreground/8"
                          >
                            {e.path}
                          </button>
                        </li>
                      ))}
                  </ul>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => openPreview(project.id, "index.html", pane)}>
                      <Play /> Preview
                    </Button>
                    <FormDialog
                      title="New file"
                      submit="Create file"
                      trigger={
                        <Button size="sm" variant="secondary">
                          <FilePlus /> New file
                        </Button>
                      }
                      fields={[
                        { name: "path", label: "Name", required: true, placeholder: "about.html" },
                      ]}
                      onSubmit={(v) => attempt(createFile(project.id, cleanPath(v["path"] ?? "")))}
                    />
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
