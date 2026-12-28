"use client";

import { ChevronRight, Info, Languages, ShieldCheck, Vibrate, Volume2, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { languageNames } from "@/i18n";
import { LANGUAGES } from "@/lib/types";
import { useApp } from "./context";
import { Button, Card, cx, Modal } from "./ui";

function Toggle({ icon: Icon, label, on, onChange }: { icon: LucideIcon; label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-3 px-4 py-4 text-left">
      <Icon size={20} className="text-brand" />
      <span className="flex-1 font-medium">{label}</span>
      <span className={cx("relative h-7 w-12 rounded-full transition", on ? "bg-brand" : "bg-line")}>
        <span className={cx("absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition", on && "translate-x-5")} />
      </span>
    </button>
  );
}

export function SettingsScreen() {
  const { t, user, lang, updateSettings } = useApp();
  const [modal, setModal] = useState<"about" | "privacy" | null>(null);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="text-2xl font-extrabold">{t("settings")}</h1>
      <Card>
        <p className="mb-3 flex items-center gap-3 font-medium">
          <Languages size={20} className="text-brand" /> {t("language")}
        </p>
        <div role="radiogroup" aria-label={t("language")} className="grid grid-cols-2 gap-2">
          {LANGUAGES.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={lang === l}
              onClick={() => lang !== l && updateSettings({ language: l })}
              className={cx(
                "min-h-12 rounded-2xl border-2 font-semibold transition",
                lang === l ? "border-brand bg-brand-soft text-brand" : "border-line",
              )}
            >
              {languageNames[l]}
            </button>
          ))}
        </div>
      </Card>
      <Card className="divide-y divide-line p-0">
        <Toggle icon={Volume2} label={t("sound")} on={user.sound_enabled} onChange={(v) => updateSettings({ sound_enabled: v })} />
        <Toggle icon={Vibrate} label={t("vibration")} on={user.vibration_enabled} onChange={(v) => updateSettings({ vibration_enabled: v })} />
      </Card>
      <Card className="divide-y divide-line p-0">
        {(
          [
            ["about", Info],
            ["privacy", ShieldCheck],
          ] as const
        ).map(([key, Icon]) => (
          <button key={key} type="button" onClick={() => setModal(key)} className="flex w-full items-center gap-3 px-4 py-4 text-left">
            <Icon size={20} className="text-brand" />
            <span className="flex-1 font-medium">{t(key)}</span>
            <ChevronRight size={18} className="text-muted" />
          </button>
        ))}
      </Card>
      {modal && (
        <Modal title={t(modal)} onClose={() => setModal(null)} closeLabel={t("close")}>
          <p className="leading-relaxed text-muted">{t(modal === "about" ? "aboutText" : "privacyText")}</p>
          {modal === "about" && <p className="mt-3 text-sm text-muted">{t("version")} 0.1.0</p>}
          <Button className="mt-5 w-full" onClick={() => setModal(null)}>
            {t("close")}
          </Button>
        </Modal>
      )}
    </div>
  );
}
