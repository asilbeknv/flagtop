import "server-only";
import { loadGameConfig } from "@/config/game";
import type {
  Achievement,
  AnswerResponse,
  Difficulty,
  FinishedGame,
  GameMode,
  GameResult,
  GameState,
  Language,
  Progress,
  User,
} from "@/lib/types";
import { ApiError } from "./api";
import { db, getCountries, must } from "./db";
import { checkAnswer, generateQuestions, isFlagMode, scoreAnswer, seededRng, toPublicQuestion, utcDate, type Question } from "./engine";

interface Session {
  id: string;
  user_id: string;
  game_mode: GameMode;
  difficulty: Difficulty;
  daily_date: string | null;
  questions: Question[];
  answers: { countryId: number; correct: boolean; flag: boolean }[];
  score: number;
  streak: number;
  best_streak: number;
  version: number;
  question_started_at: string;
  started_at: string;
  finished_at: string | null;
}

const TIMED_GRACE_MS = 2000;
/** Matches the feedback pause the client shows in Timed Challenge. */
const TIMED_FEEDBACK_MS = 700;
const MAX_GAMES_PER_HOUR = 60;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;

function remainingMs(s: Session): number | null {
  if (s.game_mode !== "timed") return null;
  const end = Date.parse(s.started_at) + loadGameConfig().timedSeconds * 1000;
  return end - Date.now();
}

function toState(s: Session): GameState {
  const answered = s.answers.length;
  const left = remainingMs(s);
  const over = s.finished_at !== null || answered >= s.questions.length || (left !== null && left <= 0);
  return {
    id: s.id,
    mode: s.game_mode,
    difficulty: s.difficulty,
    total: s.questions.length,
    answered,
    score: s.score,
    streak: s.streak,
    remainingMs: left === null ? null : Math.max(0, left),
    question: over ? null : toPublicQuestion(s.questions[answered]),
  };
}

async function loadSession(id: string, userId: string): Promise<Session> {
  const s = must(await db().from("game_sessions").select("*").eq("id", id).eq("user_id", userId).maybeSingle()) as Session | null;
  if (!s) throw new ApiError(404, "game_not_found");
  return s;
}

