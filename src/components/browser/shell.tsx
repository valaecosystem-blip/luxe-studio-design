import { getRouteApi } from "@tanstack/react-router";
import { FilePlus, Globe, LayoutGrid, Play, Plus, X } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useGo } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";
import { cleanPath, createFile, createProject, refresh, useFiles } from "@/lib/browser/files";
import {
  activeTab,
  addTab,
  arrange,
  closeTab,
  openFile,
  openPreview,
  selectTab,
} from "@/lib/browser/workspace";
import { cn } from "@/lib/utils";

import { AyraPanel } from "../boss/ayra-panel";
import { FormDialog } from "../boss/kit";
import { Spaces, useWide } from "../boss/shell";
import { Editor } from "./editor";
import { Preview } from "./preview";
import { AddressBar, WebTab } from "./web";

const route = getRouteApi("/browser");
const attempt = (work: Promise<unknown>) =>
  void work.catch((e: unknown) =>
    toast.error(e instanceof Error ? e.message : "That didn't work."),
  );

/** First version of the Agent Browser: websites, project files, editor and preview beside AYRA. */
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
          <Work />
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

function Work() {
  const b = useBoss((s) => s.browser);
  const entries = useFiles((s) => s.entries);
  const tab = activeTab(b, "main");
  const project = b.projects.find((p) => p.id === b.projectId);
  useEffect(() => {
    if (!b.tabs.length) addTab({ kind: "start" });
  }, [b.tabs.length]);
  return (
    <main className="glass @container flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl">
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b p-1.5">
        {b.tabs.map((t) => (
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
          onClick={() => addTab({ kind: "start" })}
        >
          <Plus />
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        {tab?.kind === "web" && <WebTab key={tab.id} tab={tab} />}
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
                    <Button size="sm" onClick={() => openPreview(project.id, "index.html", "main")}>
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
