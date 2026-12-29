import type { Session } from "@supabase/supabase-js";
import { create } from "zustand";

import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";

import { sitDown } from "./brain.functions";
import { useBoss } from "./store";

type Link = {
  /** out: nobody signed in. boss: this panel's owner. other: someone else's account. */
  state: "out" | "boss" | "other";
  email: string;
  via: string[];
  problem: string;
};

/** The Boss's own login. It unlocks the AI brain and the saved passwords. */
export const useLink = create<Link>()(() => ({ state: "out", email: "", via: [], problem: "" }));

/** Whether an AI brain can answer right now, so screens never claim more or less. */
export function useBrainReady() {
  const boss = useLink((s) => s.state === "boss");
  return useBoss((s) => s.brain !== "local") && boss;
}

let started = false;
let userId = "";

async function settle(session: Session | null) {
  if (!session) {
    userId = "";
    useLink.setState({ state: "out", email: "", via: [] });
    return;
  }
  if (session.user.id === userId && useLink.getState().state === "boss") return;
  userId = session.user.id;
  const meta = session.user.app_metadata;
  const list: unknown = meta["providers"];
  const via = Array.isArray(list) ? list.map(String) : [String(meta.provider ?? "")];
  try {
    const { boss } = await sitDown();
    useLink.setState({
      state: boss ? "boss" : "other",
      email: session.user.email ?? "",
      via,
      problem: boss ? "" : "This panel belongs to another account. Sign out and use that one.",
    });
  } catch {
    userId = "";
    useLink.setState({ problem: "I couldn't check your login. Please try again." });
  }
}

export function startLink() {
  if (started) return;
  started = true;
  supabase.auth.onAuthStateChange((event, session) => {
    // The auth client holds a lock while this runs, so the check waits a tick.
    if (event !== "TOKEN_REFRESHED") window.setTimeout(() => void settle(session), 0);
  });
}

export async function signIn(provider: "google" | "lovable") {
  useLink.setState({ problem: "" });
  const r = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
  if (r.error) {
    useLink.setState({ problem: "The login didn't finish. Please try again." });
    return;
  }
  if (r.redirected) return;
  useBoss.getState().change("roles", "Connected your login to AYRA", () => undefined, "good");
}

export async function signOut() {
  await supabase.auth.signOut();
  useBoss.getState().change("roles", "Disconnected your login from AYRA", () => undefined);
}
