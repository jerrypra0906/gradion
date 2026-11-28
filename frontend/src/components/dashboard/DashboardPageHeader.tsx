import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DashboardPageHeaderProps {
  /** Kept for API compatibility; the plain design header no longer shows it. */
  icon?: LucideIcon;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}

/**
 * Plain page title, as in the design's top bars ("Anak", "Catatan saya",
 * "Laporan & grafik"): Sora heading, one muted line, and an optional navy
 * action on the right. The navy block is reserved for the one card that asks
 * the parent to act (today's practice), so page titles no longer compete with it.
 */
export function DashboardPageHeader({ title, subtitle, action, className }: DashboardPageHeaderProps) {
  return (
    <header className={cn('flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h1 className="font-display text-[22px] font-extrabold leading-tight text-g-navy lg:text-[28px]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-g-mut lg:text-[15px]">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}
