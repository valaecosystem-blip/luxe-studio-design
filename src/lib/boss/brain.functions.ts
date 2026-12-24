import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { askInput } from "./brain-input";
import { dropSecret, mustBeBoss, readSecret, saveSecret, takeSeat, think } from "./brain.server";

const loginId = z.string().min(1).max(60);

/** Tells a signed-in visitor whether this panel is theirs. */
export const sitDown = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ({ boss: await takeSeat(context.userId) }));

export const keepPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: loginId, password: z.string().min(1).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    await mustBeBoss(context.userId);
    await saveSecret(context.userId, data.id, data.password);
    return { ok: true };
  });

export const showPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: loginId }).parse(d))
  .handler(async ({ data, context }) => {
    await mustBeBoss(context.userId);
    return { password: await readSecret(context.userId, data.id) };
  });

export const forgetPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: loginId }).parse(d))
  .handler(async ({ data, context }) => {
    await mustBeBoss(context.userId);
    await dropSecret(context.userId, data.id);
    return { ok: true };
  });

export const askBrain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => askInput.parse(d))
  .handler(async ({ data, context }) => {
    await mustBeBoss(context.userId);
    return think(data);
  });
