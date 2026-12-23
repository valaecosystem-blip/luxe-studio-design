import {
  cleanPath,
  createFolder,
  kindOf,
  listFiles,
  movePath,
  readAll,
  readBytes,
  readText,
  removePath,
  searchFiles,
  writeFile,
} from "./files";
import { branches, changes, commit, diffOf, history, switchBranch } from "./git";
import { runScript } from "./page";
import { openFile, openPreview } from "./workspace";

export type Print = (text: string, tone?: "bad" | "good") => void;
type Ctx = { projectId: string; cwd: string; setCwd: (c: string) => void; print: Print };

export function tokens(line: string) {
  return [...line.matchAll(/"([^"]*)"|'([^']*)'|(&&|>>|>)|([^\s>&"']+)/g)].map((m) => ({
    text: m[1] ?? m[2] ?? m[3] ?? m[4] ?? "",
    op: m[3] !== undefined,
  }));
}

const HELP = `ls, cd, pwd, find        look around
cat, grep                read files
touch, mkdir, echo > f   make files
cp, mv, rm               copy, move, delete
open <file>              open in the editor
node <file.js>           run a script
preview                  open the page
git status | add | commit -m "..." | log | diff | branch | switch
clear                    empty this screen
Servers and installs (npm, python, cargo) need a connected machine.`;

/** Runs one line against the project's own files. */
export async function execute(line: string, ctx: Ctx) {
  let part: string[] = [];
  let out: { path: string; add: boolean } | null = null;
  const all = tokens(line);
  for (let i = 0; i <= all.length; i++) {
    const t = all[i];
    if (t && !t.op) {
      part.push(t.text);
      continue;
    }
    if (t && t.text !== "&&") {
      const target = all[++i];
      if (!target) throw new Error("Say which file to write to after >");
      out = { path: target.text, add: t.text === ">>" };
      continue;
    }
    if (part.length) await one(part, out, ctx);
    part = [];
    out = null;
  }
}

async function one(args: string[], out: { path: string; add: boolean } | null, ctx: Ctx) {
  const { projectId: id } = ctx;
  const at = (p = "") => cleanPath(p, ctx.cwd);
  let printed = "";
  const print: Print = out
    ? (t) => {
        printed += `${t}\n`;
      }
    : ctx.print;
  const [cmd = "", ...rest] = args;
  const names = rest.filter((a) => !a.startsWith("-"));
  const need = (n: number, how: string) => {
    if (names.length < n) throw new Error(`Use it like this: ${how}`);
  };
  switch (cmd) {
    case "help":
      print(HELP);
      break;
    case "pwd":
      print(`/${ctx.cwd}`);
      break;
    case "ls": {
      const dir = at(names[0]);
      const kind = await kindOf(id, dir);
      if (!kind) throw new Error(`"${names[0]}" doesn't exist.`);
      if (kind === "file") print(dir);
      else {
        const list = (await listFiles(id, dir)).filter(
          (e) => !e.path.slice(dir ? dir.length + 1 : 0).includes("/"),
        );
        if (list.length)
          print(list.map((e) => `${e.path.split("/").at(-1)}${e.dir ? "/" : ""}`).join("  "));
      }
      break;
    }
    case "cd": {
      const dir = at(names[0] ?? "/");
      if ((await kindOf(id, dir)) !== "dir") throw new Error(`"${names[0]}" isn't a folder.`);
      ctx.cwd = dir;
      ctx.setCwd(dir);
      break;
    }
    case "find":
      print((await listFiles(id, at(names[0]))).map((e) => e.path).join("\n"));
      break;
    case "cat":
      need(1, "cat file.txt");
      for (const n of names) {
        if ((await kindOf(id, at(n))) !== "file") throw new Error(`"${n}" isn't a file.`);
        print((await readText(id, at(n))).replace(/\n$/, ""));
      }
      break;
    case "grep": {
      need(1, "grep word");
      const hits = await searchFiles(id, names[0] ?? "");
      print(hits.map((h) => `${h.path}:${h.line}  ${h.text}`).join("\n") || "Nothing found.");
      break;
    }
    case "touch":
      need(1, "touch file.txt");
      for (const n of names) if (!(await kindOf(id, at(n)))) await writeFile(id, at(n), "");
      break;
    case "mkdir":
      need(1, "mkdir folder");
      for (const n of names) await createFolder(id, at(n));
      break;
    case "echo":
      print(rest.join(" "));
      break;
    case "cp": {
      need(2, "cp from.txt to.txt");
      const to = at(names[1]);
      const from = at(names[0]);
      if ((await kindOf(id, from)) !== "file") throw new Error(`"${names[0]}" isn't a file.`);
      const into = (await kindOf(id, to)) === "dir" ? `${to}/${from.split("/").at(-1)}` : to;
      await writeFile(id, cleanPath(into), await readBytes(id, from));
      break;
    }
    case "mv": {
      need(2, "mv from.txt to.txt");
      const from = at(names[0]);
      const to = at(names[1]);
      const into = (await kindOf(id, to)) === "dir" ? `${to}/${from.split("/").at(-1)}` : to;
      await movePath(id, from, cleanPath(into));
      break;
    }
    case "rm":
      need(1, "rm file.txt");
      for (const n of names) {
        if ((await kindOf(id, at(n))) === "dir" && !rest.some((a) => /^-\w*r/.test(a)))
          throw new Error(`"${n}" is a folder. Use rm -r ${n}`);
        await removePath(id, at(n));
      }
      break;
    case "open":
      need(1, "open index.html");
      if ((await kindOf(id, at(names[0]))) !== "file")
        throw new Error(`"${names[0]}" isn't a file.`);
      openFile(id, at(names[0]));
      break;
    case "preview":
      openPreview(id);
      break;
    case "node":
    case "run": {
      need(1, "node script.js");
      const path = at(names[0]);
      if ((await kindOf(id, path)) !== "file") throw new Error(`"${names[0]}" isn't a file.`);
      if (!/\.m?js$/.test(path)) throw new Error("Only .js files can run here.");
      await runScript(await readAll(id), path, (t, bad) => print(t, bad ? "bad" : undefined));
      break;
    }
    case "git":
      await gitCommand(id, rest, print);
      break;
    default:
      throw new Error(
        /^(npm|npx|bun|yarn|pnpm|python3?|pip|cargo|rustc|docker|ssh)$/.test(cmd)
          ? `${cmd} needs a real machine, and none is connected.`
          : `There is no command called ${cmd}. Type help to see them all.`,
      );
  }
  if (out) {
    const path = at(out.path);
    const before = out.add && (await kindOf(id, path)) === "file" ? await readText(id, path) : "";
    await writeFile(id, path, before + printed);
  }
}

