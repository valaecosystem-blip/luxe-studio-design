import { uid } from "@/lib/boss/fmt";
import { useBoss } from "@/lib/boss/store";
import type { State } from "@/lib/boss/types";

import { hostOf, searchFor, toUrl } from "./address";
import { openFile, openPreview, openWeb } from "./workspace";

/** The sentences AYRA understands about websites, files and projects. */
export type WorkIntent =
  | { type: "site"; url: string }
  | { type: "browser" }
  | { type: "openFile"; path: string }
  | { type: "createFile"; path: string }
  | { type: "deleteFile"; path: string }
  | { type: "newProject"; name: string }
  | { type: "deleteProject"; name: string }
  | { type: "preview" }
  | { type: "saveVersion"; message: string };

const FILE = String.raw`((?:[\w@.-]+/)*[\w@.-]+\.(?:html?|css|m?js|ts|json|md|txt|svg|rs))`;

export function parseWork(input: string): WorkIntent | null {
  const text = input
    .trim()
    .replace(/^(?:hey |hi |ok )?ayra[,\s]+/i, "")
    .replace(/^please\s+/i, "")
    .replace(/[.!]+$/, "");
  const is = (body: string) => text.match(new RegExp(`^${body}$`, "i"));
  let m: RegExpMatchArray | null;
  if (
    (m = is(
      `(?:create|make|add|new)\\s+(?:an?\\s+)?(?:new\\s+)?(?:file\\s+)?(?:called\\s+)?${FILE}`,
    ))
  )
    return { type: "createFile", path: m[1] ?? "" };
  if ((m = is(`(?:delete|remove)\\s+(?:the\\s+)?(?:file\\s+)?${FILE}`)))
    return { type: "deleteFile", path: m[1] ?? "" };
  if ((m = is(`(?:open|edit|show)\\s+(?:the\\s+)?(?:file\\s+)?${FILE}`)))
    return { type: "openFile", path: m[1] ?? "" };
  if (
    (m = is(
      String.raw`(?:create|make|start|new)\s+(?:an?\s+)?(?:new\s+)?project(?:\s+(?:called|named))?\s+(.+)`,
    ))
  )
    return { type: "newProject", name: (m[1] ?? "").trim() };
  if ((m = is(String.raw`(?:delete|remove)\s+(?:the\s+)?project\s+(.+)`)))
    return { type: "deleteProject", name: (m[1] ?? "").trim() };
  if (is(String.raw`(?:open|show|run|start)\s+(?:the\s+|my\s+)?(?:preview|page|project)`))
    return { type: "preview" };
  if (
    (m = is(
      String.raw`(?:save|commit)(?:\s+(?:a|the|this))?(?:\s+new)?(?:\s+version)?(?:\s*:\s*|\s+(?:called|named|as|with message)\s+|\s+)(.+)`,
    ))
  )
    return /^(?:version)$/i.test(m[1] ?? "")
      ? { type: "saveVersion", message: "" }
      : { type: "saveVersion", message: (m[1] ?? "").trim() };
  if (
    (m = is(String.raw`(?:search|google|look up)\s+(?:the\s+(?:web|internet)\s+)?(?:for\s+)?(.+)`))
  )
    return { type: "site", url: searchFor((m[1] ?? "").trim()) };
  if (
    is(
      String.raw`(?:open|show|go to)\s+(?:the\s+)?(?:agent\s+)?(?:browser|code editor|editor|workspace)`,
    )
  )
    return { type: "browser" };
  if (
    (m = is(
      String.raw`(?:(?:open|visit|browse|go to|show)\s+)(?:the\s+)?(?:website\s+|site\s+)?((?:https?://)?[\w-]+(?:\.[\w-]+)+(?:[/?#]\S*)?)`,
    ))
  )
    return { type: "site", url: toUrl(m[1] ?? "") ?? "" };
  return null;
}

