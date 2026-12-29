import { useNavigate, useRouter } from "@tanstack/react-router";
import { createContext, useCallback, useContext } from "react";
import { create } from "zustand";

import { readView } from "./modules";
import { tellAyra } from "./run";
import { useBoss } from "./store";

/** Whether search is open. Ctrl+K and the phone's Search button share it. */
export const useFind = create<{ open: boolean }>()(() => ({ open: false }));

/** Which half of the split workspace a view sits in, so its links stay in that half. */
export const PaneContext = createContext<"main" | "split">("main");

export function useGo() {
  const pane = useContext(PaneContext);
  const navigate = useNavigate({ from: "/" });
  const router = useRouter();
  return useCallback(
    (to: string) => {
      if (to === "browser") {
        void navigate({ to: "/browser", search: { w: "work" } });
        return;
      }
      const { view } = readView(to);
      if (pane === "split") {
        void navigate({ to: ".", search: (prev) => ({ ...prev, split: view }) });
        return;
      }
      useBoss.getState().quiet((s) => {
        const id = view.split("/")[0];
        const at = s.tabs.findIndex((t) => t.split("/")[0] === id);
        if (at === -1) s.tabs.push(view);
        else s.tabs[at] = view;
      });
      if (router.state.location.pathname === "/")
        void navigate({ to: ".", search: (prev) => ({ ...prev, v: view }) });
      else void navigate({ to: "/", search: { v: view } });
    },
    [navigate, pane, router],
  );
}

/** Gives AYRA an instruction from anywhere, and makes sure the Boss can see her answer. */
export function useTell() {
  const go = useGo();
  const navigate = useNavigate({ from: "/" });
  return useCallback(
    (text: string) => {
      if (window.innerWidth < 900) {
        void navigate({ to: ".", search: {} });
        tellAyra(text);
        return;
      }
      useBoss.getState().quiet((s) => {
        s.prefs.ayraOpen = true;
      });
      tellAyra(text, go);
    },
    [go, navigate],
  );
}
