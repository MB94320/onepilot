"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

const focusable = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]';

export function topbarPopupPosition(
  anchor: { top: number; right: number; bottom: number },
  viewport: { left: number; top: number; width: number; height: number },
  preferredWidth: number,
) {
  const inset = 8;
  const leftEdge = viewport.left + inset;
  const topEdge = viewport.top + inset;
  const rightEdge = viewport.left + viewport.width - inset;
  const bottomEdge = viewport.top + viewport.height - inset;
  const width = Math.max(0, Math.min(preferredWidth, rightEdge - leftEdge));
  const belowTop = Math.max(topEdge, anchor.bottom + inset);
  const aboveBottom = Math.min(bottomEdge, anchor.top - inset);
  const below = Math.max(0, bottomEdge - belowTop);
  const above = Math.max(0, aboveBottom - topEdge);
  const openAbove = below < 180 && above > below;

  return {
    left: Math.max(leftEdge, Math.min(anchor.right - width, rightEdge - width)),
    top: openAbove ? aboveBottom : belowTop,
    width,
    maxHeight: openAbove ? above : below,
    transform: openAbove ? "translateY(-100%)" : "none",
  };
}

export default function TopbarPopup({ id, label, anchor, preferredWidth, setOpen, children }: Readonly<{
  id: string;
  label: string;
  anchor: RefObject<HTMLButtonElement | null>;
  preferredWidth: number;
  setOpen: (open: boolean) => void;
  children: ReactNode;
}>) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trigger = anchor.current;
    const element = panel.current;
    if (!trigger || !element) return;
    const viewport = window.visualViewport;

    function position() {
      if (!trigger || !element) return;
      const bounds = topbarPopupPosition(trigger.getBoundingClientRect(), {
        left: viewport?.offsetLeft ?? 0,
        top: viewport?.offsetTop ?? 0,
        width: viewport?.width ?? document.documentElement.clientWidth,
        height: viewport?.height ?? document.documentElement.clientHeight,
      }, preferredWidth);
      element.style.left = `${bounds.left}px`;
      element.style.top = `${bounds.top}px`;
      element.style.width = `${bounds.width}px`;
      element.style.maxHeight = `${bounds.maxHeight}px`;
      element.style.transform = bounds.transform;
      element.style.visibility = "visible";
    }

    function closeOutside(event: Event) {
      if (event.target instanceof Node && !trigger?.contains(event.target) && !element?.contains(event.target)) setOpen(false);
    }

    position();
    (element.querySelector<HTMLElement>(focusable) ?? element).focus({ preventScroll: true });
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    const observer = new ResizeObserver(position);
    observer.observe(trigger);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      viewport?.removeEventListener("resize", position);
      viewport?.removeEventListener("scroll", position);
    };
  }, [anchor, preferredWidth, setOpen]);

  if (typeof document === "undefined") return null;
  return createPortal(<div ref={panel} id={id} role="dialog" aria-label={label} tabIndex={-1}
    data-p6-topbar-popup="" style={{ visibility: "hidden" }}
    className="fixed z-[400] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none dark:border-slate-800 dark:bg-slate-950"
    onKeyDown={event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      anchor.current?.focus({ preventScroll: true });
    }}>
    {children}
  </div>, document.body);
}
