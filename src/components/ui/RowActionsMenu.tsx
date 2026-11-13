"use client";

import { Archive, Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type RowActionsMenuProps = Readonly<{
  label: string;
  onView?: () => void;
  onEdit?: () => void;
  onArchive?: () => void;
  onDelete?: () => void;
}>;

export default function RowActionsMenu({ label, onView, onEdit, onArchive, onDelete }: RowActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);
  const actions = [
    onView && { label: "Voir", icon: Eye, action: onView, className: "text-slate-700 dark:text-slate-200" },
    onEdit && { label: "Modifier", icon: Pencil, action: onEdit, className: "text-indigo-700 dark:text-indigo-300" },
    onArchive && { label: "Archiver", icon: Archive, action: onArchive, className: "text-amber-700 dark:text-amber-300" },
    onDelete && { label: "Supprimer", icon: Trash2, action: onDelete, className: "text-rose-700 dark:text-rose-300" },
  ].filter(Boolean) as { label: string; icon: typeof Eye; action: () => void; className: string }[];
  if (!actions.length) return null;
  return <div ref={ref} className="relative inline-block"><button type="button" aria-label={`Actions pour ${label}`} aria-expanded={open} onClick={(event) => { event.stopPropagation(); setOpen((value) => !value); }} className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"><MoreHorizontal className="h-5 w-5" /></button>{open && <div className="absolute right-0 z-40 mt-1 min-w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">{actions.map(({ label: actionLabel, icon: Icon, action, className }) => <button key={actionLabel} type="button" onClick={(event) => { event.stopPropagation(); setOpen(false); action(); }} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 ${className}`}><Icon className="h-4 w-4" />{actionLabel}</button>)}</div>}</div>;
}
