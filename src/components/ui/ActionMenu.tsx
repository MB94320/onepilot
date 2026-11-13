"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  Eye,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { projectActionMenuLabels } from "@/lib/projects/actionMenuContract";
import { isActionMenuItemVisible } from "@/lib/ui/actionMenuContract";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { getP6SurfaceCopy } from "@/lib/p6-ui/surfaceCopy";

export type ActionMenuExtraItem = Readonly<{
  label: string;
  icon: LucideIcon;
  onSelect?: () => void;
  href?: string;
  unavailableReason?: string;
  tone?: "sky" | "emerald" | "amber" | "rose" | "slate";
}>;

type ActionMenuProps = Readonly<{
  label: string;
  archived?: boolean;
  onView?: () => void;
  onEdit?: () => void;
  onArchive?: () => void;
  onReactivate?: () => void;
  onDelete?: () => void;
  archiveLabel?: "Archiver" | "Suspendre";
  editUnavailableReason?: string;
  lifecycleUnavailableReason?: string;
  extraItems?: readonly ActionMenuExtraItem[];
  showUnavailableStandardActions?: boolean;
  singleActionDirect?: boolean;
  menuLayer?: number;
}>;

const extraToneClasses: Record<
  NonNullable<ActionMenuExtraItem["tone"]>,
  string
> = {
  sky: "text-sky-800 hover:bg-sky-50 focus:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/40 dark:focus:bg-sky-950/40",
  emerald:
    "text-emerald-800 hover:bg-emerald-50 focus:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40 dark:focus:bg-emerald-950/40",
  amber:
    "text-amber-800 hover:bg-amber-50 focus:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40 dark:focus:bg-amber-950/40",
  rose: "text-rose-800 hover:bg-rose-50 focus:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40 dark:focus:bg-rose-950/40",
  slate:
    "text-slate-700 hover:bg-slate-100 focus:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus:bg-slate-800",
};

