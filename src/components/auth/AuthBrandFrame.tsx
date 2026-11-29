"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Check, ChevronDown, Globe2, Moon, ShieldCheck, Sun } from "lucide-react";
import BrandMark from "@/components/branding/BrandMark";
import LanguageFlag from "@/components/branding/LanguageFlag";
import { goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { LANGUAGE_CHANGE_EVENT, LANGUAGE_STORAGE_KEY } from "@/config/translations";
import { useThemePreference } from "@/lib/useThemePreference";
import { demoCookieOptions } from "@/lib/ui/demoEnvironment";
import { authLinkError, getAuthEntryCopy } from "./authEntryCopy";

const authLanguages = [
  { code: "FR", label: "Français" },
  { code: "EN", label: "English" },
] as const;

function LinkFeedback() {
  const query = useSearchParams();
  const copy = getAuthEntryCopy(useP6SelectorLanguage()).frame;
  const error = authLinkError(query.getAll("error"));
  return error && <p role="status" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">{copy[error]}</p>;
}

export default function AuthBrandFrame({ title, subtitle, children, showLinkFeedback = false }: Readonly<{
  title: string; subtitle: string; children: ReactNode; showLinkFeedback?: boolean;
}>) {
  const [theme, setTheme] = useThemePreference();
  const language = useP6SelectorLanguage() === "EN" ? "EN" : "FR";
  const [languageUnavailable, setLanguageUnavailable] = useState(false);
  const copy = getAuthEntryCopy(language).frame;
  const dark = theme === "dark";
  const demo = Boolean(demoCookieOptions(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN)?.name);

  useEffect(() => {
    document.documentElement.lang = language.toLowerCase();
  }, [language]);

  function changeLanguage(next: "FR" | "EN") {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
      window.dispatchEvent(new CustomEvent(LANGUAGE_CHANGE_EVENT, { detail: next }));
      setLanguageUnavailable(false);
    } catch {
      setLanguageUnavailable(true);
    }
  }

  return <main className="p6-auth relative flex min-h-dvh items-center justify-center px-4 pb-16 pt-20 text-slate-900 dark:text-slate-100">
    <div className="absolute right-4 top-4 flex items-center gap-2">
      <details className="relative z-20" onKeyDown={event => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}>
        <summary aria-label={`${copy.language} · ${language}`}
          className={`${goldenSecondaryButtonClassName} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
          <LanguageFlag language={language} />
          <span>{language}</span>
          <ChevronDown aria-hidden className="h-4 w-4 text-slate-400" />
        </summary>
        <div role="group" aria-label={copy.language}
          className="absolute right-0 top-full mt-2 w-52 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2 px-3 pb-2 pt-1 text-xs font-black">
            <Globe2 aria-hidden className="h-4 w-4 text-indigo-500" />
            {copy.language}
          </div>
          {authLanguages.map(option => <button key={option.code} type="button" lang={option.code.toLowerCase()}
            onClick={event => {
              changeLanguage(option.code);
              const menu = event.currentTarget.closest("details");
              if (menu) {
                menu.open = false;
                menu.querySelector("summary")?.focus();
              }
            }} aria-pressed={language === option.code}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-bold focus-visible:outline-2 focus-visible:outline-indigo-500 ${language === option.code
              ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-300"
              : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-900"}`}>
            <LanguageFlag language={option.code} />
            <span className="flex-1">{option.label}<span className="block text-[10px] opacity-70">{option.code}</span></span>
            {language === option.code && <Check aria-hidden className="h-4 w-4" />}
          </button>)}
          <button type="button" disabled className="flex w-full cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400">
            <LanguageFlag language="ES" />
            <span lang="es">Español<span className="block text-[10px]">ES</span></span>
            <span className="ml-auto text-[10px]">{copy.languageComingSoon}</span>
          </button>
        </div>
      </details>
      <button type="button" onClick={() => setTheme(dark ? "light" : "dark")} aria-label={dark ? copy.light : copy.dark}
        className={goldenSecondaryButtonClassName}>{dark ? <Sun aria-hidden className="h-5 w-5" /> : <Moon aria-hidden className="h-5 w-5" />}</button>
    </div>
    <div className="relative grid w-full max-w-[1020px] items-center gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
      <aside className="flex flex-col items-center text-center">
        <BrandMark variant="wordmark" className="h-[120px] w-[120px] sm:h-36 sm:w-36 lg:h-48 lg:w-48" />
        <div className="py-4">
          <h2 className="max-w-md text-xl font-bold leading-snug sm:text-2xl lg:text-3xl">{copy.tagline}</h2>
          <p className="mt-3 max-w-md text-sm leading-6 text-slate-700 dark:text-slate-300">{copy.description}</p>
        </div>
        <p className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400"><ShieldCheck aria-hidden className="h-4 w-4 text-emerald-600" />{copy.assurance}</p>
      </aside>
      <section className="rounded-2xl border border-slate-300 bg-white/95 p-6 shadow-xl backdrop-blur-sm dark:border-slate-600 dark:bg-slate-950/95">
        {demo && <p className="mb-2 text-xs font-semibold text-amber-800 dark:text-amber-200">{copy.demo}</p>}
        <h1 className="text-xl font-bold tracking-tight">{title}</h1>
        <p className="mb-6 mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{subtitle}</p>
        {languageUnavailable && <p role="status" className="mb-4 text-sm text-amber-800 dark:text-amber-200">{copy.languageUnavailable}</p>}
        {showLinkFeedback && <Suspense fallback={null}><LinkFeedback /></Suspense>}
        {children}
      </section>
    </div>
  </main>;
}
