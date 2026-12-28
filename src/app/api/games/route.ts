import { z } from "zod";
import { DIFFICULTIES, GAME_MODES } from "@/lib/types";
import { rateLimit, readBody, route } from "@/server/api";
import { startGame } from "@/server/games";

const schema = z.object({ mode: z.enum(GAME_MODES), difficulty: z.enum(DIFFICULTIES).default("medium") }).strict();

export const POST = route(async ({ req, tg, user }) => {
  rateLimit(`start:${tg.id}`, 20);
  const { mode, difficulty } = await readBody(req, schema);
  return startGame(await user(), mode, difficulty);
});
