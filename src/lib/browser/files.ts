import FS from "@isomorphic-git/lightning-fs";
import { strFromU8, strToU8, zipSync } from "fflate";
import { create } from "zustand";

import { nowIso, uid } from "@/lib/boss/fmt";
import { useBoss } from "@/lib/boss/store";
import type { FileJob } from "@/lib/boss/types";

import { closeTab, followFile, openFile } from "./workspace";

/**
 * The only place project files are read or written. They live in this browser's own
 * storage; Git keeps its versions in the same place.
 */

let disk: FS | null = null;
export const getDisk = () => (disk ??= new FS("software-vala-projects"));
const io = () => getDisk().promises;
export const rootOf = (projectId: string) => `/${projectId}`;

export type Entry = { path: string; dir: boolean };
type FilesState = {
  projectId: string;
  entries: Entry[];
  /** Goes up after every change, so previews and Git look again. */
  version: number;
  /** Goes up when something other than the open editor changed a file. */
  outside: number;
};
export const useFiles = create<FilesState>()(() => ({
  projectId: "",
  entries: [],
  version: 0,
  outside: 0,
}));

/** Turns what was typed into a path inside the project, or explains why it can't be one. */
export function cleanPath(raw: string, from = "") {
  const parts: string[] = [];
  for (const p of (raw.startsWith("/") ? raw : `${from}/${raw}`).split("/")) {
    if (!p || p === ".") continue;
    if (p === "..") parts.pop();
    else parts.push(p.trim());
  }
  return parts.join("/");
}
function checkPath(path: string) {
  if (!path) throw new Error("Give it a name first.");
  if (path.split("/")[0] === ".git") throw new Error("That name is kept for version history.");
}
const abs = (projectId: string, path: string) => `${rootOf(projectId)}${path ? `/${path}` : ""}`;

export async function kindOf(projectId: string, path: string): Promise<"file" | "dir" | null> {
  try {
    return (await io().stat(abs(projectId, path))).isDirectory() ? "dir" : "file";
  } catch {
    return null;
  }
}

export async function listFiles(projectId: string, base = ""): Promise<Entry[]> {
  const names = (await io().readdir(abs(projectId, base))).filter((n) => base || n !== ".git");
  const out: Entry[] = [];
  const here = await Promise.all(
    names.map(async (n) => {
      const path = base ? `${base}/${n}` : n;
      return { path, dir: (await kindOf(projectId, path)) === "dir" };
    }),
  );
  here.sort((a, b) => Number(b.dir) - Number(a.dir) || a.path.localeCompare(b.path));
  for (const e of here) {
    out.push(e);
    if (e.dir) out.push(...(await listFiles(projectId, e.path)));
  }
  return out;
}

export async function refresh(outside = true) {
  const projectId = useBoss.getState().browser.projectId;
  const entries = projectId && (await kindOf(projectId, "")) ? await listFiles(projectId) : [];
  // A slower, older look must not replace the project that is open now.
  if (useBoss.getState().browser.projectId !== projectId) return;
  useFiles.setState((s) => ({
    projectId,
    entries,
    version: s.version + 1,
    outside: s.outside + (outside ? 1 : 0),
  }));
}
async function settle(outside = true) {
  await io().flush();
  await refresh(outside);
}

export async function readBytes(projectId: string, path: string): Promise<Uint8Array> {
  return (await io().readFile(abs(projectId, path), {})) as Uint8Array;
}
export async function readText(projectId: string, path: string): Promise<string> {
  return strFromU8(await readBytes(projectId, path));
}
export async function readAll(projectId: string) {
  const files = new Map<string, Uint8Array>();
  for (const e of await listFiles(projectId))
    if (!e.dir) files.set(e.path, await readBytes(projectId, e.path));
  return files;
}

async function ensureDir(projectId: string, path: string) {
  let at = "";
  for (const part of path.split("/").filter(Boolean)) {
    at = at ? `${at}/${part}` : part;
    const kind = await kindOf(projectId, at);
    if (kind === "file") throw new Error(`"${at}" is a file, not a folder.`);
    if (!kind) await io().mkdir(abs(projectId, at));
  }
}

export async function writeFile(projectId: string, path: string, data: string | Uint8Array) {
  checkPath(path);
  if ((await kindOf(projectId, path)) === "dir") throw new Error(`"${path}" is a folder.`);
  await ensureDir(projectId, path.split("/").slice(0, -1).join("/"));
  await io().writeFile(abs(projectId, path), data, "utf8");
  await settle();
}

/** Autosave from the editor. A file deleted meanwhile stays deleted. */
export async function saveFromEditor(projectId: string, path: string, text: string) {
  if ((await kindOf(projectId, path)) !== "file") return;
  await io().writeFile(abs(projectId, path), text, "utf8");
  await settle(false);
}

export async function createFile(projectId: string, path: string, text = "") {
  checkPath(path);
  if (await kindOf(projectId, path)) throw new Error(`"${path}" already exists.`);
  await writeFile(projectId, path, text);
}
export async function createFolder(projectId: string, path: string) {
  checkPath(path);
  if (await kindOf(projectId, path)) throw new Error(`"${path}" already exists.`);
  await ensureDir(projectId, path);
  await settle();
}

