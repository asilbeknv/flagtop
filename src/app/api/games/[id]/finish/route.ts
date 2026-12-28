import { z } from "zod";
import { ApiError, route } from "@/server/api";
import { finishGame } from "@/server/games";

export const POST = route<{ id: string }>(async ({ params, user }) => {
  if (!z.uuid().safeParse(params.id).success) throw new ApiError(404, "game_not_found");
  return finishGame(await user(), params.id);
});
