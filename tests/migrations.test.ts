import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DIFFICULTIES, type Country } from "@/lib/types";
import { generateQuestions, normalizeWord } from "@/server/engine";

const root = join(__dirname, "..");
let db: PGlite;

async function one<T>(sql: string, params: unknown[] = []) {
  return (await db.query<T>(sql, params)).rows[0];
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls;");
  const dir = join(root, "supabase/migrations");
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(join(dir, f), "utf8"));
});
afterAll(() => db.close());

async function playGame(userId: string, correct: number, total = 10) {
  const answers = Array.from({ length: total }, (_, i) => ({ countryId: i + 1, correct: i < correct, flag: true }));
  const s = await one<{ id: string }>(
    "insert into game_sessions (user_id, game_mode, difficulty, questions, answers, score, best_streak) values ($1, 'multiple_choice', 'easy', '[]', $2, $3, $4) returning id",
    [userId, JSON.stringify(answers), correct * 10, correct],
  );
  return (await one<{ r: { result: { score: number; accuracy: number }; unlocked: string[] } }>(
    "select finish_game_session($1, $2, 0, 0) as r",
    [s.id, userId],
  )).r;
}

describe("migrations", () => {
  it("seeds 195 countries with local SVG flags", async () => {
    const { rows } = await db.query<Country>("select * from countries");
    expect(rows).toHaveLength(195);
    for (const c of rows) expect(existsSync(join(root, "public", c.flag_url))).toBe(true);
    for (const d of DIFFICULTIES) {
      const qs = generateQuestions(rows, "word_guess", d, 10);
      expect(qs).toHaveLength(10);
      for (const q of qs) expect(normalizeWord(q.correctName.uz).length).toBeLessThanOrEqual(14);
    }
  });

  it("saves results, scores and achievements", async () => {
    const u = await one<{ id: string }>("select * from upsert_telegram_user(1, 'Ali', null, null, 'uz')");
    const r = await playGame(u.id, 10);
    expect(Number(r.result.accuracy)).toBe(100);
    expect(r.unlocked.sort()).toEqual(["first_victory", "flag_beginner", "perfect_round"]);
    const after = await one<{ total_score: number }>("select total_score from users where id = $1", [u.id]);
    expect(after.total_score).toBe(100 + 10 + 20 + 30);
    const p = await one<{ p: { games: number; correct: number } }>("select get_user_progress($1) as p", [u.id]);
    expect(p.p).toMatchObject({ games: 1, correct: 10 });
  });

  it("keeps the saved language when the user returns", async () => {
    await db.exec("update users set language = 'en' where telegram_id = 1");
    const u = await one<{ language: string }>("select * from upsert_telegram_user(1, 'Ali', null, null, 'uz')");
    expect(u.language).toBe("en");
  });

  it("restricts rows to their owner with RLS", async () => {
    const other = await one<{ id: string }>("select * from upsert_telegram_user(2, 'Vali', null, null, 'uz')");
    await playGame(other.id, 3);
    await db.exec("set role authenticated");
    try {
      await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ telegram_id: 2 })]);
      const { rows } = await db.query<{ user_id: string }>("select user_id from game_results");
      expect(rows.map((r) => r.user_id)).toEqual([other.id]);
      expect((await db.query("select * from users")).rows).toHaveLength(1);
      await expect(db.query("update game_results set score = 9999")).rejects.toThrow();
      await expect(db.query("select * from game_sessions")).rejects.toThrow();
    } finally {
      await db.exec("reset role");
    }
  });
});
