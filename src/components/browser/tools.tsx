import {
  Blocks,
  ChevronDown,
  ChevronRight,
  FileCode2,
  Files,
  GitBranch,
  Search,
  Settings,
  Star,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ago } from "@/lib/boss/fmt";
import { useBoss } from "@/lib/boss/store";
import type { ExtensionId, ToolId } from "@/lib/boss/types";
import {
  cleanPath,
  createFile,
  createFolder,
  createProject,
  downloadFile,
  downloadProject,
  movePath,
  removePath,
  removeProject,
  searchFiles,
  uploadFiles,
  useFiles,
  type Found,
} from "@/lib/browser/files";
import {
  bringBack,
  branches,
  changes,
  commit,
  diffOf,
  history,
  switchBranch,
  undoFile,
  type Change,
  type Version,
} from "@/lib/browser/git";
import { arrange, openFile, openPreview, openWeb } from "@/lib/browser/workspace";
import { cn } from "@/lib/utils";

import { Choice, Empty, FormDialog, SureButton, SwitchRow } from "../boss/kit";

export const TOOLS: { id: ToolId; name: string; Icon: LucideIcon }[] = [
  { id: "files", name: "Files", Icon: Files },
  { id: "search", name: "Search in files", Icon: Search },
  { id: "git", name: "Versions", Icon: GitBranch },
  { id: "saved", name: "Saved websites", Icon: Star },
  { id: "extensions", name: "Extensions", Icon: Blocks },
  { id: "settings", name: "Project settings", Icon: Settings },
];

export const attempt = (work: Promise<unknown>) =>
  void work.catch((e: unknown) =>
    toast.error(e instanceof Error ? e.message : "That didn't work."),
  );
const note = (text: string) =>
  useBoss.getState().change("browser", text, () => undefined);

/** onOpen runs after something opened in a tab, so a phone can switch to it. */
export function Tool({ id, onOpen }: { id: ToolId; onOpen: () => void }) {
  const { projects, projectId } = useBoss((s) => s.browser);
  const project = projects.find((p) => p.id === projectId);
  const needs = id === "files" || id === "search" || id === "git" || id === "settings";
  return (
    <section
      aria-label={TOOLS.find((t) => t.id === id)?.name}
      className="flex h-full min-w-0 flex-col gap-4 overflow-y-auto p-3"
    >
      <h2 className="text-lg font-semibold">{TOOLS.find((t) => t.id === id)?.name}</h2>
      {needs && <Projects />}
      {needs && !project ? (
        <Empty>Create a project first.</Empty>
      ) : (
        project && (
          <>
            {id === "files" && <FilesTool key={project.id} projectId={project.id} onOpen={onOpen} />}
            {id === "search" && <Find key={project.id} projectId={project.id} onOpen={onOpen} />}
            {id === "git" && <Versions key={project.id} projectId={project.id} />}
            {id === "settings" && (
              <ProjectSettings key={project.id} id={project.id} name={project.name} />
            )}
          </>
        )
      )}
      {id === "saved" && <Saved onOpen={onOpen} />}
      {id === "extensions" && <Extensions />}
    </section>
  );
}

function Projects() {
  const { projects, projectId } = useBoss((s) => s.browser);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {projects.length > 0 && (
        <Choice
          small
          label="Project"
          value={projectId}
          onChange={(p) => arrange((b) => void (b.projectId = p))}
          options={projects.map((p) => ({ id: p.id, name: p.name }))}
        />
      )}
      <FormDialog
        title="New project"
        submit="Create project"
        trigger={
          <Button size="sm" variant="secondary">
            New project
          </Button>
        }
        fields={[
          { name: "name", label: "Name", required: true },
          {
            name: "kind",
            label: "Start with",
            type: "select",
            options: [
              { value: "page", label: "A first web page" },
              { value: "empty", label: "Nothing" },
            ],
          },
        ]}
        onSubmit={(v) =>
          attempt(createProject(v["name"] ?? "", v["kind"] === "empty" ? "empty" : "page"))
        }
      />
    </div>
  );
}

