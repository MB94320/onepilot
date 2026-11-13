"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";

export default function P6IconButton({ label, tooltip = label, children, className = "", ...props }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "title"> & { label: string; tooltip?: string; children: ReactNode }) {
  return <button {...props} type={props.type ?? "button"} aria-label={label} title={tooltip} className={`${goldenSecondaryButtonClassName} p6-icon-button w-9 shrink-0 px-0 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}>{children}</button>;
}
