"use client";

import { BarChart3, Flag as FlagIcon, Gamepad2, Home, Loader2, Send, Settings as SettingsIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { translate, type TKey } from "@/i18n";
import { api, ClientApiError, errorKey, setInitData } from "@/lib/api-client";
import { playSound } from "@/lib/sound";
import { bindBackButton, haptic, initTelegram, scrollAppToTop } from "@/lib/telegram-client";
import type { Country, Difficulty, GameMode, GameState, Language, Progress, User } from "@/lib/types";
import { AppContext, type AppContextValue, type Tab } from "./context";
import { Explore } from "./Explore";
import { Game } from "./Game";
import { HomeScreen } from "./HomeScreen";
import { PlayScreen } from "./PlayScreen";
import { ProgressScreen } from "./ProgressScreen";
import { SettingsScreen } from "./SettingsScreen";
import { Button, cx, Logo } from "./ui";

type Status = "loading" | "outside" | "error" | "expired" | "ready";

const NAV: { tab: Tab; icon: typeof Home; label: TKey }[] = [
  { tab: "home", icon: Home, label: "home" },
  { tab: "flags", icon: FlagIcon, label: "flags" },
  { tab: "play", icon: Gamepad2, label: "play" },
  { tab: "progress", icon: BarChart3, label: "progress" },
  { tab: "settings", icon: SettingsIcon, label: "settings" },
];

export function App() {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [country, setCountry] = useState<Country | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [starting, setStarting] = useState<GameMode | null>(null);
  const [toast, setToast] = useState<TKey | null>(null);

  const lang: Language = user?.language ?? "uz";
  const t = useCallback((key: TKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);


  const load = useCallback(async () => {
    const initData = initTelegram();
    if (!initData) {
      setStatus("outside");
      return;
    }
    setInitData(initData);
    try {
      const me = await api<{ user: User }>("/api/me");
      const [list, prog] = await Promise.all([api<{ countries: Country[] }>("/api/countries"), api<Progress>("/api/progress")]);
      setUser(me.user);
      setCountries(list.countries);
      setProgress(prog);
      setStatus("ready");
    } catch (e) {
      setStatus(e instanceof ClientApiError && e.status === 401 ? "expired" : "error");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  const refreshProgress = useCallback(async () => {
    try {
      const prog = await api<Progress>("/api/progress");
      setProgress(prog);
      setUser((u) => (u ? { ...u, total_score: prog.totalScore } : u));
    } catch {
      // Keep the last known progress.
    }
  }, []);

  const go = useCallback((next: Tab) => {
    setTab(next);
    setCountry(null);
    scrollAppToTop();
  }, []);

  const updateSettings = useCallback<AppContextValue["updateSettings"]>(
    (patch) => {
      if (!user) return;
      const revert = Object.fromEntries(Object.keys(patch).map((k) => [k, user[k as keyof User]]));
      setUser((u) => (u ? { ...u, ...patch } : u));
      api<{ user: User }>("/api/me", "PATCH", patch).catch((e) => {
        setUser((u) => (u ? { ...u, ...revert } : u));
        setToast(errorKey(e));
      });
    },
    [user],
  );

  const startGame = useCallback(async (mode: GameMode, difficulty: Difficulty = "medium") => {
    setStarting(mode);
    try {
      const state = await api<GameState>("/api/games", "POST", { mode, difficulty });
      setGame(state);
      scrollAppToTop();
    } catch (e) {
      setToast(errorKey(e));
    } finally {
      setStarting(null);
    }
  }, []);

  const soundOn = user?.sound_enabled ?? false;
  const vibrationOn = user?.vibration_enabled ?? false;
  const feedback = useCallback<AppContextValue["feedback"]>((kind) => {
    if (soundOn && kind !== "tap") playSound(kind);
    if (vibrationOn) haptic(kind === "wrong" ? "error" : kind === "tap" ? "tap" : "success");
  }, [soundOn, vibrationOn]);

  useEffect(() => {
    if (game) return;
    if (country) return bindBackButton(() => setCountry(null));
    if (tab !== "home") return bindBackButton(() => go("home"));
    return bindBackButton(null);
  }, [game, country, tab, go]);

  const value = useMemo<AppContextValue | null>(
    () =>
      user && progress
        ? {
            user,
            lang,
            t,
            countries,
            progress,
            updateSettings,
            go,
            startGame,
            starting,
            feedback,
            countryName: (c) => (lang === "uz" ? c.name_uz : c.name_en),
            capitalName: (c) => (lang === "uz" ? c.capital_uz : c.capital_en),
          }
        : null,
    [user, progress, lang, t, countries, updateSettings, go, startGame, starting, feedback],
  );

  if (status !== "ready" || !value) {
    return (
      <main className="mx-auto flex min-h-[var(--app-height)] max-w-md flex-col items-center justify-center gap-4 p-8 text-center">
        <Logo size={64} />
        <h1 className="text-2xl font-extrabold">FlagTop</h1>
        {status === "loading" && (
          <p className="flex items-center gap-2 text-muted">
            <Loader2 className="animate-spin" size={18} /> {t("loading")}
          </p>
        )}
        {status === "outside" && (
          <>
            <p className="flex items-center gap-2 font-semibold">
              <Send size={18} className="text-brand" /> {translate("uz", "openInTelegram")}
            </p>
            <p className="text-sm text-muted">{translate("uz", "openInTelegramText")}</p>
            <p className="text-sm text-muted">{translate("en", "openInTelegramText")}</p>
          </>
        )}
        {status === "expired" && <p className="text-muted">{t("sessionExpired")}</p>}
        {status === "error" && (
          <>
            <p className="text-muted">{t("error")}</p>
            <Button
              onClick={() => {
                setStatus("loading");
                void load();
              }}
            >
              {t("retry")}
            </Button>
          </>
        )}
      </main>
    );
  }

  return (
    <AppContext.Provider value={value}>
      <div className="mx-auto min-h-[var(--app-height)] max-w-3xl">
        {game ? (
          <Game
            key={game.id}
            initial={game}
            onFinished={refreshProgress}
            onExit={() => {
              setGame(null);
              void refreshProgress();
              scrollAppToTop();
            }}
            onHome={() => {
              setGame(null);
              go("home");
            }}
          />
        ) : (
          <>
            <main key={tab} className="animate-rise overflow-x-clip px-4 pt-5 pb-28 sm:px-6">
              {tab === "home" && <HomeScreen />}
              {tab === "flags" && <Explore selected={country} onSelect={setCountry} />}
              {tab === "play" && <PlayScreen />}
              {tab === "progress" && <ProgressScreen />}
              {tab === "settings" && <SettingsScreen />}
            </main>
            <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
              <div className="mx-auto grid max-w-3xl grid-cols-5">
                {NAV.map(({ tab: id, icon: Icon, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => go(id)}
                    aria-current={tab === id ? "page" : undefined}
                    className={cx(
                      "flex min-w-0 flex-col items-center gap-1 px-0.5 py-2.5 text-[11px] font-medium transition",
                      tab === id ? "text-brand" : "text-muted hover:text-ink",
                    )}
                  >
                    <span className={cx("rounded-full px-3 py-1 transition", tab === id && "bg-brand-soft")}>
                      <Icon size={20} />
                    </span>
                    <span className="max-w-full truncate">{t(label)}</span>
                  </button>
                ))}
              </div>
            </nav>
          </>
        )}
        {toast && (
          <div role="alert" className="animate-pop fixed inset-x-4 top-4 z-50 mx-auto max-w-md rounded-2xl bg-ink px-4 py-3 text-sm text-white shadow-lg">
            {t(toast)}
          </div>
        )}
      </div>
    </AppContext.Provider>
  );
}
