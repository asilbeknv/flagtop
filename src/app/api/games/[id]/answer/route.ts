import { z } from "zod";
import { LANGUAGES } from "@/lib/types";
import { ApiError, readBody, route } from "@/server/api";
import { answerQuestion } from "@/server/games";

const schema = z
  .object({
    index: z.number().int().min(0).max(500),
    optionId: z.string().max(8).optional(),
    word: z.string().max(80).optional(),
    language: z.enum(LANGUAGES).optional(),
  })
  .strict();

export const POST = route<{ id: string }>(async ({ req, params, user }) => {
  if (!z.uuid().safeParse(params.id).success) throw new ApiError(404, "game_not_found");
  const body = await readBody(req, schema);
  return answerQuestion(await user(), params.id, body);
});
