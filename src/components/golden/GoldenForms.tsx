import type { ReactNode } from "react";

import {P6FormFooter} from "@/components/p6/P6FormFooter";

export function GoldenFormHeader({ title, description, right }: Readonly<{ title: string; description?: string; right?: ReactNode }>) {
  return <header data-golden-form-header className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold text-slate-950 dark:text-white">{title}</h2>{description && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{description}</p>}</div>{right}</header>;
}

export function GoldenFormGrid({ children, className = "" }: Readonly<{ children: ReactNode; className?: string }>) {
  return <div data-golden-form-grid className={`grid gap-4 sm:grid-cols-2 ${className}`}>{children}</div>;
}

export function GoldenFormField({ label, required, error, className = "", children }: Readonly<{ label: string; required?: boolean; error?: string; className?: string; children: ReactNode }>) {
  return <label data-golden-form-field className={`block min-w-0 space-y-1 ${className}`}><span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">{label}{required && <span aria-hidden className="ml-1 text-rose-500">*</span>}</span>{children}{error && <span role="alert" className="block text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</span>}</label>;
}

export function GoldenFormError({ children }: Readonly<{ children: ReactNode }>) {
  return <p role="alert" data-golden-form-error className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/35 dark:text-rose-300">{children}</p>;
}

export function GoldenFormActions({ onCancel, onSave, saving = false, disabled = false, disabledReason, saveLabel = "Enregistrer", secondaryActions, className = "" }: Readonly<{ onCancel: () => void; onSave: () => void; saving?: boolean; disabled?: boolean; disabledReason?:string; saveLabel?: string; secondaryActions?: ReactNode; className?: string }>) {
  return <P6FormFooter onCancel={onCancel} onSave={onSave} busy={saving} disabled={disabled} disabledReason={disabledReason} saveLabel={saveLabel} secondaryActions={secondaryActions} className={className}/>;
}