export async function startGame(user: User, mode: GameMode, difficulty: Difficulty): Promise<GameState> {
  const config = loadGameConfig();
  const daily = mode === "daily" ? utcDate() : null;

  if (daily) {
    const existing = must(
      await db().from("game_sessions").select("*").eq("user_id", user.id).eq("daily_date", daily).maybeSingle(),
    ) as Session | null;
    if (existing) {
      if (existing.finished_at) throw new ApiError(409, "daily_completed");
      return toState(existing);
    }
  }

  const { count, error } = await db()
    .from("game_sessions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("started_at", new Date(Date.now() - 3_600_000).toISOString());
  if (error) throw new Error(error.message);
  if ((count ?? 0) >= MAX_GAMES_PER_HOUR) throw new ApiError(429, "rate_limited");

  const countries = await getCountries();
  const level: Difficulty = daily ? "medium" : difficulty;
  const size = mode === "timed" ? config.timedPoolSize : config.roundLength;
  const questions = generateQuestions(countries, mode, level, size, daily ? seededRng(`flagtop:${daily}`) : Math.random);
  const now = new Date().toISOString();

  const res = await db()
    .from("game_sessions")
    .insert({ user_id: user.id, game_mode: mode, difficulty: level, daily_date: daily, questions, started_at: now, question_started_at: now })
    .select("*")
    .single();
  if (res.error?.code === "23505" && daily) return startGame(user, mode, difficulty);
  return toState(must(res) as Session);
}

export async function answerQuestion(
  user: User,
  id: string,
  input: { index: number; optionId?: string; word?: string; language?: Language },
): Promise<AnswerResponse> {
  const s = await loadSession(id, user.id);
  if (s.finished_at) throw new ApiError(409, "game_finished");
  if (input.index !== s.answers.length || input.index >= s.questions.length) throw new ApiError(409, "stale_question");
  const left = remainingMs(s);
  if (left !== null && left < -TIMED_GRACE_MS) throw new ApiError(409, "time_up");
  if (!s.daily_date && Date.now() - Date.parse(s.started_at) > SESSION_TTL_MS) throw new ApiError(409, "game_expired");

  const q = s.questions[input.index];
  const correct = checkAnswer(q, input);
  const scored = scoreAnswer(loadGameConfig(), {
    correct,
    streak: s.streak,
    mode: s.game_mode,
    elapsedMs: Date.now() - Date.parse(s.question_started_at),
  });

  const patch = {
    answers: [...s.answers, { countryId: q.countryId, correct, flag: isFlagMode(s.game_mode) }],
    score: s.score + scored.points,
    streak: scored.streak,
    best_streak: Math.max(s.best_streak, scored.streak),
    version: s.version + 1,
    question_started_at: new Date(Date.now() + (s.game_mode === "timed" ? TIMED_FEEDBACK_MS : 0)).toISOString(),
  };
  const updated = must(
    await db().from("game_sessions").update(patch).eq("id", s.id).eq("version", s.version).select("*").maybeSingle(),
  ) as Session | null;
  if (!updated) throw new ApiError(409, "stale_question");

  const done = updated.answers.length >= updated.questions.length;
  const finished = done ? await finalize(updated) : null;
  return {
    correct,
    points: scored.points,
    streakBonus: scored.streakBonus,
    speedBonus: scored.speedBonus,
    correctOptionId: q.correctOptionId,
    correctName: q.correctName,
    state: toState(updated),
    finished,
  };
}

export async function finishGame(user: User, id: string): Promise<FinishedGame> {
  const s = await loadSession(id, user.id);
  if (s.finished_at) return finalize(s);
  const complete = s.answers.length >= s.questions.length;
  if (s.game_mode === "timed") {
    if (!complete && (remainingMs(s) ?? 0) > TIMED_GRACE_MS) throw new ApiError(409, "time_remaining");
  } else if (!complete) {
    throw new ApiError(409, "game_incomplete");
  }
  return finalize(s);
}

async function finalize(s: Session): Promise<FinishedGame> {
  const bonus = s.game_mode === "daily" && s.answers.length >= s.questions.length ? loadGameConfig().dailyBonus : 0;
  const res = await db().rpc("finish_game_session", {
    p_session_id: s.id,
    p_user_id: s.user_id,
    p_version: s.version,
    p_bonus: bonus,
  });
  if (res.error?.message.includes("version_conflict")) throw new ApiError(409, "stale_question");
  const out = must(res) as { result: GameResult; unlocked: string[] };
  let unlocked: Achievement[] = [];
  if (out.unlocked.length) {
    const rows = must(await db().from("achievements").select("*").in("id", out.unlocked)) as Achievement[];
    unlocked = rows.map((a) => ({ ...a, unlocked_at: out.result.created_at }));
  }
  return { result: normalizeResult(out.result), bonus, unlocked };
}

function normalizeResult(r: GameResult): GameResult {
  return { ...r, accuracy: Number(r.accuracy) };
}

export async function getProgress(user: User): Promise<Progress> {
  const today = utcDate();
  const [stats, history, achievements, mine, daily] = await Promise.all([
    db().rpc("get_user_progress", { p_user_id: user.id }),
    db().from("game_results").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(30),
    db().from("achievements").select("id,title_uz,title_en,description_uz,description_en,icon,points").order("points"),
    db().from("user_achievements").select("achievement_id,unlocked_at").eq("user_id", user.id),
    db().from("game_sessions").select("id,finished_at").eq("user_id", user.id).eq("daily_date", today).maybeSingle(),
  ]);
  const st = must(stats) as {
    games: number;
    correct: number;
    wrong: number;
    best_score: number;
    best_streak: number;
    learned_flags: number;
    activity: Progress["activity"];
  };
  const unlocked = new Map((must(mine) as { achievement_id: string; unlocked_at: string }[]).map((m) => [m.achievement_id, m.unlocked_at]));
  const dailySession = must(daily) as { id: string; finished_at: string | null } | null;
  const dailyResult = dailySession?.finished_at
    ? (must(await db().from("game_results").select("*").eq("session_id", dailySession.id).maybeSingle()) as GameResult | null)
    : null;
  const total = st.correct + st.wrong;
  return {
    totalScore: user.total_score,
    games: st.games,
    correct: st.correct,
    wrong: st.wrong,
    accuracy: total ? Math.round((st.correct / total) * 100) : 0,
    bestScore: st.best_score,
    bestStreak: st.best_streak,
    learnedFlags: st.learned_flags,
    activity: st.activity,
    history: (must(history) as GameResult[]).map(normalizeResult),
    achievements: (must(achievements) as Achievement[]).map((a) => ({ ...a, unlocked_at: unlocked.get(a.id) ?? null })),
    daily: {
      date: today,
      result: dailyResult ? normalizeResult(dailyResult) : null,
      inProgress: Boolean(dailySession && !dailySession.finished_at),
    },
  };
}
