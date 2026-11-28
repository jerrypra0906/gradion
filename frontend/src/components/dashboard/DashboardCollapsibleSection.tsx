'use client';

import { ReactNode, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DashboardCollapsibleSectionProps {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  defaultOpen?: boolean;
  bodyClassName?: string;
  children: ReactNode;
  className?: string;
}

export function DashboardCollapsibleSection({
  title,
  subtitle,
  action,
  defaultOpen = true,
  bodyClassName,
  children,
  className,
}: DashboardCollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      className={cn(
        'overflow-hidden rounded-[20px] border border-g-line bg-white',
        className,
      )}
    >
      <div className="flex items-start gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-start gap-3 text-left transition-colors hover:opacity-90"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
        >
          <div className="min-w-0 flex-1">
            <div className="font-display text-[17px] font-bold leading-snug text-g-navy">{title}</div>
            {subtitle && <p className="mt-1 text-sm text-g-mut">{subtitle}</p>}
          </div>
          <ChevronDown
            className={cn(
              'mt-1 h-5 w-5 shrink-0 text-g-mut transition-transform duration-200',
              open && 'rotate-180',
            )}
            aria-hidden
          />
        </button>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {open ? <div className={cn('px-4 py-4 sm:px-6 sm:py-5', bodyClassName)}>{children}</div> : <div className="h-4 sm:h-5" />}
    </section>
  );
}
