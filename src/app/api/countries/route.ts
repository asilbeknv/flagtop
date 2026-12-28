import { route } from "@/server/api";
import { getCountries } from "@/server/db";

export const GET = route(async () => ({ countries: await getCountries() }));
