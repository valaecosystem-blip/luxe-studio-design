import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { z } from "zod";

import { Boot, Frame } from "@/components/boss/shell";

const title = "Agent Browser | Software Vala";
const description =
  "Browse websites, write code and preview your projects in one workspace, with AYRA beside you.";

// The editor, files and Git only work in a browser, and Frame waits until it runs in one.
const BrowserShell = lazy(() => import("@/components/browser/shell"));

export const Route = createFileRoute("/browser")({
  // w: what fills the screen on a phone (work, tools or terminal). Without it, AYRA does.
  validateSearch: z.object({ w: z.string().optional().catch(undefined) }),
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AgentBrowser,
});

function AgentBrowser() {
  return (
    <Frame>
      <Suspense fallback={<Boot />}>
        <BrowserShell />
      </Suspense>
    </Frame>
  );
}
