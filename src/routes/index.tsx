import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { BossShell } from "@/components/boss/shell";

const title = "Boss Panel | Software Vala";
const description =
  "The Boss's command workspace: approvals, people, agents, money, meetings and tasks in one place, with AYRA, the AI CEO.";

export const Route = createFileRoute("/")({
  // v: the open page. On a phone, no v means AYRA fills the screen. split: the page beside it.
  validateSearch: z.object({
    v: z.string().optional().catch(undefined),
    split: z.string().optional().catch(undefined),
  }),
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
  component: BossShell,
});
