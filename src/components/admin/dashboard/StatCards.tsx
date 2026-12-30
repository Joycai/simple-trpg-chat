import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";

const accents = {
  primary: "text-primary bg-primary/10",
  success: "text-success bg-success/10",
  accent: "text-accent bg-accent/10",
  ai: "text-ai bg-ai/10",
};

interface KpiCardProps {
  href?: string;
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  subline: ReactNode;
  accent: keyof typeof accents;
  loading?: boolean;
}

export function KpiCard({ href, icon: Icon, label, value, subline, accent, loading }: KpiCardProps) {
  const card = "min-w-0 flex flex-col gap-2 bg-surface theme-border border border-border rounded-theme shadow-lg p-3 sm:p-4 tabular-nums";
  const content = (
    <>
      <div className="flex items-center gap-2 text-xs font-medium text-text-muted">
        <span className={`grid size-7 shrink-0 place-items-center rounded-theme ${accents[accent]}`}>
          <Icon className="size-4" aria-hidden />
        </span>
        {label}
        {href && <ArrowUpRight className="size-3.5 shrink-0 ml-auto text-text-dim group-hover:text-primary" aria-hidden />}
      </div>
      {loading ? (
        <div className="space-y-3 motion-safe:animate-pulse" aria-hidden>
          <div className="h-8 w-1/3 rounded bg-border/70" />
          <div className="h-3 w-5/6 rounded bg-border/50" />
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 min-h-9 text-3xl font-bold font-theme-display text-text [overflow-wrap:anywhere]">{value}</div>
          <div className="text-[11px] sm:text-xs text-text-muted [overflow-wrap:anywhere]">{subline}</div>
        </>
      )}
    </>
  );

  return href ? (
    <Link href={href} className={`${card} group transition-[border-color,transform] hover:border-primary/60 active:scale-[0.98]`}>
      {content}
    </Link>
  ) : (
    <div aria-busy={loading} className={card}>{content}</div>
  );
}
