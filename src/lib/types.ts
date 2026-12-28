export const LANGUAGES = ["uz", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

export const CONTINENTS = ["asia", "europe", "africa", "north_america", "south_america", "oceania"] as const;
export type Continent = (typeof CONTINENTS)[number];

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const GUESS_MODES = ["multiple_choice", "word_guess", "timed"] as const;
export const QUIZ_MODES = ["quiz_flags", "quiz_capitals", "quiz_continents", "quiz_identification"] as const;
export const GAME_MODES = [...GUESS_MODES, ...QUIZ_MODES, "daily"] as const;
export type GameMode = (typeof GAME_MODES)[number];

export type Localized = Record<Language, string>;

export interface Country {
  id: number;
  name_uz: string;
  name_en: string;
  iso_code_2: string;
  iso_code_3: string;
  capital_uz: string;
  capital_en: string;
  continent: Continent;
  flag_url: string;
}

export interface User {
  id: string;
  telegram_id: number;
  first_name: string;
  username: string | null;
  photo_url: string | null;
  language: Language;
  sound_enabled: boolean;
  vibration_enabled: boolean;
  total_score: number;
  created_at: string;
}

export interface GameResult {
  id: string;
  user_id: string;
  game_mode: GameMode;
  difficulty: Difficulty;
  daily_date: string | null;
  score: number;
  correct_answers: number;
  total_questions: number;
  accuracy: number;
  best_streak: number;
  created_at: string;
}

export interface Achievement {
  id: string;
  title_uz: string;
  title_en: string;
  description_uz: string;
  description_en: string;
  icon: string;
  points: number;
  unlocked_at: string | null;
}

export interface Progress {
  totalScore: number;
  games: number;
  correct: number;
  wrong: number;
  accuracy: number;
  bestScore: number;
  bestStreak: number;
  learnedFlags: number;
  activity: { date: string; games: number; score: number }[];
  history: GameResult[];
  achievements: Achievement[];
  daily: { date: string; result: GameResult | null; inProgress: boolean };
}

export type QuestionKind = "flag_to_country" | "country_to_capital" | "country_to_continent" | "country_to_flag" | "word";

export interface PublicOption {
  id: string;
  label?: Localized;
  continent?: Continent;
  flagUrl?: string;
}

export interface WordPuzzle {
  /** One entry per character slot: a letter slot (true) or a fixed separator. */
  slots: (true | string)[];
  letters: string[];
}

export interface PublicQuestion {
  index: number;
  kind: QuestionKind;
  flagUrl?: string;
  country?: Localized;
  options?: PublicOption[];
  word?: Record<Language, WordPuzzle>;
}

export interface GameState {
  id: string;
  mode: GameMode;
  difficulty: Difficulty;
  total: number;
  answered: number;
  score: number;
  streak: number;
  remainingMs: number | null;
  question: PublicQuestion | null;
}

export interface FinishedGame {
  result: GameResult;
  bonus: number;
  unlocked: Achievement[];
}

export interface AnswerResponse {
  correct: boolean;
  points: number;
  streakBonus: number;
  speedBonus: number;
  correctOptionId: string | null;
  correctName: Localized;
  state: GameState;
  finished: FinishedGame | null;
}