/** Why this may not happen, following the switches and permissions the Boss set. */
export function workBlocker(
  s: Pick<State, "power" | "browser" | "agents" | "keys" | "keyOn">,
  who: string,
  tool: "Browser" | "Code",
  url?: string,
): string | null {
  if (!s.power.system) return "The system is off. Turn it on in Power Control first.";
  if (!s.browser.on) return "The Agent Browser is switched off in Power Control.";
  const agent = s.agents.find((a) => a.id === who);
  if (!agent) return null;
  if (!agent.on) return `${agent.name} is off. Turn ${agent.name} on first.`;
  if (!agent.tools[tool])
    return `${agent.name} isn't allowed to use ${tool === "Code" ? "code" : "the browser"}. You can allow it under Agents, Tools.`;
  const key = url && s.keys.find((k) => hostOf(k.url) === hostOf(url));
  if (key && !(s.keyOn && key.access.includes(who)))
    return `${agent.name} has no access to ${key.label}. You can give it in KEY.`;
  return null;
}

type Reply = { reply: string; view?: string };

export async function doWork(intent: WorkIntent, who: string): Promise<Reply> {
  const s = useBoss.getState();
  const b = s.browser;
  if (intent.type === "browser") return { reply: "Here it is.", view: "browser" };
  const isSite = intent.type === "site";
  const no = workBlocker(s, who, isSite ? "Browser" : "Code", isSite ? intent.url : undefined);
  if (no) return { reply: no };
  if (intent.type === "site") {
    openWeb(intent.url, "AYRA");
    return { reply: `Opening ${hostOf(intent.url)}.`, view: "browser" };
  }
  const files = await import("./files");
  if (intent.type === "newProject") {
    await files.createProject(intent.name, "page", "AYRA");
    return { reply: `${intent.name} is ready, with a first page to edit.`, view: "browser" };
  }
  if (intent.type === "deleteProject") {
    const p = b.projects.find((x) => x.name.toLowerCase() === intent.name.toLowerCase());
    if (!p) return { reply: `I can't find a project called ${intent.name}.` };
    s.request({
      title: `Delete the project ${p.name}`,
      kind: "critical",
      from: "AYRA",
      detail: "Removes all its files and saved versions for good.",
      effect: {
        type: "fileJob",
        job: { id: uid(), type: "deleteProject", projectId: p.id, name: p.name },
      },
    });
    return {
      reply: `Deleting needs your approval. ${p.name} is waiting for you.`,
      view: "approvals/pending",
    };
  }
  const project = b.projects.find((p) => p.id === b.projectId);
  if (!project)
    return {
      reply: 'There is no project open yet. Try: "create project My shop".',
      view: "browser",
    };
  try {
    switch (intent.type) {
      case "openFile":
        if ((await files.kindOf(project.id, intent.path)) !== "file")
          return { reply: `${project.name} has no file called ${intent.path}.` };
        openFile(project.id, intent.path);
        return { reply: "Here it is.", view: "browser" };
      case "createFile":
        await files.createFile(project.id, intent.path);
        s.change("browser", `Created ${intent.path}`, () => undefined, "info", "AYRA");
        openFile(project.id, intent.path);
        return { reply: `${intent.path} is created and open.`, view: "browser" };
      case "deleteFile":
        if (!(await files.kindOf(project.id, intent.path)))
          return { reply: `${project.name} has no file called ${intent.path}.` };
        s.request({
          title: `Delete ${intent.path} from ${project.name}`,
          kind: "critical",
          from: "AYRA",
          detail: "The file goes away. Versions you saved earlier still hold it.",
          effect: {
            type: "fileJob",
            job: { id: uid(), type: "deleteFile", projectId: project.id, path: intent.path },
          },
        });
        return {
          reply: `Deleting needs your approval. ${intent.path} is waiting for you.`,
          view: "approvals/pending",
        };
      case "preview":
        openPreview(project.id);
        return { reply: `This is ${project.name}.`, view: "browser" };
      case "saveVersion": {
        const { commit } = await import("./git");
        const { count } = await commit(project.id, intent.message || "Saved version", "AYRA");
        return { reply: `Saved. ${count === 1 ? "1 file" : `${count} files`} changed.` };
      }
    }
  } catch (e) {
    return { reply: e instanceof Error ? e.message : "That didn't work." };
  }
}
