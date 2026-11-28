import Link from 'next/link';
import { ChevronRight, User } from 'lucide-react';
import { Child } from '@/lib/api';
import { cn } from '@/lib/utils';

interface ChildCardProps {
  child: Child;
  ageLabel: string;
  diagnosisLabel: string;
  /** Label for the per-child AI token usage row. */
  tokenLabel: string;
  /**
   * AI token metering is billing data for staff. A parent can neither read nor
   * act on it, so it stays out of the parent's view — same rule as the child
   * page, where the token stat card was removed.
   */
  showTokens: boolean;
  /** AI tokens consumed by THIS child (from the usage ledger). */
  tokenUsed: number;
  /** The owner wallet's monthly limit; pass 0 to hide the share bar. */
  tokenLimit: number;
  /** Owning parent's name — shown so admins/therapists can identify the family. */
  parentLabel?: string | null;
  /** Parent view: this week's practice hours vs the child's weekly target. */
  practice?: { executed: number; target: number } | null;
  /** Parent view: short status chips (e.g. assessment done, sessions quota). */
  chips?: Array<{ label: string; tone: 'ok' | 'gray' | 'warn' }>;
}

function getTokenPercent(used: number, limit: number) {
  if (limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

function getTokenBarColor(percent: number) {
  if (percent >= 90) return 'bg-g-amber';
  return 'bg-[#2BBFAB]';
}

function formatTokenCount(value: number) {
  return value.toLocaleString('id-ID');
}

export function ChildCard({
  child,
  ageLabel,
  diagnosisLabel,
  tokenLabel,
  showTokens,
  tokenUsed,
  tokenLimit,
  parentLabel,
  practice,
  chips,
}: ChildCardProps) {
  const tokenPercent = getTokenPercent(tokenUsed, tokenLimit);
  const initial = child.name.charAt(0).toUpperCase();

  const practicePct =
    practice && practice.target > 0 ? Math.min(100, Math.round((practice.executed / practice.target) * 100)) : 0;
  const fmtH = (h: number) => (h % 1 === 0 ? String(h) : h.toFixed(1));

  return (
    <Link
      href={`/dashboard/children/${child.id}`}
      className="group block rounded-[20px] border border-g-line bg-white p-4 transition-colors hover:border-g-teal sm:p-5"
    >
      <div className="flex items-center gap-3.5">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-g-amber font-display text-lg font-extrabold text-g-navy"
          aria-hidden
        >
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-[17px] font-bold text-g-navy">{child.name}</h3>
          <p className="text-sm text-g-mut">
            {ageLabel} · {child.diagnosis || diagnosisLabel}
          </p>
          {parentLabel && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-g-mut">
              <User className="h-3.5 w-3.5 shrink-0 text-g-teal-ink" aria-hidden />
              <span className="truncate">{parentLabel}</span>
            </p>
          )}
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-g-mut transition-colors group-hover:text-g-teal-ink" aria-hidden />
      </div>

      {practice && (
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <span className="text-g-body">Latihan minggu ini</span>
            <span className="font-bold text-g-navy">
              {fmtH(practice.executed)} / {fmtH(practice.target)} jam
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-g-line">
            <div
              className="h-full rounded-full bg-g-teal"
              style={{ width: `${Math.max(practicePct, 2)}%` }}
              role="progressbar"
              aria-valuenow={practicePct}
              aria-valuemin={0}
              aria-valuemax={100}
            />
          </div>
        </div>
      )}

      {(child.is_active === false || (chips && chips.length > 0)) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {child.is_active === false && (
            <span className="rounded-full bg-g-amber-bg px-2.5 py-1 text-xs font-bold text-g-amber-ink">
              Nonaktif / Deactivated
            </span>
          )}
          {chips?.map((c) => (
            <span
              key={c.label}
              className={cn(
                'rounded-full px-2.5 py-1 text-xs font-bold',
                c.tone === 'ok' && 'bg-g-teal-bg text-g-teal-ink',
                c.tone === 'gray' && 'bg-g-gray text-g-gray-ink',
                c.tone === 'warn' && 'bg-g-amber-bg text-g-amber-ink',
              )}
            >
              {c.label}
            </span>
          ))}
        </div>
      )}

      <div className={cn('mt-4', !showTokens && 'hidden')}>
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="text-g-body">{tokenLabel}</span>
          <span className="font-bold text-g-navy">
            {tokenLimit > 0
              ? `${formatTokenCount(tokenUsed)} / ${formatTokenCount(tokenLimit)}`
              : formatTokenCount(tokenUsed)}
          </span>
        </div>
        {tokenLimit > 0 && (
          <div className="h-2 overflow-hidden rounded-full bg-g-line">
            <div
              className={cn('h-full rounded-full transition-all', getTokenBarColor(tokenPercent))}
              style={{ width: `${tokenPercent}%` }}
              role="progressbar"
              aria-valuenow={tokenPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${tokenPercent}% ${tokenLabel}`}
            />
          </div>
        )}
      </div>
    </Link>
  );
}
