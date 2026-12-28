import { z } from "zod";
import { LANGUAGES, type User } from "@/lib/types";
import { readBody, route, syncUser } from "@/server/api";
import { db, must } from "@/server/db";

export const GET = route(async ({ tg }) => ({ user: await syncUser(tg) }));

const patchSchema = z
  .object({
    language: z.enum(LANGUAGES).optional(),
    sound_enabled: z.boolean().optional(),
    vibration_enabled: z.boolean().optional(),
  })
  .strict();

export const PATCH = route(async ({ req, user }) => {
  const patch = await readBody(req, patchSchema);
  const current = await user();
  if (!Object.keys(patch).length) return { user: current };
  const updated = must(await db().from("users").update(patch).eq("id", current.id).select("*").single()) as User;
  return { user: updated };
});