function FilesTool({ projectId, onOpen }: { projectId: string; onOpen: () => void }) {
  const entries = useFiles((s) => s.entries);
  const [picked, setPicked] = useState("");
  const [shut, setShut] = useState<string[]>([]);
  const upload = useRef<HTMLInputElement>(null);
  const chosen = entries.find((e) => e.path === picked);
  const folder = chosen?.dir ? `${picked}/` : picked.split("/").slice(0, -1).join("/");
  const prefix = folder && !folder.endsWith("/") ? `${folder}/` : folder;
  const shown = entries.filter((e) => !shut.some((f) => e.path.startsWith(`${f}/`)));
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <FormDialog
          title="New file"
          submit="Create file"
          trigger={<Button size="sm">New file</Button>}
          fields={[
            {
              name: "path",
              label: "Name",
              required: true,
              value: prefix,
              placeholder: "about.html",
            },
          ]}
          onSubmit={(v) => {
            const path = cleanPath(v["path"] ?? "");
            attempt(
              createFile(projectId, path).then(() => {
                note(`Created ${path}`);
                openFile(projectId, path);
                onOpen();
              }),
            );
          }}
        />
        <FormDialog
          title="New folder"
          submit="Create folder"
          trigger={
            <Button size="sm" variant="secondary">
              New folder
            </Button>
          }
          fields={[
            { name: "path", label: "Name", required: true, value: prefix, placeholder: "images" },
          ]}
          onSubmit={(v) => attempt(createFolder(projectId, cleanPath(v["path"] ?? "")))}
        />
        <Button size="sm" variant="secondary" onClick={() => upload.current?.click()}>
          Upload
        </Button>
        <input
          ref={upload}
          type="file"
          multiple
          hidden
          aria-label="Upload files"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (!files.length) return;
            attempt(
              uploadFiles(projectId, files).then(() =>
                note(files.length === 1 ? "Uploaded 1 file" : `Uploaded ${files.length} files`),
              ),
            );
          }}
        />
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            openPreview(projectId);
            onOpen();
          }}
        >
          Preview
        </Button>
      </div>
      {entries.length === 0 ? (
        <Empty>This project has no files yet.</Empty>
      ) : (
        <ul>
          {shown.map((e) => {
            const open = !shut.includes(e.path);
            const Icon = e.dir ? (open ? ChevronDown : ChevronRight) : FileCode2;
            return (
              <li key={e.path}>
                <button
                  type="button"
                  aria-current={picked === e.path ? "true" : undefined}
                  {...(e.dir ? { "aria-expanded": open } : {})}
                  style={{ paddingLeft: `${(e.path.split("/").length - 1) * 0.9 + 0.5}rem` }}
                  className={cn(
                    "flex h-9 w-full cursor-pointer items-center gap-2 rounded-lg pr-2 text-left text-sm hover:bg-foreground/8 pointer-coarse:h-11",
                    picked === e.path && "bg-foreground/14",
                  )}
                  onClick={() => {
                    setPicked(e.path);
                    if (e.dir) {
                      setShut(open ? [...shut, e.path] : shut.filter((x) => x !== e.path));
                      return;
                    }
                    openFile(projectId, e.path);
                    onOpen();
                  }}
                >
                  <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{e.path.split("/").at(-1)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {chosen && (
        <div className="border-t pt-3">
          <p className="mb-2 text-sm font-medium break-words">{chosen.path}</p>
          <div className="flex flex-wrap gap-2">
            <FormDialog
              key={chosen.path}
              title={`Rename or move ${chosen.path}`}
              submit="Save"
              trigger={
                <Button size="sm" variant="secondary">
                  Rename
                </Button>
              }
              fields={[{ name: "to", label: "New name", required: true, value: chosen.path }]}
              onSubmit={(v) => {
                const to = cleanPath(v["to"] ?? "");
                if (to === chosen.path) return;
                attempt(
                  movePath(projectId, chosen.path, to).then(() => {
                    note(`Renamed ${chosen.path} to ${to}`);
                    setPicked(to);
                  }),
                );
              }}
            />
            {!chosen.dir && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => attempt(downloadFile(projectId, chosen.path))}
              >
                Download
              </Button>
            )}
            <SureButton
              onSure={() =>
                attempt(
                  removePath(projectId, chosen.path).then(() => note(`Deleted ${chosen.path}`)),
                )
              }
            >
              Delete
            </SureButton>
          </div>
        </div>
      )}
    </>
  );
}

function Find({ projectId, onOpen }: { projectId: string; onOpen: () => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (q.trim()) attempt(searchFiles(projectId, q.trim()).then(setFound));
  };
  return (
    <>
      <form onSubmit={send} className="flex gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Words to find"
          placeholder="Words to find"
        />
        <Button type="submit" className="h-10">
          Find
        </Button>
      </form>
      {found && found.length === 0 && <Empty>No file has those words.</Empty>}
      <ul>
        {found?.map((f) => (
          <li key={`${f.path}:${f.line}`}>
            <button
              type="button"
              className="w-full cursor-pointer rounded-lg px-2 py-2 text-left text-sm hover:bg-foreground/8"
              onClick={() => {
                openFile(projectId, f.path);
                onOpen();
              }}
            >
              <span className="font-medium">{f.path}</span>{" "}
              <span className="text-muted-foreground">line {f.line}</span>
              <code className="block truncate text-xs text-muted-foreground">{f.text}</code>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

const CHANGE = { new: "New", changed: "Changed", deleted: "Deleted" };

function Versions({ projectId }: { projectId: string }) {
  const version = useFiles((s) => s.version);
  const [list, setList] = useState<Change[]>([]);
  const [past, setPast] = useState<Version[]>([]);
  const [lines, setLines] = useState<{ list: string[]; current: string }>({
    list: [],
    current: "",
  });
  const [diff, setDiff] = useState<{ path: string; text: string } | null>(null);
  const [message, setMessage] = useState("");
  const look = useCallback(async () => {
    const [c, h, b] = await Promise.all([
      changes(projectId),
      history(projectId),
      branches(projectId),
    ]);
    setList(c);
    setPast(h);
    setLines(b);
  }, [projectId]);
  useEffect(() => {
    attempt(look());
    setDiff(null);
  }, [look, version]);
  const save = (e: FormEvent) => {
    e.preventDefault();
    attempt(commit(projectId, message.trim() || "Saved version").then(() => setMessage("")));
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Choice
          small
          label="Branch"
          value={lines.current}
          onChange={(b) => attempt(switchBranch(projectId, b).then(look))}
          options={lines.list.map((b) => ({ id: b, name: b }))}
        />
        {past.length > 0 && (
          <FormDialog
            title="New branch"
            description="A separate line of work. Your current files stay as they are."
            submit="Create branch"
            trigger={
              <Button size="sm" variant="ghost">
                New branch
              </Button>
            }
            fields={[{ name: "name", label: "Name", required: true, placeholder: "new-look" }]}
            onSubmit={(v) =>
              attempt(
                switchBranch(projectId, (v["name"] ?? "").replace(/[^\w/-]+/g, "-"), true).then(
                  look,
                ),
              )
            }
          />
        )}
      </div>
      {list.length === 0 ? (
        <Empty>Nothing has changed since the last version.</Empty>
      ) : (
        <>
          <form onSubmit={save} className="flex gap-2">
            <Input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              aria-label="What changed"
              placeholder="What changed"
            />
            <Button type="submit" className="h-10 shrink-0">
              Save version
            </Button>
          </form>
          <ul>
            {list.map((c) => (
              <li key={c.path} className="border-b py-2 last:border-0">
                <p className="text-sm font-medium break-words">
                  {c.path} <span className="text-muted-foreground">{CHANGE[c.kind]}</span>
                </p>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      diff?.path === c.path
                        ? setDiff(null)
                        : attempt(
                            diffOf(projectId, c.path).then((text) =>
                              setDiff({ path: c.path, text }),
                            ),
                          )
                    }
                  >
                    {diff?.path === c.path ? "Hide changes" : "See changes"}
                  </Button>
                  {c.kind !== "new" && (
                    <SureButton onSure={() => attempt(undoFile(projectId, c.path))}>Undo</SureButton>
                  )}
                </div>
                {diff?.path === c.path && (
                  <pre className="well mt-1 max-h-64 overflow-auto rounded-lg p-2 font-mono text-xs">
                    {diff.text.split("\n").map((l, i) => (
                      <span
                        key={i}
                        className={cn(
                          "block",
                          l.startsWith("+") && "text-mint",
                          l.startsWith("-") && "text-destructive",
                        )}
                      >
                        {l || " "}
                      </span>
                    ))}
                  </pre>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="font-semibold">Earlier versions</h3>
      {past.length === 0 ? (
        <Empty>No version saved yet.</Empty>
      ) : (
        <ul>
          {past.map((v, i) => (
            <li key={v.oid} className="border-b py-2 last:border-0">
              <p className="text-sm font-medium break-words">{v.message}</p>
              <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                {v.by}, {ago(v.at)}
                {i > 0 && (
                  <SureButton
                    disabled={list.length > 0}
                    title={list.length > 0 ? "Save a version first" : "Bring back these files"}
                    onSure={() => attempt(bringBack(projectId, v))}
                  >
                    Bring back
                  </SureButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Saved({ onOpen }: { onOpen: () => void }) {
  const saved = useBoss((s) => s.browser.saved);
  if (!saved.length) return <Empty>Press the star beside a website's address to keep it here.</Empty>;
  return (
    <ul>
      {saved.map((x) => (
        <li key={x.url} className="flex items-center gap-1 border-b py-1.5 last:border-0">
          <button
            type="button"
            className="min-w-0 flex-1 cursor-pointer rounded-lg px-2 py-1.5 text-left hover:bg-foreground/8"
            onClick={() => {
              openWeb(x.url);
              onOpen();
            }}
          >
            <span className="block truncate text-sm font-medium">{x.title}</span>
            <span className="block truncate text-xs text-muted-foreground">{x.url}</span>
          </button>
          <SureButton
            aria-label={`Remove ${x.title}`}
            onSure={() => arrange((b) => void (b.saved = b.saved.filter((y) => y.url !== x.url)))}
          >
            Remove
          </SureButton>
        </li>
      ))}
    </ul>
  );
}

const EXTENSIONS: { id: ExtensionId; name: string; detail: string }[] = [
  { id: "lines", name: "Line numbers", detail: "Counts lines and folds parts of the code." },
  { id: "wrap", name: "Wrap long lines", detail: "No sideways scrolling." },
  { id: "complete", name: "Suggestions", detail: "Offers words and closes brackets as you type." },
  { id: "check", name: "Mistake finder", detail: "Marks code that can't be read." },
  { id: "tidy", name: "Tidy code", detail: "Adds a button that lines the code up neatly." },
];

function Extensions() {
  const ext = useBoss((s) => s.browser.ext);
  return (
    <ul>
      {EXTENSIONS.map((x) => (
        <SwitchRow
          key={x.id}
          title={x.name}
          detail={x.detail}
          on={ext[x.id]}
          onChange={(on) => arrange((b) => void (b.ext[x.id] = on))}
        />
      ))}
    </ul>
  );
}

function ProjectSettings({ id, name }: { id: string; name: string }) {
  const change = useBoss((s) => s.change);
  return (
    <div className="flex flex-col items-start gap-2">
      <FormDialog
        title={`Rename ${name}`}
        submit="Save"
        trigger={
          <Button size="sm" variant="secondary">
            Rename project
          </Button>
        }
        fields={[{ name: "name", label: "Name", required: true, value: name }]}
        onSubmit={(v) =>
          change("browser", `Renamed the project ${name} to ${v["name"]}`, (s) => {
            const p = s.browser.projects.find((x) => x.id === id);
            if (p) p.name = v["name"] || p.name;
          })
        }
      />
      <Button size="sm" variant="secondary" onClick={() => attempt(downloadProject(id, name))}>
        Download all files
      </Button>
      <SureButton variant="secondary" onSure={() => attempt(removeProject(id, name))}>
        Delete project
      </SureButton>
      <p className="text-sm text-muted-foreground">
        Projects and their versions are kept in this browser. Download one to keep a copy.
      </p>
    </div>
  );
}
