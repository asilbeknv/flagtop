"use client";

import { BarChart3, CalendarCheck, CheckCircle2, ChevronRight, Flag, Gamepad2, ListChecks, Loader2, Settings, Target, Trophy } from "lucide-react";
import { useState } from "react";
import { LANGUAGES } from "@/lib/types";
import { useApp } from "./context";
import { Button, Card, cx, Logo, Stat } from "./ui";

export function LanguageSwitch() {
  const { lang, updateSettings, t } = useApp();
  return (
    <div role="group" aria-label={t("language")} className="flex rounded-full border border-line bg-white p-0.5">
      {LANGUAGES.map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => lang !== l && updateSettings({ language: l })}
          className={cx("rounded-full px-2.5 py-1 text-xs font-bold uppercase transition", lang === l ? "bg-brand text-white" : "text-muted")}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function Avatar({ name, src }: { name: string; src: string | null }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" onError={() => setFailed(true)} className="h-12 w-12 rounded-full object-cover" />;
  }
  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-soft text-lg font-bold text-brand">
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

export function HomeScreen() {
  const { user, t, progress, go, startGame, starting } = useApp();
  const daily = progress.daily;
  const links = [
    { tab: "play" as const, icon: Gamepad2, label: t("guessCountry") },
    { tab: "flags" as const, icon: Flag, label: t("exploreFlags") },
    { tab: "progress" as const, icon: BarChart3, label: t("progress") },
    { tab: "settings" as const, icon: Settings, label: t("settings") },
  ];

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="text-xl font-extrabold tracking-tight">FlagTop</span>
        </div>
        <LanguageSwitch />
      </header>

      <div className="flex items-center gap-3">
        <Avatar name={user.first_name} src={user.photo_url} />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold">{t("hello", { name: user.first_name })}</h1>
          <p className="truncate text-sm text-muted">{user.username ? `@${user.username}` : t("tagline")}</p>
        </div>
      </div>

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand to-[#8a5cf6] p-5 text-white shadow-lg shadow-brand/20">
        <CalendarCheck className="absolute -right-4 -bottom-4 opacity-15" size={120} aria-hidden />
        <div className="relative">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <CalendarCheck size={20} /> {t("dailyChallenge")}
          </h2>
          {daily.result ? (
            <p className="mt-2 flex items-center gap-2 text-sm">
              <CheckCircle2 size={18} /> {t("dailyDone")}: {daily.result.score} {t("points")} · {daily.result.correct_answers}/
              {daily.result.total_questions}
            </p>
          ) : (
            <>
              <p className="mt-1 mb-4 text-sm text-white/85">{t("dailyHint")}</p>
              <Button variant="light" disabled={starting !== null} onClick={() => startGame("daily")}>
                {starting === "daily" && <Loader2 size={18} className="animate-spin" />}
                {daily.inProgress ? t("continue") : t("dailyStart")}
              </Button>
            </>
          )}
        </div>
      </section>

      <Card className="grid grid-cols-3 gap-2 p-3">
        <Stat icon={<Trophy size={18} />} value={progress.totalScore} label={t("totalScore")} />
        <Stat icon={<ListChecks size={18} />} value={progress.games} label={t("gamesPlayed")} />
        <Stat icon={<Target size={18} />} value={`${progress.accuracy}%`} label={t("accuracy")} />
      </Card>

      <section>
        <h2 className="mb-2.5 font-bold">{t("quickAccess")}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {links.map(({ tab, icon: Icon, label }) => (
            <button
              key={tab}
              type="button"
              onClick={() => go(tab)}
              className="flex flex-col items-start gap-3 rounded-3xl border border-line bg-white p-4 text-left transition hover:border-brand/40 active:scale-[0.98]"
            >
              <span className="flex w-full items-center justify-between">
                <span className="rounded-2xl bg-brand-soft p-2.5 text-brand">
                  <Icon size={22} />
                </span>
                <ChevronRight size={18} className="text-muted" />
              </span>
              <span className="font-semibold leading-tight">{label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
