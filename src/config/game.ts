/** Scoring and game rules. The server reads these; SCORE_* env vars can override them. */
export const DEFAULT_GAME_CONFIG = {
  correctPoints: 10,
  wrongPoints: 0,
  streakLength: 5,
  streakBonus: 20,
  speedBonusMax: 10,
  /** Answers slower than this earn no speed bonus. */
  speedWindowMs: 6000,
  dailyBonus: 50,
  timedSeconds: 60,
  roundLength: 10,
  timedPoolSize: 80,
};

export type GameConfig = typeof DEFAULT_GAME_CONFIG;

const ENV_KEYS: Partial<Record<keyof GameConfig, string>> = {
  correctPoints: "SCORE_CORRECT",
  streakLength: "SCORE_STREAK_LENGTH",
  streakBonus: "SCORE_STREAK_BONUS",
  speedBonusMax: "SCORE_SPEED_BONUS_MAX",
  speedWindowMs: "SCORE_SPEED_WINDOW_MS",
  dailyBonus: "SCORE_DAILY_BONUS",
  timedSeconds: "TIMED_CHALLENGE_SECONDS",
};

export function loadGameConfig(env: Record<string, string | undefined> = process.env): GameConfig {
  const config = { ...DEFAULT_GAME_CONFIG };
  for (const [key, name] of Object.entries(ENV_KEYS) as [keyof GameConfig, string][]) {
    const raw = env[name];
    if (raw === undefined || raw === "") continue;
    const value = Number(raw);
    if (Number.isInteger(value) && value >= 0 && value <= 100000) config[key] = value;
  }
  config.streakLength = Math.max(1, config.streakLength);
  config.speedWindowMs = Math.max(1, config.speedWindowMs);
  config.timedSeconds = Math.max(10, config.timedSeconds);
  return config;
}
