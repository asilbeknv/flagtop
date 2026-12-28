"use client";

import { ArrowLeft, Globe2, Hash, Languages, MapPin, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { continentNames } from "@/i18n";
import { scrollAppToTop } from "@/lib/telegram-client";
import { CONTINENTS, type Continent, type Country } from "@/lib/types";
import { useApp } from "./context";
import { Button, Card, cx, Flag } from "./ui";

export function searchKey(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’‘ʻʼ`]/g, "")
    .toLowerCase()
    .trim();
}

export function Explore({ selected, onSelect }: { selected: Country | null; onSelect: (c: Country | null) => void }) {
  const { countries, lang, t, countryName, capitalName, go } = useApp();
  const [query, setQuery] = useState("");
  const [continent, setContinent] = useState<Continent | "all">("all");

  const list = useMemo(() => {
    const q = searchKey(query);
    return countries
      .filter((c) => continent === "all" || c.continent === continent)
      .filter(
        (c) =>
          !q ||
          [c.name_uz, c.name_en, c.capital_uz, c.capital_en].some((v) => searchKey(v).includes(q)) ||
          c.iso_code_2.toLowerCase().startsWith(q) ||
          c.iso_code_3.toLowerCase().startsWith(q),
      )
      .sort((a, b) => {
        if (q) {
          const exact = (c: Country) => (c.iso_code_2.toLowerCase() === q || c.iso_code_3.toLowerCase() === q ? 0 : 1);
          if (exact(a) !== exact(b)) return exact(a) - exact(b);
        }
        return countryName(a).localeCompare(countryName(b), lang);
      });
  }, [countries, query, continent, countryName, lang]);

  if (selected) {
    const rows = [
      { icon: MapPin, label: t("capital"), value: capitalName(selected) },
      { icon: Globe2, label: t("continent"), value: continentNames[selected.continent][lang] },
      { icon: Hash, label: t("isoCode"), value: `${selected.iso_code_2} · ${selected.iso_code_3}` },
      { icon: Languages, label: t("otherName"), value: lang === "uz" ? selected.name_en : selected.name_uz },
    ];
    return (
      <div className="animate-rise mx-auto max-w-lg space-y-4">
        <button type="button" onClick={() => onSelect(null)} className="flex items-center gap-1.5 py-1 font-medium text-brand">
          <ArrowLeft size={18} /> {t("back")}
        </button>
        <Flag src={selected.flag_url} alt={countryName(selected)} eager className="w-full rounded-3xl" />
        <h1 className="text-2xl font-extrabold">{countryName(selected)}</h1>
        <Card className="divide-y divide-line p-0">
          {rows.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center gap-3 px-4 py-3.5">
              <Icon size={20} className="shrink-0 text-brand" />
              <span className="text-sm text-muted">{label}</span>
              <span className="ml-auto text-right font-semibold">{value}</span>
            </div>
          ))}
        </Card>
        <Button className="w-full" onClick={() => go("play")}>
          {t("play")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-extrabold">{t("exploreFlags")}</h1>
        <span className="text-sm text-muted">{t("countriesCount", { n: list.length })}</span>
      </div>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("search")}
          aria-label={t("search")}
          className="h-12 w-full rounded-2xl border border-line bg-white pr-11 pl-11 text-base outline-none focus:border-brand [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button type="button" aria-label={t("clear")} onClick={() => setQuery("")} className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-muted">
            <X size={18} />
          </button>
        )}
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {(["all", ...CONTINENTS] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={continent === c}
            onClick={() => setContinent(c)}
            className={cx(
              "shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition",
              continent === c ? "border-brand bg-brand text-white" : "border-line bg-white text-ink",
            )}
          >
            {c === "all" ? t("all") : continentNames[c][lang]}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="py-12 text-center text-muted">{t("noResults")}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {list.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  onSelect(c);
                  scrollAppToTop();
                }}
                className="flex w-full items-center gap-3.5 rounded-3xl border border-line bg-white p-3 text-left transition hover:border-brand/40 active:scale-[0.99]"
              >
                <Flag src={c.flag_url} className="w-20 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{countryName(c)}</span>
                  <span className="block truncate text-sm text-muted">{capitalName(c)}</span>
                  <span className="block truncate text-xs text-muted">{continentNames[c.continent][lang]}</span>
                </span>
                <span className="rounded-lg bg-canvas px-2 py-1 font-mono text-xs font-semibold text-muted">{c.iso_code_2}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