export default function ActionMenu({
  label,
  archived = false,
  onView,
  onEdit,
  onArchive,
  onReactivate,
  onDelete,
  archiveLabel = "Archiver",
  editUnavailableReason,
  lifecycleUnavailableReason,
  extraItems = [],
  showUnavailableStandardActions = false,
  singleActionDirect = false,
  menuLayer = 400,
}: ActionMenuProps) {
  const copy = getP6SurfaceCopy(useP6SelectorLanguage());
  const menuLabel = copy.actionsFor(label);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const readOnlyReason =
    onView && !onEdit && !onArchive && !onReactivate
      ? copy.readOnlyAction
      : undefined;
  const resolvedEditUnavailableReason = editUnavailableReason ?? readOnlyReason;
  const resolvedLifecycleUnavailableReason =
    lifecycleUnavailableReason ?? readOnlyReason;
  const lifecycle = archived
    ? {
        label: copy.reactivateAction,
        contractLabel: "Réactiver",
        icon: RotateCcw,
        action: onReactivate,
        unavailableReason: resolvedLifecycleUnavailableReason,
        tone: "text-emerald-800 hover:bg-emerald-50 focus:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40 dark:focus:bg-emerald-950/40",
      }
    : {
        label: archiveLabel === "Suspendre" ? copy.suspendAction : copy.archiveAction,
        contractLabel: "Archiver",
        icon: Archive,
        action: onArchive,
        unavailableReason: resolvedLifecycleUnavailableReason,
        tone: "text-amber-800 hover:bg-amber-50 focus:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40 dark:focus:bg-amber-950/40",
      };
  const allowedLabels = new Set(
    projectActionMenuLabels({
      archived,
      canEdit: Boolean(onEdit),
      canChangeLifecycle: Boolean(lifecycle.action),
      canDelete: Boolean(onDelete),
    }),
  );
  const standardItems = [
    {
      label: copy.viewAction,
      contractLabel: "Voir",
      icon: Eye,
      action: onView,
      unavailableReason: undefined,
      tone: "text-sky-800 hover:bg-sky-50 focus:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/40 dark:focus:bg-sky-950/40",
    },
    {
      label: copy.editAction,
      contractLabel: "Modifier",
      icon: Pencil,
      action: onEdit,
      unavailableReason: resolvedEditUnavailableReason,
      tone: "text-emerald-800 hover:bg-emerald-50 focus:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40 dark:focus:bg-emerald-950/40",
    },
    lifecycle,
    {
      label: copy.deleteAction,
      contractLabel: "Supprimer",
      icon: Trash2,
      action: onDelete,
      unavailableReason: undefined,
      tone: "text-rose-800 hover:bg-rose-50 focus:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40 dark:focus:bg-rose-950/40",
    },
  ].filter((item) =>
    isActionMenuItemVisible({
      hasHandler: Boolean(item.action && allowedLabels.has(item.contractLabel)),
      unavailableReason: item.unavailableReason,
      allowUnavailable: showUnavailableStandardActions,
    }),
  );
  const items = [
    ...standardItems.map((item) => ({
      ...item,
      href: undefined as string | undefined,
    })),
    ...extraItems
      .filter((item) =>
        isActionMenuItemVisible({
          hasHandler: Boolean(item.onSelect),
          href: item.href,
          unavailableReason: item.unavailableReason,
        }),
      )
      .map((item) => ({
        label: item.label,
        icon: item.icon,
        action: item.onSelect,
        href: item.href,
        unavailableReason: item.unavailableReason,
        tone: extraToneClasses[item.tone || "slate"],
      })),
  ];
  const close = () => {
    setPosition(null);
    trigger.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!position) return;
    panel.current
      ?.querySelector<HTMLElement>("button, a")
      ?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (
        !panel.current?.contains(event.target as Node) &&
        !trigger.current?.contains(event.target as Node)
      )
        setPosition(null);
    };
    const closeOnLayoutChange = () => setPosition(null);
    window.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", closeOnLayoutChange, true);
    window.addEventListener("resize", closeOnLayoutChange);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", closeOnLayoutChange, true);
      window.removeEventListener("resize", closeOnLayoutChange);
    };
  }, [position]);

  if (!items.length) return null;

  if (singleActionDirect && items.length === 1) {
    const item = items[0];
    const Icon = item.icon;
    const className = `inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 ${item.tone}`;
    return item.href ? <a href={item.href} className={className} onClick={event=>event.stopPropagation()}><Icon aria-hidden className="h-3.5 w-3.5"/>{item.label}</a> : <button type="button" className={className} disabled={!item.action} title={item.unavailableReason} onClick={event=>{event.stopPropagation();item.action?.();}}><Icon aria-hidden className="h-3.5 w-3.5"/>{item.label}</button>;
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={menuLabel}
        aria-haspopup="menu"
        aria-expanded={Boolean(position)}
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/40"
        onClick={(event) => {
          event.stopPropagation();
          if (position) {
            close();
            return;
          }
          const rect = event.currentTarget.getBoundingClientRect();
          const height = items.length * 38 + 10;
          setPosition({
            left: Math.max(
              8,
              Math.min(window.innerWidth - 220, rect.right - 212),
            ),
            top:
              rect.bottom + height < window.innerHeight
                ? rect.bottom + 4
                : Math.max(8, rect.top - height),
          });
        }}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {position &&
        createPortal(
          <div
            ref={panel}
            role="menu"
            aria-label={menuLabel}
            style={{ ...position, zIndex: menuLayer }}
            className="fixed z-[400] w-52 max-w-[calc(100vw-1rem)] rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Escape" || event.key === "Tab") {
                close();
                return;
              }
              const nodes = Array.from(
                panel.current?.querySelectorAll<HTMLElement>("button, a") ||
                  [],
              );
              const index = nodes.indexOf(
                document.activeElement as HTMLElement,
              );
              if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
                event.preventDefault();
                nodes[
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? nodes.length - 1
                      : (index +
                          (event.key === "ArrowDown" ? 1 : -1) +
                          nodes.length) %
                        nodes.length
                ]?.focus();
              }
            }}
          >
            {items.map(
              ({
                label: title,
                icon: Icon,
                action,
                href,
                tone,
                unavailableReason,
              }) => {
                const controlClassName = `flex h-9 w-full items-center gap-2 overflow-hidden rounded-lg px-3 text-xs font-semibold whitespace-nowrap outline-none ${action || href ? tone : "cursor-not-allowed text-slate-400 dark:text-slate-500"}`;
                const content = <><Icon className="h-4 w-4 shrink-0" /><span className="truncate">{title}</span></>;
                return href ? (
                  <a
                    key={title}
                    role="menuitem"
                    href={href}
                    className={controlClassName}
                    onClick={(event) => {
                      event.stopPropagation();
                      close();
                    }}
                  >
                    {content}
                  </a>
                ) : (
                <button
                  key={title}
                  role="menuitem"
                  type="button"
                  disabled={!action}
                  title={unavailableReason}
                  className={controlClassName}
                  onClick={(event) => {
                    event.stopPropagation();
                    close();
                    action?.();
                  }}
                >
                  {content}
                </button>
                );
              },
            )}
          </div>,
          document.fullscreenElement || document.body,
        )}
    </>
  );
}
