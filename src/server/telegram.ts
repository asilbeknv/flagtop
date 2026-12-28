import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const telegramUserSchema = z.object({
  id: z.number().int().positive(),
  first_name: z.string().max(256).default(""),
  username: z.string().max(64).optional(),
  language_code: z.string().max(16).optional(),
  photo_url: z.string().max(1024).optional(),
  is_bot: z.boolean().optional(),
});

export type TelegramUser = z.infer<typeof telegramUserSchema>;

export class InitDataError extends Error {}

/** Verifies Telegram Mini App initData as described in the Telegram docs. */
export function validateInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds = 86400,
  nowMs = Date.now(),
): TelegramUser {
  if (!initData || initData.length > 8192) throw new InitDataError("missing");
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) throw new InitDataError("hash");

  const keys = [...params.keys()];
  if (new Set(keys).size !== keys.length) throw new InitDataError("duplicate");
  params.delete("hash");

  const checkString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(checkString).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, "hex"))) throw new InitDataError("signature");

  const authDate = Number(params.get("auth_date"));
  const age = nowMs / 1000 - authDate;
  if (!Number.isFinite(authDate) || authDate <= 0 || age > maxAgeSeconds || age < -60) {
    throw new InitDataError("expired");
  }

  let rawUser: unknown;
  try {
    rawUser = JSON.parse(params.get("user") ?? "");
  } catch {
    throw new InitDataError("user");
  }
  const user = telegramUserSchema.safeParse(rawUser);
  if (!user.success || user.data.is_bot) throw new InitDataError("user");
  return user.data;
}
