"use client";

import { ChevronRight, Flag, Globe2, Landmark, ListChecks, Loader2, SpellCheck, SquareDashedMousePointer, Timer, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { difficultyNames, modeHints, modeNames } from "@/i18n";
import { DIFFICULTIES, GUESS_MODES, QUIZ_MODES, type Difficulty, type GameMode } from "@/lib/types";
import { useApp } from "./context";
import { cx } from "./ui";

const ICONS: Record<GameMode, LucideIcon> = {
  multiple_choice: ListChecks,
  word_guess: SpellCheck,
  timed: Timer,
  quiz_flags: Globe2,
  quiz_capitals: Landmark,
  quiz_continents: Flag,
  quiz_identification: SquareDashedMousePointer,
  daily: Flag,
};

export function PlayScreen() {
  const { t, lang, startGame, starting } = useApp();
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");

  const section = (title: string, modes: readonly GameMode[]) => (
    <section>
      <h2 className="mb-2.5 font-bold">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {modes.map((mode) => {
          const Icon = ICONS[mode];
          return (
            <button
              key={mode}
              type="button"
              data-mode={mode}
              disabled={starting !== null}
              onClick={() => startGame(mode, difficulty)}
              className="flex items-center gap-3.5 rounded-3xl border border-line bg-white p-4 text-left transition hover:border-brand/40 active:scale-[0.99] disabled:opacity-70"
            >
              <span className="rounded-2xl bg-brand-soft p-3 text-brand">
                <Icon size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{modeNames[mode][lang]}</span>
                <span className="block text-sm text-muted">{modeHints[mode][lang]}</span>
              </span>
              {starting === mode ? <Loader2 size={18} className="animate-spin text-brand" /> : <ChevronRight size={18} className="text-muted" />}
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">{t("play")}</h1>
      <div>
        <p className="mb-2 text-sm font-medium text-muted">{t("difficulty")}</p>
        <div role="radiogroup" aria-label={t("difficulty")} className="grid grid-cols-3 gap-1 rounded-2xl border border-line bg-white p-1">
          {DIFFICULTIES.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={difficulty === d}
              onClick={() => setDifficulty(d)}
              className={cx("rounded-xl py-2.5 text-sm font-semibold transition", difficulty === d ? "bg-brand text-white" : "text-muted")}
            >
              {difficultyNames[d][lang]}
            </button>
          ))}
        </div>
      </div>
      {section(t("guessCountry"), GUESS_MODES)}
      {section(t("quizMode"), QUIZ_MODES)}
    </div>
  );
}
