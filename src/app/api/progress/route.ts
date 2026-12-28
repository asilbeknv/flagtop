import { route } from "@/server/api";
import { getProgress } from "@/server/games";

export const GET = route(async ({ user }) => getProgress(await user()));
