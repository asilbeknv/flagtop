import type { GameConfig } from "@/config/game";
import {
  CONTINENTS,
  type Country,
  type Difficulty,
  type GameMode,
  type Language,
  type Localized,
  type PublicOption,
  type PublicQuestion,
  type QuestionKind,
  type WordPuzzle,
} from "@/lib/types";
import signatures from "./flag-signatures.json";

export type Rng = () => number;

export function seededRng(seed: string): Rng {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface Question extends PublicQuestion {
  countryId: number;
  correctOptionId: string | null;
  correctName: Localized;
}

const name = (c: Country): Localized => ({ uz: c.name_uz, en: c.name_en });
const capital = (c: Country): Localized => ({ uz: c.capital_uz, en: c.capital_en });

const sigs = signatures as Record<string, string>;

export function flagDistance(a: string, b: string): number {
  const x = sigs[a];
  const y = sigs[b];
  if (!x || !y) return Number.MAX_SAFE_INTEGER;
  let d = 0;
  for (let i = 0; i < x.length; i++) {
    const diff = parseInt(x[i], 16) - parseInt(y[i], 16);
    d += diff * diff;
  }
  return d;
}

function pickDistractors(target: Country, pool: Country[], difficulty: Difficulty, rng: Rng, visual: boolean): Country[] {
  const others = pool.filter((c) => c.id !== target.id);
  let ranked: Country[];
  if (difficulty === "easy") {
    ranked = shuffle(others.filter((c) => c.continent !== target.continent), rng);
  } else if (difficulty === "medium") {
    const same = shuffle(others.filter((c) => c.continent === target.continent), rng).slice(0, 1);
    ranked = [...same, ...shuffle(others, rng)];
  } else if (visual) {
    const similar = [...others]
      .sort((a, b) => flagDistance(target.iso_code_2, a.iso_code_2) - flagDistance(target.iso_code_2, b.iso_code_2))
      .slice(0, 8);
    ranked = shuffle(similar, rng);
  } else {
    ranked = shuffle(others.filter((c) => c.continent === target.continent), rng);
  }
  const picked = new Map<number, Country>();
  for (const c of [...ranked, ...shuffle(others, rng)]) {
    if (picked.size === 3) break;
    picked.set(c.id, c);
  }
  return [...picked.values()];
}

/** Splits a name into letter slots and fixed separators. */
export function wordLayout(value: string): { slots: (true | string)[]; letters: string[] } {
  const clean = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’‘ʻʼ`]/g, "")
    .toUpperCase();
  const slots: (true | string)[] = [];
  const letters: string[] = [];
  for (const ch of clean) {
    if (/[A-Z]/.test(ch)) {
      slots.push(true);
      letters.push(ch);
    } else if (ch === " " || ch === "-" || ch === "–") {
      slots.push(ch === " " ? " " : "-");
    }
  }
  return { slots, letters };
}

export function normalizeWord(value: string): string {
  return wordLayout(value).letters.join("");
}

const WORD_RULES: Record<Difficulty, { max: number; min: number; decoys: number }> = {
  easy: { min: 3, max: 7, decoys: 0 },
  medium: { min: 5, max: 10, decoys: 2 },
  hard: { min: 7, max: 14, decoys: 3 },
};

function wordPuzzle(value: string, difficulty: Difficulty, rng: Rng): WordPuzzle {
  const { slots, letters } = wordLayout(value);
  const alphabet = "ABCDEFGHIJKLMNOPRSTUVXYZ";
  const tiles = [...letters];
  for (let i = 0; i < WORD_RULES[difficulty].decoys; i++) tiles.push(alphabet[Math.floor(rng() * alphabet.length)]);
  let mixed = shuffle(tiles, rng);
  for (let i = 0; i < 5 && mixed.slice(0, letters.length).join("") === letters.join(""); i++) mixed = shuffle(tiles, rng);
  return { slots, letters: mixed };
}

function fitsWord(c: Country, difficulty: Difficulty): boolean {
  const { min, max } = WORD_RULES[difficulty];
  return [c.name_uz, c.name_en].every((n) => {
    const len = normalizeWord(n).length;
    return len >= min && len <= max;
  });
}

const KIND: Record<GameMode, QuestionKind> = {
  multiple_choice: "flag_to_country",
  timed: "flag_to_country",
  daily: "flag_to_country",
  quiz_flags: "flag_to_country",
  quiz_capitals: "country_to_capital",
  quiz_continents: "country_to_continent",
  quiz_identification: "country_to_flag",
  word_guess: "word",
};

export const isFlagMode = (mode: GameMode) => mode !== "quiz_capitals" && mode !== "quiz_continents";

function buildQuestion(index: number, target: Country, pool: Country[], kind: QuestionKind, difficulty: Difficulty, rng: Rng): Question {
  const base = { index, kind, countryId: target.id, correctName: name(target) };

  if (kind === "word") {
    return {
      ...base,
      flagUrl: target.flag_url,
      correctOptionId: null,
      word: { uz: wordPuzzle(target.name_uz, difficulty, rng), en: wordPuzzle(target.name_en, difficulty, rng) },
    };
  }

  if (kind === "country_to_continent") {
    const wrong = shuffle(CONTINENTS.filter((c) => c !== target.continent), rng).slice(0, 3);
    const options: PublicOption[] = shuffle([target.continent, ...wrong], rng).map((continent, i) => ({
      id: String(i),
      continent,
    }));
    return {
      ...base,
      flagUrl: target.flag_url,
      country: name(target),
      options,
      correctOptionId: options.find((o) => o.continent === target.continent)!.id,
    };
  }

  const visual = kind !== "country_to_capital";
  const choices = shuffle([target, ...pickDistractors(target, pool, difficulty, rng, visual)], rng);
  const options: PublicOption[] = choices.map((c, i) => {
    const id = String(i);
    if (kind === "country_to_flag") return { id, flagUrl: c.flag_url };
    if (kind === "country_to_capital") return { id, label: capital(c) };
    return { id, label: name(c) };
  });
  const correctOptionId = String(choices.indexOf(target));

  if (kind === "country_to_flag") return { ...base, country: name(target), options, correctOptionId };
  if (kind === "country_to_capital") {
    return { ...base, flagUrl: target.flag_url, country: name(target), options, correctOptionId, correctName: capital(target) };
  }
  return { ...base, flagUrl: target.flag_url, options, correctOptionId };
}

export function generateQuestions(
  countries: Country[],
  mode: GameMode,
  difficulty: Difficulty,
  count: number,
  rng: Rng = Math.random,
): Question[] {
  if (countries.length < 4) throw new Error("not_enough_countries");
  const sorted = [...countries].sort((a, b) => a.iso_code_2.localeCompare(b.iso_code_2));
  let candidates = sorted;
  if (mode === "word_guess") {
    const fitting = sorted.filter((c) => fitsWord(c, difficulty));
    if (fitting.length >= count) candidates = fitting;
  }
  return shuffle(candidates, rng)
    .slice(0, count)
    .map((c, i) => buildQuestion(i, c, sorted, KIND[mode], difficulty, rng));
}

export function toPublicQuestion(q: Question): PublicQuestion {
  const { index, kind, flagUrl, country, options, word } = q;
  return { index, kind, flagUrl, country, options, word };
}

export function checkAnswer(q: Question, answer: { optionId?: string; word?: string; language?: Language }): boolean {
  if (q.kind === "word") {
    if (!answer.word || !answer.language) return false;
    return normalizeWord(answer.word) === normalizeWord(q.correctName[answer.language]);
  }
  return answer.optionId !== undefined && answer.optionId === q.correctOptionId;
}

export function scoreAnswer(
  config: GameConfig,
  input: { correct: boolean; streak: number; mode: GameMode; elapsedMs: number },
) {
  if (!input.correct) return { points: config.wrongPoints, streak: 0, streakBonus: 0, speedBonus: 0 };
  const streak = input.streak + 1;
  const streakBonus = streak % config.streakLength === 0 ? config.streakBonus : 0;
  const speedBonus =
    input.mode === "timed"
      ? Math.round(config.speedBonusMax * Math.max(0, 1 - Math.max(0, input.elapsedMs) / config.speedWindowMs))
      : 0;
  return { points: config.correctPoints + streakBonus + speedBonus, streak, streakBonus, speedBonus };
}

export function utcDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}
