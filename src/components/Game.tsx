"use client";

import { Check, Delete, Flame, Loader2, RotateCcw, Timer, Trophy, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { continentNames, modeNames, type TKey } from "@/i18n";
import { api, ClientApiError, errorKey } from "@/lib/api-client";
import { bindBackButton, scrollAppToTop } from "@/lib/telegram-client";
import type { AnswerResponse, FinishedGame, GameState, PublicOption, WordPuzzle } from "@/lib/types";
import { useApp } from "./context";
import { LanguageSwitch } from "./HomeScreen";
import { AchievementIcon } from "./ProgressScreen";
import { Button, Card, cx, Flag, Modal, ProgressBar, Stat } from "./ui";

export function Game({
  initial,
  onFinished,
  onExit,
  onHome,
}: {
  initial: GameState;
  onFinished: () => void;
  onExit: () => void;
  onHome: () => void;
}) {
  const { t, lang, feedback, startGame, starting } = useApp();
  const [state, setState] = useState(initial);
  const [question, setQuestion] = useState(initial.question);
  const [answer, setAnswer] = useState<AnswerResponse | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TKey | null>(null);
  const [finished, setFinished] = useState<FinishedGame | null>(null);
  const [quit, setQuit] = useState(false);
  const [deadline] = useState(() => (initial.remainingMs === null ? null : Date.now() + initial.remainingMs));
  const [left, setLeft] = useState(initial.remainingMs ?? 0);
  const finishing = useRef(false);
  const busyRef = useRef(false);
  const timed = initial.mode === "timed";

  const showResult = useCallback(
    (result: FinishedGame) => {
      setFinished(result);
      setQuit(false);
      feedback("finish");
      onFinished();
      scrollAppToTop();
    },
    [feedback, onFinished],
  );

  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    setError(null);
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        showResult(await api<FinishedGame>(`/api/games/${initial.id}/finish`, "POST"));
        return;
      } catch (e) {
        const retry = e instanceof ClientApiError && (e.code === "stale_question" || e.code === "time_remaining");
        if (!retry || attempt === 4) {
          setError(errorKey(e));
          finishing.current = false;
          return;
        }
        await new Promise((r) => setTimeout(r, 800));
      }
    }
  }, [initial.id, showResult]);

  useEffect(() => {
    if (deadline === null || finished) return;
    const id = setInterval(() => {
      const ms = Math.max(0, deadline - Date.now());
      setLeft(ms);
      if (ms === 0 && !busyRef.current) {
        clearInterval(id);
        void finish();
      }
    }, 200);
    return () => clearInterval(id);
  }, [deadline, finished, finish]);

  useEffect(() => {
    // A resumed game whose last answer was saved but not finalized.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!initial.question) void finish();
  }, [initial.question, finish]);

  useEffect(() => bindBackButton(finished ? onExit : () => setQuit(true)), [finished, onExit]);

  const next = useCallback(
    (res: AnswerResponse) => {
      if (res.finished) return showResult(res.finished);
      setAnswer(null);
      setPicked(null);
      setQuestion(res.state.question);
    },
    [showResult],
  );

  useEffect(() => {
    if (!timed || !answer) return;
    const id = setTimeout(() => next(answer), 700);
    return () => clearTimeout(id);
  }, [timed, answer, next]);

  const submit = async (payload: { optionId?: string; word?: string }) => {
    if (!question || busyRef.current || answer || finishing.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setPicked(payload.optionId ?? null);
    try {
      const res = await api<AnswerResponse>(`/api/games/${initial.id}/answer`, "POST", {
        index: question.index,
        language: lang,
        ...payload,
      });
      setState(res.state);
      setAnswer(res);
      feedback(res.correct ? "correct" : "wrong");
    } catch (e) {
      setPicked(null);
      if (e instanceof ClientApiError && e.code === "time_up") void finish();
      else setError(errorKey(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  if (finished) {
    const r = finished.result;
    return (
      <main className="animate-rise mx-auto max-w-lg space-y-4 px-4 py-8">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-20 w-20 items-center justify-center rounded-full bg-brand-soft text-brand">
            <Trophy size={40} />
          </div>
          <h1 className="text-2xl font-extrabold">{t("results")}</h1>
          <p className="text-muted">{modeNames[r.game_mode][lang]}</p>
          <p className="mt-3 text-5xl font-extrabold text-brand tabular-nums" data-testid="final-score">
            {r.score}
          </p>
          <p className="text-sm text-muted">{t("points")}</p>
          {finished.bonus > 0 && <p className="mt-2 text-sm font-semibold text-brand">{t("dailyBonus", { n: finished.bonus })}</p>}
        </div>
        <Card className="grid grid-cols-2 gap-2 p-3">
          <Stat value={r.correct_answers} label={t("correct")} />
          <Stat value={r.total_questions - r.correct_answers} label={t("wrong")} />
          <Stat value={`${Math.round(r.accuracy)}%`} label={t("accuracy")} />
          <Stat value={r.best_streak} label={t("bestStreak")} />
        </Card>
        {finished.unlocked.map((a) => (
          <Card key={a.id} className="animate-pop flex items-center gap-3 border-brand/30 bg-brand-soft">
            <AchievementIcon icon={a.icon} active />
            <div>
              <p className="text-xs font-semibold text-brand">{t("unlocked")}</p>
              <p className="font-bold">{lang === "uz" ? a.title_uz : a.title_en}</p>
              <p className="text-sm text-muted">
                +{a.points} {t("points")}
              </p>
            </div>
          </Card>
        ))}
        <div className="grid gap-2">
          {r.game_mode !== "daily" && (
            <Button disabled={starting !== null} onClick={() => startGame(r.game_mode, r.difficulty)}>
              {starting ? <Loader2 size={18} className="animate-spin" /> : <RotateCcw size={18} />} {t("playAgain")}
            </Button>
          )}
          <Button variant={r.game_mode === "daily" ? "primary" : "ghost"} onClick={onHome}>
            {t("toHome")}
          </Button>
        </div>
      </main>
    );
  }

  const optionLabel = (o: PublicOption) => (o.continent ? continentNames[o.continent][lang] : (o.label?.[lang] ?? ""));
  const correctText = answer
    ? question?.kind === "country_to_continent"
      ? optionLabel(question.options!.find((o) => o.id === answer.correctOptionId)!)
      : answer.correctName[lang]
    : "";
  const timeUp = timed && left === 0;

  return (
    <main className="mx-auto flex min-h-[var(--app-height)] max-w-lg flex-col gap-4 px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-2">
        <button type="button" aria-label={t("leave")} onClick={() => setQuit(true)} className="rounded-full border border-line bg-white p-2">
          <X size={18} />
        </button>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-muted">{modeNames[initial.mode][lang]}</span>
        <LanguageSwitch />
      </header>

      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-sm font-bold text-brand" aria-label={t("score")}>
          <Trophy size={16} />
          <span key={state.score} className="animate-pop tabular-nums" data-testid="score">
            {state.score}
          </span>
        </div>
        {state.streak > 1 && (
          <div className="animate-pop flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1.5 text-sm font-bold text-orange-600" aria-label={t("streak")}>
            <Flame size={16} /> {state.streak}
          </div>
        )}
        <div className="ml-auto text-sm font-semibold text-muted">
          {timed ? (
            <span className={cx("flex items-center gap-1 tabular-nums", left < 10000 && "text-red-600")}>
              <Timer size={16} /> {t("secondsLeft", { n: Math.ceil(left / 1000) })}
            </span>
          ) : (
            t("questionOf", { n: (question?.index ?? state.answered) + (question ? 1 : 0), total: state.total })
          )}
        </div>
      </div>
      {timed ? (
        <ProgressBar value={left} max={initial.remainingMs ?? 1} />
      ) : (
        <ProgressBar value={state.answered} max={state.total} />
      )}

      {question && (
        <section key={question.index} className="animate-rise flex flex-1 flex-col gap-4">
          <h1 className="text-center text-lg font-bold">{t(`q_${question.kind}`, { country: question.country?.[lang] ?? "" })}</h1>
          {question.flagUrl && (
            <Flag src={question.flagUrl} eager className={cx("mx-auto w-full rounded-2xl", question.kind === "word" || question.country ? "max-w-[200px]" : "max-w-[260px]")} />
          )}

          {question.word ? (
            <WordGuess
              key={`${question.index}-${lang}`}
              puzzle={question.word[lang]}
              locked={busy || !!answer || timeUp}
              result={answer ? answer.correct : null}
              onSubmit={(word) => submit({ word })}
            />
          ) : (
            <div className={cx("grid gap-2.5", question.kind === "country_to_flag" && "grid-cols-2")}>
              {question.options!.map((o, i) => {
                const isCorrect = answer && o.id === answer.correctOptionId;
                const isWrong = answer && o.id === picked && !answer.correct;
                return (
                  <button
                    key={o.id}
                    type="button"
                    data-option={o.id}
                    disabled={busy || !!answer || timeUp}
                    aria-label={o.flagUrl ? `${i + 1}` : undefined}
                    onClick={() => submit({ optionId: o.id })}
                    className={cx(
                      "flex min-h-13 items-center justify-between gap-2 rounded-2xl border-2 px-4 py-3 text-left font-semibold transition active:scale-[0.99]",
                      isCorrect
                        ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                        : isWrong
                          ? "animate-shake border-red-500 bg-red-50 text-red-800"
                          : picked === o.id
                            ? "border-brand bg-brand-soft"
                            : "border-line bg-white hover:border-brand/40",
                      answer && !isCorrect && !isWrong && "opacity-50",
                      o.flagUrl && "justify-center p-2",
                    )}
                  >
                    {o.flagUrl ? <Flag src={o.flagUrl} eager className="w-full" /> : optionLabel(o)}
                    {!o.flagUrl && isCorrect && <Check size={20} className="shrink-0" />}
                    {!o.flagUrl && isWrong && <X size={20} className="shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {answer && (
            <div
              role="status"
              className={cx("animate-pop mt-auto rounded-3xl p-4", answer.correct ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800")}
            >
              <div className="flex items-center justify-between font-bold">
                <span>{answer.correct ? t("correctAnswer") : t("wrongAnswer")}</span>
                <span className="tabular-nums">+{answer.points}</span>
              </div>
              {(!answer.correct || question.kind === "word") && <p className="mt-1 text-sm">{t("correctWas", { answer: correctText })}</p>}
              {answer.streakBonus > 0 && <p className="mt-1 text-sm font-semibold">{t("streakBonus", { n: answer.streakBonus })}</p>}
              {answer.speedBonus > 0 && <p className="mt-1 text-sm font-semibold">{t("speedBonus", { n: answer.speedBonus })}</p>}
              {!timed && (
                <Button className="mt-3 w-full" onClick={() => next(answer)}>
                  {answer.finished ? t("seeResults") : t("nextQuestion")}
                </Button>
              )}
            </div>
          )}
        </section>
      )}

      {!question && !error && <Loader2 className="mx-auto mt-10 animate-spin text-brand" />}
      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 p-3 text-sm text-red-800">
          {t(error)}
          {(timeUp || !question) && (
            <Button variant="ghost" className="mt-2 w-full" onClick={() => void finish()}>
              {t("retry")}
            </Button>
          )}
        </div>
      )}

      {quit && (
        <Modal title={t("quitTitle")} onClose={() => setQuit(false)} closeLabel={t("close")}>
          <p className="mb-4 text-muted">{initial.mode === "daily" ? t("quitDailyText") : t("quitText")}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" onClick={onExit}>
              {t("leave")}
            </Button>
            <Button onClick={() => setQuit(false)}>{t("stay")}</Button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function WordGuess({
  puzzle,
  locked,
  result,
  onSubmit,
}: {
  puzzle: WordPuzzle;
  locked: boolean;
  result: boolean | null;
  onSubmit: (word: string) => void;
}) {
  const { t, feedback } = useApp();
  const [chosen, setChosen] = useState<number[]>([]);
  const length = puzzle.slots.filter((s) => s === true).length;

  const groups: (number | string)[][] = [[]];
  let n = 0;
  for (const slot of puzzle.slots) {
    if (slot === true) groups[groups.length - 1].push(n++);
    else {
      if (slot === "-") groups[groups.length - 1].push("-");
      groups.push([]);
    }
  }

  const add = (i: number) => {
    if (locked || chosen.includes(i) || chosen.length >= length) return;
    feedback("tap");
    setChosen((c) => [...c, i]);
  };

  useEffect(() => {
    if (locked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Backspace") setChosen((c) => c.slice(0, -1));
      else if (/^[a-z]$/i.test(e.key)) {
        const i = puzzle.letters.findIndex((l, idx) => l === e.key.toUpperCase() && !chosen.includes(idx));
        if (i >= 0 && chosen.length < length) setChosen((c) => [...c, i]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [locked, chosen, puzzle.letters, length]);

  return (
    <div className="space-y-4">
      <div className={cx("flex flex-wrap justify-center gap-x-3 gap-y-2", result === false && "animate-shake")}>
        {groups.map((g, gi) => (
          <div key={gi} className="flex flex-wrap justify-center gap-1">
            {g.map((s, si) =>
              typeof s === "string" ? (
                <span key={`s${si}`} className="self-center font-bold text-muted">
                  {s}
                </span>
              ) : (
                <button
                  key={s}
                  type="button"
                  disabled={locked || chosen[s] === undefined}
                  onClick={() => setChosen((c) => c.filter((_, i) => i !== s))}
                  className={cx(
                    "flex h-10 w-8 items-center justify-center rounded-lg border-b-2 text-lg font-bold",
                    result === true
                      ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                      : result === false
                        ? "border-red-500 bg-red-50 text-red-700"
                        : chosen[s] !== undefined
                          ? "border-brand bg-brand-soft text-brand"
                          : "border-line bg-white",
                  )}
                >
                  {chosen[s] !== undefined ? puzzle.letters[chosen[s]] : ""}
                </button>
              ),
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2" data-testid="letters">
        {puzzle.letters.map((l, i) => (
          <button
            key={i}
            type="button"
            data-letter={l}
            disabled={locked || chosen.includes(i)}
            onClick={() => add(i)}
            className={cx(
              "h-11 w-11 rounded-xl border border-line bg-white text-lg font-bold shadow-sm transition active:scale-95",
              chosen.includes(i) ? "opacity-25" : "hover:border-brand/50",
            )}
          >
            {l}
          </button>
        ))}
      </div>
      {result === null && (
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <Button variant="ghost" aria-label={t("undo")} disabled={locked || !chosen.length} onClick={() => setChosen((c) => c.slice(0, -1))}>
            <Delete size={20} />
          </Button>
          <Button disabled={locked || chosen.length < length} onClick={() => onSubmit(chosen.map((i) => puzzle.letters[i]).join(""))}>
            {t("check")}
          </Button>
          <button type="button" disabled={locked} onClick={() => onSubmit("")} className="col-span-2 py-1 text-sm font-medium text-muted">
            {t("skip")}
          </button>
        </div>
      )}
    </div>
  );
}
