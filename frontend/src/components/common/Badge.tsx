import React from "react";

const TONES: Record<string, string> = {
  gold: "bg-gold-100 text-gold-700 border-gold-300",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  rose: "bg-rose-50 text-rose-700 border-rose-200",
  espresso: "bg-espresso-900 text-gold-200 border-espresso-800",
  neutral: "bg-cream-200 text-espresso-700 border-cream-300",
  sky: "bg-sky-50 text-sky-700 border-sky-200",
};

export const Badge: React.FC<{ children: React.ReactNode; tone?: keyof typeof TONES }> = ({
  children,
  tone = "neutral",
}) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TONES[tone] || TONES.neutral}`}
  >
    {children}
  </span>
);
