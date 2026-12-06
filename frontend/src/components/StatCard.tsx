import type { ReactNode } from "react";
import { cn } from "../lib/cn";

interface StatCardProps {
  label: string;
  value: string;
  tone?: "neutral" | "positive" | "negative";
  icon: ReactNode;
  /** Texto curto abaixo do valor, como o que entra na conta. */
  hint?: string | undefined;
  action?: ReactNode;
}

export function StatCard({ label, value, tone = "neutral", icon, hint, action }: StatCardProps) {
  return (
    <article
      className={cn(
        "group rounded-3xl border border-transparent bg-white p-6 transition-all duration-200 ease-in-out hover:-translate-y-0.5 hover:border-slate-200 hover:shadow-xl",
        tone === "positive" && "bg-finn-lime text-finn-forest",
        tone === "negative" && "bg-rose-50 text-rose-900",
      )}
    >
      <div className="flex items-start justify-between">
        <span className="text-sm font-semibold opacity-70">{label}</span>
        <span className="grid size-10 place-items-center rounded-2xl bg-slate-900/8">{icon}</span>
      </div>
      <strong className="mt-7 block text-3xl font-semibold tracking-tight">{value}</strong>
      {(hint || action) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          {hint && <span className="opacity-70">{hint}</span>}
          {action}
        </div>
      )}
    </article>
  );
}
