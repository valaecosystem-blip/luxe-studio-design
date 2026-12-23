import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { lookAt } from "./site.server";

/** Public facts about a public website: its name, icon, and whether it may be shown in a frame. */
export const checkSite = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z.object({ url: z.url().max(4000), text: z.boolean().default(false) }).parse(d),
  )
  .handler(({ data }) => lookAt(data.url, data.text));
