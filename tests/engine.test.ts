import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_CONFIG, loadGameConfig } from "@/config/game";
import { dictionaries } from "@/i18n";
import { CONTINENTS, DIFFICULTIES, GAME_MODES, type Country } from "@/lib/types";
import { checkAnswer, generateQuestions, normalizeWord, scoreAnswer, seededRng, toPublicQuestion, wordLayout } from "@/server/engine";

const names = ["Uzbekistan", "France", "Japan", "Brazil", "Kenya", "Canada", "Fiji", "Peru", "Egypt", "Italy", "India", "Chile", "Mali", "Nepal"];
const countries: Country[] = names.map((n, i) => ({
  id: i + 1,
  name_uz: n,
  name_en: n,
  iso_code_2: `A${String.fromCharCode(65 + i)}`,
  iso_code_3: `AA${String.fromCharCode(65 + i)}`,
  capital_uz: `${n} City`,
  capital_en: `${n} City`,
  continent: CONTINENTS[i % CONTINENTS.length],
  flag_url: `/flags/${i}.svg`,
}));

describe("question generation", () => {
  for (const mode of GAME_MODES) {
    for (const difficulty of DIFFICULTIES) {
      it(`${mode}/${difficulty}`, () => {
        const qs = generateQuestions(countries, mode, difficulty, 10, seededRng(mode));
        expect(qs).toHaveLength(10);
        expect(new Set(qs.map((q) => q.countryId)).size).toBe(10);
        for (const q of qs) {
          const pub = toPublicQuestion(q) as unknown as Record<string, unknown>;
          expect(pub.correctOptionId).toBeUndefined();
          expect(pub.countryId).toBeUndefined();
          if (q.kind === "word") {
            expect(checkAnswer(q, { word: q.correctName.en, language: "en" })).toBe(true);
            expect(checkAnswer(q, { word: "nope", language: "en" })).toBe(false);
          } else {
            expect(q.options).toHaveLength(4);
            expect(checkAnswer(q, { optionId: q.correctOptionId! })).toBe(true);
            const wrong = q.options!.find((o) => o.id !== q.correctOptionId)!;
            expect(checkAnswer(q, { optionId: wrong.id })).toBe(false);
          }
        }
      });
    }
  }

  it("gives everyone the same daily set", () => {
    const a = generateQuestions(countries, "daily", "medium", 10, seededRng("flagtop:2026-12-28"));
    const b = generateQuestions([...countries].reverse(), "daily", "medium", 10, seededRng("flagtop:2026-12-28"));
    expect(a).toEqual(b);
  });

  it("normalizes names for Word Guess", () => {
    expect(normalizeWord("O‘zbekiston")).toBe("OZBEKISTON");
    expect(normalizeWord("Côte d’Ivoire")).toBe("COTEDIVOIRE");
    expect(wordLayout("Kosta-Rika").slots).toContain("-");
  });
});

describe("scoring", () => {
  const c = DEFAULT_GAME_CONFIG;
  it("awards base, streak and speed points", () => {
    expect(scoreAnswer(c, { correct: true, streak: 0, mode: "multiple_choice", elapsedMs: 0 }).points).toBe(10);
    expect(scoreAnswer(c, { correct: true, streak: 4, mode: "multiple_choice", elapsedMs: 0 }).streakBonus).toBe(c.streakBonus);
    expect(scoreAnswer(c, { correct: true, streak: 0, mode: "timed", elapsedMs: 0 }).speedBonus).toBe(c.speedBonusMax);
    expect(scoreAnswer(c, { correct: true, streak: 0, mode: "timed", elapsedMs: 99999 }).speedBonus).toBe(0);
    expect(scoreAnswer(c, { correct: false, streak: 3, mode: "timed", elapsedMs: 0 })).toMatchObject({ points: 0, streak: 0 });
  });
  it("reads overrides from env", () => {
    expect(loadGameConfig({ SCORE_CORRECT: "15" }).correctPoints).toBe(15);
    expect(loadGameConfig({ SCORE_CORRECT: "abc" }).correctPoints).toBe(10);
  });
});

it("has every translation in both languages", () => {
  expect(Object.keys(dictionaries.uz).sort()).toEqual(Object.keys(dictionaries.en).sort());
  for (const v of Object.values(dictionaries.uz)) expect(v.length).toBeGreaterThan(0);
});
