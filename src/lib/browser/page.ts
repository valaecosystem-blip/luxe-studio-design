import { textOf } from "./files";

/**
 * Turns a project's files into one page for a sealed frame. The frame has no access to the
 * panel, its records or its storage; it only sends messages back.
 */

export type FrameMessage =
  | { type: "log"; level: "log" | "info" | "warn" | "error" | "result"; text: string }
  | { type: "page"; html: string }
  | { type: "go"; href: string }
  | { type: "loaded" };

const BRIDGE = `(() => {
  const send = (vala) => parent.postMessage({ vala }, "*");
  const show = (v) => {
    if (v instanceof Error) return v.name + ": " + v.message;
    if (v instanceof Element) return v.outerHTML.slice(0, 500);
    if (typeof v === "object" && v !== null) { try { return JSON.stringify(v); } catch { return String(v); } }
    return String(v);
  };
  for (const level of ["log", "info", "warn", "error"]) {
    const real = console[level];
    console[level] = (...a) => { real.apply(console, a); send({ type: "log", level, text: a.map(show).join(" ") }); };
  }
  addEventListener("error", (e) => {
    if (e.message) send({ type: "log", level: "error", text: e.message + (e.lineno ? " (line " + e.lineno + ")" : "") });
  });
  addEventListener("unhandledrejection", (e) => send({ type: "log", level: "error", text: show(e.reason) }));
  for (const name of ["localStorage", "sessionStorage"]) {
    const kept = new Map();
    Object.defineProperty(window, name, { value: {
      getItem: (k) => kept.get(String(k)) ?? null, setItem: (k, v) => void kept.set(String(k), String(v)),
      removeItem: (k) => void kept.delete(String(k)), clear: () => kept.clear(),
      key: (i) => [...kept.keys()][i] ?? null, get length() { return kept.size; } } });
  }
  addEventListener("message", (e) => {
    if (e.source !== parent || !e.data) return;
    if (e.data.look) send({ type: "page", html: document.documentElement.outerHTML });
    if (typeof e.data.run !== "string") return;
    try {
      Promise.resolve((0, eval)(e.data.run)).then(
        (v) => send({ type: "log", level: "result", text: show(v) }),
        (x) => send({ type: "log", level: "error", text: show(x) }));
    } catch (x) { send({ type: "log", level: "error", text: show(x) }); }
  });
  addEventListener("click", (e) => {
    const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    const href = a && a.getAttribute("href");
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) return;
    if (/^(https?:)?\\/\\//i.test(href)) { a.target = "_blank"; a.rel = "noopener"; return; }
    e.preventDefault(); send({ type: "go", href });
  });
  addEventListener("load", () => send({ type: "loaded" }));
})();`;

const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  css: "text/css",
  js: "text/javascript",
  mjs: "text/javascript",
  json: "application/json",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
};

function dataUrl(path: string, data: Uint8Array) {
  let raw = "";
  for (let i = 0; i < data.length; i += 8192)
    raw += String.fromCharCode(...data.subarray(i, i + 8192));
  const type = TYPES[path.split(".").at(-1)?.toLowerCase() ?? ""] ?? "application/octet-stream";
  return `data:${type};base64,${btoa(raw)}`;
}

