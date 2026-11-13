"use client";

import type { ReactNode } from "react";
import { useThemePreference } from "@/lib/useThemePreference";
import { Moon, ShieldCheck, Sun } from "lucide-react";
import BrandMark from "@/components/branding/BrandMark";
import {demoCookieOptions} from "@/lib/ui/demoEnvironment";

export default function AuthBrandFrame({ title, subtitle, children }: Readonly<{ title: string; subtitle: string; children: ReactNode }>) {
  const [theme, setTheme] = useThemePreference();
  const dark = theme === "dark";
  const demo = Boolean(demoCookieOptions(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN));
  function toggleTheme() {
    setTheme(dark ? "light" : "dark");
  }
  return <main className="p6-auth relative flex min-h-dvh items-center justify-center px-4 py-16 text-slate-900 dark:text-slate-100">
    <button type="button" onClick={toggleTheme} aria-label={dark ? "Activer le thème clair" : "Activer le thème sombre"} className="absolute right-5 top-5 rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">{dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</button>
    <div className="relative grid w-full max-w-[1020px] items-center gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
      <aside className="flex flex-col items-center text-center">
        <BrandMark variant="wordmark" className="h-[120px] w-[120px] sm:h-36 sm:w-36 lg:h-48 lg:w-48" />
        <div className="py-4"><h2 className="max-w-md text-xl font-bold leading-snug sm:text-2xl lg:text-3xl">De l’opportunité à la performance.</h2><p className="mt-3 max-w-md text-sm leading-6 text-slate-700 dark:text-slate-300">Six business domains. One connected execution platform.</p></div>
        <p className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400"><ShieldCheck className="h-4 w-4 text-emerald-600" />Un espace professionnel, des accès maîtrisés.</p>
      </aside>
      <section className="rounded-2xl border border-slate-300 bg-white/95 p-6 shadow-xl backdrop-blur-sm sm:p-8 dark:border-slate-600 dark:bg-slate-950/95">{demo && <p className="mb-2 text-xs font-semibold text-amber-800 dark:text-amber-200">DEMO LOCAL</p>}<h1 className="text-xl font-bold tracking-tight">{title}</h1><p className="mb-6 mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{subtitle}</p>{children}</section>
    </div>
  </main>;
}
