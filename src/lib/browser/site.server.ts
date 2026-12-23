export type Block = { kind: "h" | "p" | "li"; text: string };
export type Site =
  | {
      ok: true;
      url: string;
      title: string;
      icon: string;
      /** Whether the site lets other apps show it inside a frame. */
      frame: boolean;
      blocks: Block[];
    }
  | { ok: false; reason: string };

/** Only public web addresses. Names and numbers that point inside a network are refused. */
export function isPublic(url: URL) {
  const h = url.hostname.toLowerCase();
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.port || url.username || url.password) return false;
  if (h.startsWith("[") || /^[\d.]+$/.test(h) || /^0x/.test(h)) return false;
  return h.includes(".") && !/\.(local|localhost|internal|lan|home|corp|arpa)$/.test(h);
}

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "\u2014",
  ndash: "\u2013",
  rsquo: "\u2019",
  lsquo: "\u2018",
  ldquo: "\u201c",
  rdquo: "\u201d",
  hellip: "\u2026",
};
const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x?[\da-f]+|\w+);/gi, (all, code: string) => {
      if (!code.startsWith("#")) return NAMED[code.toLowerCase()] ?? all;
      const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    })
    .replace(/\s+/g, " ")
    .trim();

/** The words of a page, without its menus, scripts and pictures. */
export function readBlocks(html: string): Block[] {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|nav|footer|svg|noscript|form|template)\b[\s\S]*?<\/\1>/gi, "");
  const out: Block[] = [];
  let size = 0;
  for (const m of body.matchAll(/<(h[1-4]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const text = plain(m[2] ?? "").slice(0, 2000);
    const tag = (m[1] ?? "p").toLowerCase();
    if (text.length < (tag.startsWith("h") ? 2 : 25)) continue;
    size += text.length;
    if (size > 60_000 || out.length >= 400) break;
    out.push({ kind: tag.startsWith("h") ? "h" : tag === "li" ? "li" : "p", text });
  }
  return out;
}

export function allowsFrame(headers: Headers) {
  const ancestors = headers.get("content-security-policy")?.match(/frame-ancestors([^;,]*)/i)?.[1];
  if (ancestors !== undefined) return /(^|\s)(\*|https:)(\s|$)/i.test(ancestors);
  return !/deny|sameorigin/i.test(headers.get("x-frame-options") ?? "");
}

async function readSome(res: Response, limit: number) {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  while (text.length < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => undefined);
  return text;
}

export async function lookAt(address: string, withText: boolean): Promise<Site> {
  let url = new URL(address);
  const signal = AbortSignal.timeout(9000);
  try {
    for (let hop = 0; hop < 6; hop++) {
      if (!isPublic(url)) return { ok: false, reason: "Only public websites can be opened." };
      const res = await fetch(url, {
        redirect: "manual",
        signal,
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; SoftwareValaBrowser/1.0)",
          accept: "text/html,*/*;q=0.8",
          "accept-language": "en",
        },
      });
      const next = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && next) {
        await res.body?.cancel();
        url = new URL(next, url);
        continue;
      }
      const isPage = /html/i.test(res.headers.get("content-type") ?? "");
      const html = isPage ? await readSome(res, withText ? 1_500_000 : 200_000) : "";
      if (!isPage) await res.body?.cancel();
      const icon = [...html.matchAll(/<link\b[^>]*>/gi)]
        .map((m) => m[0])
        .find((l) => /rel=["']?[^"'>]*\bicon\b/i.test(l))
        ?.match(/href=["']?([^"'\s>]+)/i)?.[1];
      return {
        ok: true,
        url: url.href,
        title: plain(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").slice(0, 200),
        icon: new URL(icon ? plain(icon) : "/favicon.ico", url).href.slice(0, 2000),
        frame: allowsFrame(res.headers),
        blocks: withText ? readBlocks(html) : [],
      };
    }
    return { ok: false, reason: "This website keeps sending visitors in a circle." };
  } catch (e) {
    console.error("Could not reach a website", url.hostname, e);
    return { ok: false, reason: "This website didn't answer. Check the address and try again." };
  }
}