/** Resolves a link written inside `from` to a project path, or null when it leaves the project. */
export function resolveLink(from: string, link: string) {
  if (!link || /^([a-z][a-z\d+.-]*:|\/\/|#)/i.test(link)) return null;
  const clean = decodeURIComponent(link.replace(/[?#].*$/, ""));
  const parts = clean.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const p of clean.split("/")) {
    if (!p || p === ".") continue;
    if (p === "..") parts.pop();
    else parts.push(p);
  }
  return parts.join("/");
}

const NAME = "project/";
const isScript = (p: string) => /\.m?js$/.test(p);
const linkModules = (path: string, code: string) =>
  code.replace(
    /(\bfrom\s*|\bimport\s*\(?\s*)(["'])(\.{0,2}\/[^"']+)\2/g,
    (_all, start: string, q: string, link: string) =>
      `${start}${q}${NAME}${resolveLink(path, link) ?? link}${q}`,
  );

export function buildPage(files: Map<string, Uint8Array>, entry: string): string {
  const page = files.get(entry);
  const doc = new DOMParser().parseFromString(page ? textOf(page) : "", "text/html");
  const css = (path: string, code: string) =>
    code.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (all: string, _q: string, link: string) => {
      const p = resolveLink(path, link);
      const data = p ? files.get(p) : undefined;
      return p && data ? `url("${dataUrl(p, data)}")` : all;
    });

  for (const link of doc.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][href]')) {
    const p = resolveLink(entry, link.getAttribute("href") ?? "");
    const data = p ? files.get(p) : undefined;
    if (!p || !data) continue;
    const style = doc.createElement("style");
    style.textContent = css(p, textOf(data)).replace(/<\/style/gi, "<\\/style");
    link.replaceWith(style);
  }
  for (const style of doc.querySelectorAll("style"))
    style.textContent = css(entry, style.textContent ?? "");
  for (const script of doc.querySelectorAll("script")) {
    const isModule = script.getAttribute("type") === "module";
    const src = script.getAttribute("src");
    const p = src ? resolveLink(entry, src) : entry;
    const data = src && p ? files.get(p) : undefined;
    if (src && !data) continue;
    let code = data ? textOf(data) : (script.textContent ?? "");
    if (isModule) code = linkModules(p ?? entry, code);
    script.removeAttribute("src");
    script.textContent = code.replace(/<\/script/gi, "<\\/script");
  }
  for (const el of doc.querySelectorAll("img[src], source[src], video[src], audio[src]")) {
    const p = resolveLink(entry, el.getAttribute("src") ?? "");
    const data = p ? files.get(p) : undefined;
    if (p && data) el.setAttribute("src", dataUrl(p, data));
  }

  const bridge = doc.createElement("script");
  bridge.textContent = BRIDGE;
  const map = doc.createElement("script");
  map.setAttribute("type", "importmap");
  const imports: Record<string, string> = {};
  for (const [path, data] of files)
    if (isScript(path))
      imports[NAME + path] = dataUrl(
        path,
        new TextEncoder().encode(linkModules(path, textOf(data))),
      );
  map.textContent = JSON.stringify({ imports });
  doc.head.prepend(bridge, map);
  return `<!doctype html>\n${doc.documentElement.outerHTML}`;
}

export function readFrameMessage(e: MessageEvent, frame: HTMLIFrameElement | null) {
  if (!frame || e.source !== frame.contentWindow) return null;
  const data = e.data as { vala?: FrameMessage } | null;
  return data && typeof data === "object" && data.vala ? data.vala : null;
}

/** Runs one script in a hidden sealed frame and passes on what it prints. */
export function runScript(
  files: Map<string, Uint8Array>,
  path: string,
  print: (text: string, bad: boolean) => void,
): Promise<void> {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.hidden = true;
    let quiet = 0;
    const end = () => {
      window.clearTimeout(quiet);
      window.clearTimeout(limit);
      window.removeEventListener("message", hear);
      frame.remove();
      resolve();
    };
    const wait = () => {
      window.clearTimeout(quiet);
      quiet = window.setTimeout(end, 500);
    };
    const hear = (e: MessageEvent) => {
      const m = readFrameMessage(e, frame);
      if (!m) return;
      if (m.type === "log") print(m.text, m.level === "error");
      wait();
    };
    const limit = window.setTimeout(() => {
      print("Stopped after 10 seconds.", true);
      end();
    }, 10_000);
    window.addEventListener("message", hear);
    const host = new Map(files);
    const page = `${path.includes("/") ? `${path.slice(0, path.lastIndexOf("/"))}/` : ""}__run__.html`;
    host.set(
      page,
      new TextEncoder().encode(
        `<script type="module" src="${encodeURIComponent(path.split("/").at(-1) ?? path)}"></script>`,
      ),
    );
    frame.srcdoc = buildPage(host, page);
    document.body.append(frame);
  });
}
