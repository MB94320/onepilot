import { TrendingDown, TrendingUp, Minus, LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type KPICardProps = {
  title: string;
  value: string;
  subtitle?: string;
  trend?: "up" | "down" | "neutral";
  trendValue?: string;
  icon?: LucideIcon;
  color?: "primary" | "green" | "amber" | "red" | "purple" | "blue";
  onClick?: () => void;
};

export default function KPICard({
  title,
  value,
  subtitle,
  trend,
  trendValue,
  icon: Icon,
  color = "primary",
  onClick,
}: KPICardProps) {
  const colors = {
    primary: "bg-indigo-500/10 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300",
    green: "bg-green-500/10 text-green-600 dark:text-green-400",
    amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    red: "bg-red-500/10 text-red-600 dark:text-red-400",
    purple: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
    blue: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  };

  const TrendIcon =
    trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;

  const trendColor =
    trend === "up"
      ? "text-green-500"
      : trend === "down"
      ? "text-red-500"
      : "text-slate-500";

  return (
    <div
      onClick={onClick}
      className={cn(
        "flex min-h-[108px] items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-200 dark:border-slate-700 dark:bg-slate-900",
        onClick && "cursor-pointer hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md"
      )}
    >
      <div className="flex shrink-0 items-center">
        <div className={cn("rounded-xl p-3", colors[color])}>
          {Icon && <Icon size={24} strokeWidth={1.9} />}
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2"><div className="text-2xl font-black leading-none tracking-tight text-slate-950 dark:text-white">{value}</div>{trendValue !== undefined && <div className={cn("flex items-center gap-1 text-xs font-medium", trendColor)}><TrendIcon size={12} /><span>{trendValue}</span></div>}</div>
        <div className="mt-1.5 text-sm font-black text-slate-900 dark:text-slate-100">{title}</div>
        {subtitle && <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</div>}
      </div>
    </div>
  );
}
