import type { Prisma } from '@prisma/client';

/**
 * Admin analytics days are Jakarta (WIB, UTC+7, no daylight saving) days, so
 * "today" starts at midnight for the reader rather than at 07:00.
 */
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type AnalyticsRange = { from: Date; to: Date; days: number };

/** Calendar date (YYYY-MM-DD) of an instant, in WIB. */
export function wibYmd(d: Date): string {
  return new Date(d.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Midnight WIB at the start of the day containing `d`. */
export function wibDayStart(d: Date): Date {
  return new Date(Date.parse(`${wibYmd(d)}T00:00:00.000Z`) - WIB_OFFSET_MS);
}

/** Midnight WIB on the 1st of the month containing `d`, shifted by `offset` months. */
export function wibMonthStart(d: Date, offset = 0): Date {
  const w = new Date(d.getTime() + WIB_OFFSET_MS);
  return new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth() + offset, 1) - WIB_OFFSET_MS);
}

/**
 * Optional `from`/`to` (YYYY-MM-DD, both inclusive) on the analytics endpoints,
 * returned as a half-open interval. Null when no usable range was given, so
 * callers fall back to all-time.
 */
export function parseAnalyticsRange(query: unknown): AnalyticsRange | null {
  const q = (query || {}) as { from?: string; to?: string };
  const parse = (s?: string) => {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const utc = new Date(`${s}T00:00:00.000Z`);
    // Reject dates that roll over, e.g. 2026-02-31.
    if (Number.isNaN(utc.getTime()) || utc.toISOString().slice(0, 10) !== s) return null;
    return utc.getTime() - WIB_OFFSET_MS;
  };
  const from = parse(q.from);
  const lastDay = parse(q.to);
  if (from === null || lastDay === null || lastDay < from) return null;
  const to = lastDay + DAY_MS;
  return { from: new Date(from), to: new Date(to), days: Math.round((to - from) / DAY_MS) };
}

/**
 * Someone counts as active when they opened the app signed in, wrote a log, or
 * ran a therapy session in the period.
 */
export function activeUserWhere(period: { gte: Date; lt?: Date }): Prisma.UserWhereInput {
  return {
    OR: [
      { analyticsPageViews: { some: { entered_at: period } } },
      { createdLogs: { some: { created_at: period } } },
      { sessions: { some: { date: period } } },
    ],
  };
}

/**
 * Rough USD cost per 1M ledger tokens, by feature. The ledger does not split
 * input from output, so these blend the model prices with each feature's usual
 * mix. Practice videos are charged a flat 3,500 tokens and cost about $0.035.
 */
const USD_PER_MILLION: Record<string, number> = {
  weekly_program: 5.6,
  program_video_analysis: 10,
  initial_assessment: 9,
  assessment_translation: 9,
  weekly_program_translation: 9,
};
const DEFAULT_USD_PER_MILLION = 5;

export function estimateAiCostUsd(rows: Array<{ feature: string; tokens: number }>): number {
  return rows.reduce(
    (sum, r) => sum + (r.tokens / 1_000_000) * (USD_PER_MILLION[r.feature] ?? DEFAULT_USD_PER_MILLION),
    0
  );
}
