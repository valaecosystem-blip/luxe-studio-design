import { Buffer } from "buffer/";
import { createTwoFilesPatch } from "diff";
import git from "isomorphic-git";

import { useBoss } from "@/lib/boss/store";

import { getDisk, isText, kindOf, readBytes, refresh, rootOf, textOf } from "./files";

/** Real Git repositories, kept in this browser. */

// isomorphic-git expects Node's Buffer to exist.
const g = globalThis as unknown as Record<string, unknown>;
g["Buffer"] ??= Buffer;

const at = (projectId: string) => ({ fs: getDisk(), dir: rootOf(projectId) });
const settle = async () => {
  await getDisk().promises.flush();
  await refresh();
};

export const init = (projectId: string) => git.init({ ...at(projectId), defaultBranch: "main" });

export type Change = { path: string; kind: "new" | "changed" | "deleted" };
export async function changes(projectId: string): Promise<Change[]> {
  const rows = await git.statusMatrix(at(projectId));
  return rows.flatMap(([path, head, work]): Change[] => {
    if (work === 0) return head === 1 ? [{ path, kind: "deleted" }] : [];
    if (head === 0) return [{ path, kind: "new" }];
    return work === 2 ? [{ path, kind: "changed" }] : [];
  });
}

export async function commit(projectId: string, message: string, by?: string) {
  const list = await changes(projectId);
  if (!list.length) throw new Error("Nothing has changed since the last version.");
  for (const c of list) {
    if (c.kind === "deleted") await git.remove({ ...at(projectId), filepath: c.path });
    else await git.add({ ...at(projectId), filepath: c.path });
  }
  const name = by ?? useBoss.getState().bossName;
  const oid = await git.commit({
    ...at(projectId),
    message,
    author: { name, email: `${name.toLowerCase().replace(/\W+/g, "-") || "boss"}@localhost` },
  });
  await settle();
  useBoss
    .getState()
    .change("browser", `Saved the version "${message}"`, () => undefined, "good", by);
  return { oid, count: list.length };
}

export type Version = { oid: string; message: string; by: string; at: string };
export async function history(projectId: string): Promise<Version[]> {
  try {
    const log = await git.log({ ...at(projectId), depth: 100 });
    return log.map((c) => ({
      oid: c.oid,
      message: c.commit.message.trim(),
      by: c.commit.author.name,
      at: new Date(c.commit.author.timestamp * 1000).toISOString(),
    }));
  } catch {
    // A project without a first version has no history to read.
    return [];
  }
}

/** What changed in a file since the last version, as a normal patch. */
export async function diffOf(projectId: string, path: string) {
  let before = "";
  try {
    const oid = await git.resolveRef({ ...at(projectId), ref: "HEAD" });
    const { blob } = await git.readBlob({ ...at(projectId), oid, filepath: path });
    if (!isText(blob)) return "This file isn't text, so its changes can't be shown.";
    before = textOf(blob);
  } catch {
    before = "";
  }
  let after = "";
  if ((await kindOf(projectId, path)) === "file") {
    const data = await readBytes(projectId, path);
    if (!isText(data)) return "This file isn't text, so its changes can't be shown.";
    after = textOf(data);
  }
  return createTwoFilesPatch(path, path, before, after, "before", "now", { context: 2 })
    .split("\n")
    .slice(1)
    .join("\n");
}

export async function undoFile(projectId: string, path: string) {
  await git.checkout({ ...at(projectId), filepaths: [path], force: true });
  await settle();
}

/** Brings back the files of an older version. It shows as a change until it is saved. */
export async function bringBack(projectId: string, v: Pick<Version, "oid" | "message">) {
  await git.checkout({ ...at(projectId), ref: v.oid, noUpdateHead: true, force: true });
  await settle();
  useBoss
    .getState()
    .change("browser", `Brought back the version "${v.message}"`, () => undefined, "warn");
}

export async function branches(projectId: string) {
  const list = await git.listBranches(at(projectId));
  const current = (await git.currentBranch(at(projectId))) ?? "";
  return { list: list.length ? list : [current || "main"], current: current || "main" };
}
export async function switchBranch(projectId: string, name: string, create = false) {
  if ((await changes(projectId)).length)
    throw new Error("Save a version first, so your changes aren't lost.");
  if (create) await git.branch({ ...at(projectId), ref: name });
  await git.checkout({ ...at(projectId), ref: name });
  await settle();
}
