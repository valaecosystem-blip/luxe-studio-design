export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

export const searchFor = (words: string) =>
  `https://www.bing.com/search?q=${encodeURIComponent(words)}`;

/** Reads what was typed in the address bar: a web address, or words to search for. */
export function toUrl(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  const full = /^https?:\/\//i.test(t)
    ? t
    : /^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/.test(t)
      ? `https://${t}`
      : null;
  if (!full) return searchFor(t);
  try {
    return new URL(full).href;
  } catch {
    return searchFor(t);
  }
}
