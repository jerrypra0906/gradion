import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface DashboardSectionCardProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  noPadding?: boolean;
}

/** White card, 20px radius, hairline border — the design's `.card`. */
export function DashboardSectionCard({
  title,
  subtitle,
  action,
  children,
  className,
  bodyClassName,
  noPadding,
}: DashboardSectionCardProps) {
  const hasHeader = title || subtitle || action;

  return (
    <section className={cn('rounded-[20px] border border-g-line bg-white', className)}>
      {hasHeader && (
        <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
          <div className="min-w-0">
            {title && <h2 className="font-display text-[17px] font-bold leading-snug text-g-navy">{title}</h2>}
            {subtitle && <p className="mt-1 text-sm text-g-mut">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={cn(!noPadding && 'px-4 py-4 sm:px-6 sm:py-5', bodyClassName)}>{children}</div>
    </section>
  );
}
