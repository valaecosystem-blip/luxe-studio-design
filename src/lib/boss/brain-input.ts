import { z } from "zod";

/** What one question to the AI brain may carry. */
export const askInput = z.object({
  agent: z.enum(["cloud", "claude", "codex"]),
  who: z.string().max(80),
  facts: z.string().max(6000),
  notes: z.array(z.string().max(4000)).max(60),
  turns: z
    .array(z.object({ who: z.enum(["boss", "ayra"]), text: z.string().max(12_000) }))
    .min(1)
    .max(20),
  files: z
    .array(
      z.object({
        name: z.string().max(200),
        kind: z.enum(["image", "pdf", "text"]),
        data: z.string().max(7_000_000),
      }),
    )
    .max(4),
});
export type Ask = z.infer<typeof askInput>;
export type SentFile = Ask["files"][number];