async function wipe(full: string) {
  if (!(await io().stat(full)).isDirectory()) {
    await io().unlink(full);
    return;
  }
  for (const n of await io().readdir(full)) await wipe(`${full}/${n}`);
  await io().rmdir(full);
}
export async function removePath(projectId: string, path: string) {
  checkPath(path);
  if (!(await kindOf(projectId, path))) throw new Error(`"${path}" doesn't exist.`);
  await wipe(abs(projectId, path));
  followFile(projectId, path, null);
  await settle();
}
export async function movePath(projectId: string, from: string, to: string) {
  checkPath(from);
  checkPath(to);
  if (!(await kindOf(projectId, from))) throw new Error(`"${from}" doesn't exist.`);
  if (await kindOf(projectId, to)) throw new Error(`"${to}" already exists.`);
  if (to.startsWith(`${from}/`)) throw new Error("A folder can't be moved into itself.");
  await ensureDir(projectId, to.split("/").slice(0, -1).join("/"));
  await io().rename(abs(projectId, from), abs(projectId, to));
  followFile(projectId, from, to);
  await settle();
}

const starter = (name: string): Record<string, string> => ({
  "index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${name.replace(/[<&]/g, "")}</title>
    <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <h1>${name.replace(/[<&]/g, "")}</h1>
    <script src="script.js"></script>
  </body>
</html>
`,
  "style.css": `body {
  margin: 0;
  padding: 3rem;
  font-family: system-ui, sans-serif;
}
`,
  "script.js": `console.log("The page is ready");
`,
});

export async function createProject(name: string, kind: "page" | "empty", by?: string) {
  const id = uid();
  const { init } = await import("./git");
  await io().mkdir(rootOf(id));
  await init(id);
  if (kind === "page")
    for (const [path, text] of Object.entries(starter(name)))
      await io().writeFile(abs(id, path), text, "utf8");
  await io().flush();
  useBoss.getState().change(
    "browser",
    `Created the project ${name}`,
    (s) => {
      s.browser.projects.push({ id, name, createdAt: nowIso() });
      s.browser.projectId = id;
    },
    "good",
    by,
  );
  await refresh();
  if (kind === "page") openFile(id, "index.html");
  return id;
}

export async function wipeProject(projectId: string) {
  if (!(await kindOf(projectId, ""))) return;
  await wipe(rootOf(projectId));
  await io().flush();
}

export async function removeProject(projectId: string, name: string, by?: string) {
  await wipeProject(projectId);
  for (const t of useBoss.getState().browser.tabs) if (t.projectId === projectId) closeTab(t.id);
  useBoss.getState().change(
    "browser",
    `Deleted the project ${name}`,
    (s) => {
      s.browser.projects = s.browser.projects.filter((p) => p.id !== projectId);
      if (s.browser.projectId === projectId) s.browser.projectId = s.browser.projects[0]?.id ?? "";
    },
    "warn",
    by,
  );
  await refresh();
}

function save(name: string, data: Uint8Array) {
  const url = URL.createObjectURL(new Blob([data.slice()]));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const downloadFile = async (projectId: string, path: string) =>
  save(path.split("/").at(-1) ?? path, await readBytes(projectId, path));
export const downloadProject = async (projectId: string, name: string) =>
  save(
    `${name.replace(/[^\w -]/g, "") || "project"}.zip`,
    zipSync(Object.fromEntries(await readAll(projectId))),
  );

export async function uploadFiles(projectId: string, files: File[]) {
  for (const f of files) {
    const path = cleanPath(f.webkitRelativePath || f.name);
    await writeFile(projectId, path, new Uint8Array(await f.arrayBuffer()));
  }
}

export type Found = { path: string; line: number; text: string };
export const isText = (data: Uint8Array) => !data.subarray(0, 2000).includes(0);
export async function searchFiles(projectId: string, words: string): Promise<Found[]> {
  const q = words.toLowerCase();
  const out: Found[] = [];
  for (const [path, data] of await readAll(projectId)) {
    if (!isText(data)) continue;
    strFromU8(data)
      .split("\n")
      .forEach((text, i) => {
        if (out.length < 200 && text.toLowerCase().includes(q))
          out.push({ path, line: i + 1, text: text.trim().slice(0, 160) });
      });
  }
  return out;
}

const busy = new Set<string>();
/** Carries out the file changes the Boss approved, once each. */
export async function runJobs(jobs: FileJob[]) {
  for (const job of jobs) {
    if (busy.has(job.id)) continue;
    busy.add(job.id);
    const boss = useBoss.getState();
    try {
      if (job.type === "deleteProject") await removeProject(job.projectId, job.name, "AYRA");
      else {
        await removePath(job.projectId, job.path);
        boss.change("browser", `Deleted ${job.path}`, () => undefined, "warn", "AYRA");
      }
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      boss.change(
        "browser",
        `Could not carry out an approved deletion: ${why}`,
        () => undefined,
        "warn",
        "AYRA",
      );
    }
    boss.quiet((s) => void (s.browser.jobs = s.browser.jobs.filter((j) => j.id !== job.id)));
  }
}

export const bytesOf = strToU8;
export const textOf = strFromU8;