async function gitCommand(id: string, [sub = "", ...rest]: string[], print: Print) {
  switch (sub) {
    case "status": {
      const { current } = await branches(id);
      const list = await changes(id);
      print(`On branch ${current}`);
      print(
        list.length ? list.map((c) => `  ${c.kind}: ${c.path}`).join("\n") : "Nothing to save.",
      );
      return;
    }
    case "add":
      print("Every change is included when you commit.");
      return;
    case "commit": {
      const m = rest.findIndex((a) => /^-\w*m$/.test(a));
      const message = m >= 0 ? rest[m + 1] : undefined;
      if (!message) throw new Error('Use it like this: git commit -m "What changed"');
      const { oid, count } = await commit(id, message);
      print(`${oid.slice(0, 7)} ${message} (${count} changed)`, "good");
      return;
    }
    case "log": {
      const list = await history(id);
      print(
        list.map((v) => `${v.oid.slice(0, 7)}  ${v.message}  (${v.by})`).join("\n") ||
          "No versions yet.",
      );
      return;
    }
    case "diff": {
      const list = rest[0] ? [{ path: cleanPath(rest[0]) }] : await changes(id);
      for (const c of list) print(await diffOf(id, c.path));
      return;
    }
    case "branch":
      if (rest[0]) {
        await switchBranch(id, rest[0], true);
        print(`Made ${rest[0]} and switched to it.`, "good");
      } else {
        const b = await branches(id);
        print(b.list.map((x) => `${x === b.current ? "*" : " "} ${x}`).join("\n"));
      }
      return;
    case "switch":
    case "checkout":
      if (!rest[0]) throw new Error("Use it like this: git switch main");
      await switchBranch(id, rest[0]);
      print(`Switched to ${rest[0]}.`, "good");
      return;
    case "push":
    case "pull":
    case "clone":
      throw new Error("No online Git account is connected, so versions stay in this browser.");
    default:
      throw new Error("Try git status, commit, log, diff, branch or switch.");
  }
}
