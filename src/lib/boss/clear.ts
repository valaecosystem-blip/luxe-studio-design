import { forgetPassword } from "./brain.functions";
import { useLink } from "./link";
import { useBoss } from "./store";

/** Empties the panel for good: records, project files and the passwords in the vault. */
export async function clearEverything() {
  const s = useBoss.getState();
  const locked = s.keys.filter((k) => k.saved);
  if (locked.length && useLink.getState().state !== "boss")
    throw new Error("Log in under Key first, so your saved passwords are deleted too.");
  for (const k of locked) await forgetPassword({ data: { id: k.id } });
  const files = await import("@/lib/browser/files");
  for (const p of s.browser.projects) await files.wipeProject(p.id);
  s.reset();
  await files.refresh();
}
