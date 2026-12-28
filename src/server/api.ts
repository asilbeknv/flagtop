import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { User } from "@/lib/types";
import { db, must } from "./db";
import { InitDataError, validateInitData, type TelegramUser } from "./telegram";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

const buckets = new Map<string, { count: number; reset: number }>();

/** Best-effort per-instance limiter. */
export function rateLimit(key: string, limit: number, windowMs = 60_000) {
  const now = Date.now();
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return;
  }
  if (++bucket.count > limit) throw new ApiError(429, "rate_limited");
}

function authenticate(req: Request): TelegramUser {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN must be set");
  const header = req.headers.get("authorization") ?? "";
  if (!header.startsWith("tma ")) throw new ApiError(401, "unauthorized");
  const maxAge = Number(process.env.TELEGRAM_INIT_DATA_MAX_AGE) || 86400;
  try {
    return validateInitData(header.slice(4), token, maxAge);
  } catch (e) {
    if (e instanceof InitDataError) throw new ApiError(401, "invalid_init_data");
    throw e;
  }
}

export async function syncUser(tg: TelegramUser): Promise<User> {
  const photo = tg.photo_url?.startsWith("https://") ? tg.photo_url : null;
  return must(
    await db().rpc("upsert_telegram_user", {
      p_telegram_id: tg.id,
      p_first_name: tg.first_name || "Player",
      p_username: tg.username ?? null,
      p_photo_url: photo,
      p_language: tg.language_code?.startsWith("en") ? "en" : "uz",
    }),
  ) as User;
}

async function findUser(tg: TelegramUser): Promise<User> {
  const user = must(await db().from("users").select("*").eq("telegram_id", tg.id).maybeSingle()) as User | null;
  return user ?? syncUser(tg);
}

export async function readBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  const text = await req.text();
  if (text.length > 4096) throw new ApiError(413, "payload_too_large");
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(400, "invalid_json");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new ApiError(400, "invalid_request");
  return parsed.data;
}

interface Ctx<P> {
  req: Request;
  tg: TelegramUser;
  params: P;
  user: () => Promise<User>;
}

export function route<P = Record<string, never>>(handler: (ctx: Ctx<P>) => Promise<unknown>) {
  return async (req: Request, context: { params: Promise<P> }) => {
    try {
      const tg = authenticate(req);
      rateLimit(`user:${tg.id}`, 240);
      const params = (await context?.params) ?? ({} as P);
      const body = await handler({ req, tg, params, user: () => findUser(tg) });
      return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      if (e instanceof ApiError) return NextResponse.json({ error: e.code }, { status: e.status });
      console.error(e);
      return NextResponse.json({ error: "internal_error" }, { status: 500 });
    }
  };
}
