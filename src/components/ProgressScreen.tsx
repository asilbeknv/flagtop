"use client";

import { Award, Check, Compass, Flag, Flame, Gamepad2, Globe, Medal, Star, Target, Trophy, X, type LucideIcon } from "lucide-react";
import { difficultyNames, modeNames } from "@/i18n";
import { useApp } from "./context";
import { Button, Card, cx, ProgressBar, Stat } from "./ui";

const ACH_ICONS: Record<string, LucideIcon> = { trophy: Trophy, flag: Flag, globe: Globe, star: Star, compass: Compass };

export function AchievementIcon({ icon, active }: { icon: string; active: boolean }) {
  const Icon = ACH_ICONS[icon] ?? Award;
  return (
    <span className={cx("shrink-0 rounded-2xl p-2.5", active ? "bg-brand text-white" : "bg-canvas text-muted")}>
      <Icon size={22} />
    </span>
  );
}

export function ProgressScreen() {
  const { t, lang, progress: p, countries, go } = useApp();
  const byDate = new Map(p.activity.map((a) => [a.date, a]));
  const today = Date.parse(`${p.daily.date}T00:00:00Z`);
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = new Date(today - (13 - i) * 86_400_000).toISOString().slice(0, 10);
    return byDate.get(date) ?? { date, games: 0, score: 0 };
  });
  const peak = Math.max(1, ...days.map((d) => d.games));
  const fmt = (iso: string) => {
    const d = new Date(iso);
    const months =
      lang === "uz"
        ? ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"]
        : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${d.getDate()} ${months[d.getMonth()]}, ${hh}:${mm}`;
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">{t("progress")}</h1>
      <section className="rounded-3xl bg-gradient-to-br from-brand to-[#8a5cf6] p-5 text-white">
        <p className="text-sm text-white/80">{t("totalScore")}</p>
        <p className="text-4xl font-extrabold tabular-nums" data-testid="total-score">
          {p.totalScore}
        </p>
      </section>
      <Card className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3">
        <Stat icon={<Gamepad2 size={18} />} value={p.games} label={t("gamesPlayed")} />
        <Stat icon={<Target size={18} />} value={`${p.accuracy}%`} label={t("accuracy")} />
        <Stat icon={<Check size={18} />} value={p.correct} label={t("correct")} />
        <Stat icon={<X size={18} />} value={p.wrong} label={t("wrong")} />
        <Stat icon={<Medal size={18} />} value={p.bestScore} label={t("bestScore")} />
        <Stat icon={<Flame size={18} />} value={p.bestStreak} label={t("bestStreak")} />
      </Card>

      <Card>
        <div className="mb-2 flex justify-between text-sm">
          <span className="font-semibold">{t("learnedFlags")}</span>
          <span className="text-muted tabular-nums">
            {p.learnedFlags}/{countries.length}
          </span>
        </div>
        <ProgressBar value={p.learnedFlags} max={countries.length} />
      </Card>

      <Card>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-bold">{t("dailyActivity")}</h2>
          <span className="text-xs text-muted">{t("last14")}</span>
        </div>
        <div className="flex h-24 items-end gap-1">
          {days.map((d) => (
            <div
              key={d.date}
              title={`${d.date}: ${d.games}`}
              aria-label={`${d.date}: ${d.games}`}
              className={cx("flex-1 rounded-md", d.games ? "bg-brand" : "bg-line")}
              style={{ height: d.games ? `${Math.max(12, (d.games / peak) * 100)}%` : "6%" }}
            />
          ))}
        </div>
      </Card>

      <section>
        <h2 className="mb-2.5 font-bold">{t("achievements")}</h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {p.achievements.map((a) => (
            <Card key={a.id} className={cx("flex items-center gap-3 p-3", !a.unlocked_at && "opacity-70")}>
              <AchievementIcon icon={a.icon} active={!!a.unlocked_at} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{lang === "uz" ? a.title_uz : a.title_en}</p>
                <p className="text-xs text-muted">{lang === "uz" ? a.description_uz : a.description_en}</p>
              </div>
              <span className="text-xs font-semibold whitespace-nowrap text-muted">
                {a.unlocked_at ? `+${a.points}` : t("locked")}
              </span>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2.5 font-bold">{t("history")}</h2>
        {p.history.length === 0 ? (
          <Card className="space-y-3 text-center">
            <p className="text-muted">{t("noGames")}</p>
            <Button onClick={() => go("play")}>{t("play")}</Button>
          </Card>
        ) : (
          <Card className="divide-y divide-line p-0">
            {p.history.map((r) => (
              <div key={r.id} data-testid="history-item" className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{modeNames[r.game_mode]?.[lang] ?? r.game_mode}</p>
                  <p className="text-xs text-muted">
                    {difficultyNames[r.difficulty]?.[lang]} · {fmt(r.created_at)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-brand tabular-nums">{r.score}</p>
                  <p className="text-xs text-muted tabular-nums">
                    {r.correct_answers}/{r.total_questions}
                  </p>
                </div>
              </div>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
