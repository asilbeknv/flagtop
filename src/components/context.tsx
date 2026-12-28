"use client";

import { createContext, useContext } from "react";
import type { TKey } from "@/i18n";
import type { Country, Difficulty, GameMode, Language, Progress, User } from "@/lib/types";

export type Tab = "home" | "flags" | "play" | "progress" | "settings";

export interface AppContextValue {
  user: User;
  lang: Language;
  t: (key: TKey, vars?: Record<string, string | number>) => string;
  countries: Country[];
  progress: Progress;
  updateSettings: (patch: Partial<Pick<User, "language" | "sound_enabled" | "vibration_enabled">>) => void;
  go: (tab: Tab) => void;
  startGame: (mode: GameMode, difficulty?: Difficulty) => void;
  starting: GameMode | null;
  feedback: (kind: "correct" | "wrong" | "finish" | "tap") => void;
  countryName: (c: Country) => string;
  capitalName: (c: Country) => string;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp outside provider");
  return ctx;
}
