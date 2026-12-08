import React from "react";

interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: React.ReactNode;
  accent?: "gold" | "espresso" | "emerald" | "rose" | "amber";
  badge?: string;
}

const ACCENT_STYLES: Record<string, string> = {
  gold: "bg-gold-100 text-gold-700 border-gold-300/70",
  espresso: "bg-espresso-900 text-gold-300 border-espresso-800",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
  rose: "bg-rose-50 text-rose-700 border-rose-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
};

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  accent = "gold",
  badge,
}) => {
  return (
    <div className="estella-card p-5 flex items-start justify-between gap-4 hover:border-gold-400/70 transition-all">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-espresso-500 truncate">
            {title}
          </p>
          {badge && (
            <span className="inline-flex items-center rounded-full bg-gold-100 px-2 py-0.5 text-[10px] font-semibold text-gold-700">
              {badge}
            </span>
          )}
        </div>
        <p className="mt-2 text-2xl font-bold tracking-tight text-espresso-900 tabular-nums">
          {value}
        </p>
        {subtitle && <p className="mt-1 text-xs text-espresso-500">{subtitle}</p>}
      </div>
      <div className={`shrink-0 rounded-xl border p-2.5 ${ACCENT_STYLES[accent]}`}>
        {icon}
      </div>
    </div>
  );
};
