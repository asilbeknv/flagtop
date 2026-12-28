import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Country } from "@/lib/types";

let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

let countryCache: { at: number; data: Country[] } | null = null;

/** Visible countries, cached briefly so admin edits in Supabase show up within a minute. */
export async function getCountries(): Promise<Country[]> {
  if (countryCache && Date.now() - countryCache.at < 60_000) return countryCache.data;
  const data = must(
    await db()
      .from("countries")
      .select("id,name_uz,name_en,iso_code_2,iso_code_3,capital_uz,capital_en,continent,flag_url")
      .eq("is_hidden", false)
      .order("iso_code_2"),
  ) as Country[];
  countryCache = { at: Date.now(), data };
  return data;
}
