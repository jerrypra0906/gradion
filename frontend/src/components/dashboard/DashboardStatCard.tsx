import Link from 'next/link';
import { ReactNode } from 'react';
import { ChevronRight, LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DashboardStatCardProps {
  value: number | string;
  label: string;
  icon: LucideIcon;
  href?: string;
  accent?: 'teal' | 'gold' | 'navy';
  className?: string;
  /** Optional control rendered top-right (ignored when href is set). */
  action?: ReactNode;
}

const accentStyles = {
  teal: { iconBg: 'bg-g-teal-bg', icon: 'text-g-teal-ink', value: 'text-g-navy' },
  gold: { iconBg: 'bg-g-amber-bg', icon: 'text-g-amber-ink', value: 'text-g-navy' },
  navy: { iconBg: 'bg-g-gray', icon: 'text-g-navy', value: 'text-g-navy' },
} as const;

/** Design stat tile: tinted 40px icon, big Sora number, muted label. */
export function DashboardStatCard({
  value,
  label,
  icon: Icon,
  href,
  accent = 'teal',
  className,
  action,
}: DashboardStatCardProps) {
  const styles = accentStyles[accent];

  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', styles.iconBg)}>
          <Icon className={cn('h-5 w-5', styles.icon)} aria-hidden />
        </span>
        {href ? (
          <ChevronRight
            className="mt-2 h-5 w-5 flex-shrink-0 text-g-mut/60 transition-colors group-hover:text-g-teal-ink"
            aria-hidden
          />
        ) : (
          action || null
        )}
      </div>
      <p className={cn('mt-3 font-display text-[24px] font-extrabold leading-none', styles.value)}>{value}</p>
      <p className="mt-1.5 text-sm text-g-mut">{label}</p>
    </>
  );

  const cardClass = cn(
    'group rounded-[20px] border border-g-line bg-white p-4 transition-colors sm:p-5',
    href && 'cursor-pointer hover:border-g-teal',
    className,
  );

  if (href) {
    return (
      <Link href={href} className={cn('block', cardClass)}>
        {content}
      </Link>
    );
  }

  return <div className={cardClass}>{content}</div>;
}
