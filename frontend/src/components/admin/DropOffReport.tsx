'use client';

import { useState } from 'react';

export type Audience = 'customers' | 'parent' | 'visitor' | 'team';

export type EngagementReport = {
  totals: {
    views: number;
    visits: number;
    users: number;
    median_duration_ms: number;
    single_page_visits: number;
    bounce_rate_pct: number;
    ended_visits: number;
    dropped_off_visits: number;
    finished_visits: number;
    unidentified_visits: number;
  };
  pages: Array<{
    path: string;
    views: number;
    visits: number;
    median_duration_ms: number;
    drop_offs: number;
    finished: number;
    drop_off_rate_pct: number;
    share_pct: number;
    median_before_leaving_ms: number;
  }>;
};

type Page = EngagementReport['pages'][number];
type Sort = 'count' | 'rate' | 'visits';

/** A rate from a handful of visits is noise: rank and highlight only above this. */
const MIN_VISITS = 10;
const COLLAPSED_ROWS = 10;

const AUDIENCE_LABEL: Record<Audience, string> = {
  customers: 'Parents and visitors',
  parent: 'Parents only',
  visitor: 'Not signed in',
  team: 'Our team (admin, therapist)',
};

const PAGE_NAMES: Record<string, string> = {
  '/': 'Landing page',
  '/login': 'Sign in',
  '/register': 'Sign up',
  '/verify-email': 'Email verification',
  '/forgot-password': 'Forgot password',
  '/reset-password': 'Reset password',
  '/resources': 'Resources',
  '/dashboard': 'Home (after sign-in)',
  '/dashboard/children': 'Children list',
  '/dashboard/children/new': 'Add a child / first observation',
  '/dashboard/children/:id': 'Child profile',
  '/dashboard/children/:id/program': 'Program overview',
  '/dashboard/children/:id/aba-program': 'Weekly home program (practice)',
  '/dashboard/logs': 'Activity logs',
  '/dashboard/logs/new': 'New activity log',
  '/dashboard/logs/:id/edit': 'Edit activity log',
  '/dashboard/logs/:id/review': 'Activity log review',
  '/dashboard/reports': 'Reports',
  '/dashboard/profile': 'Profile and plan',
  '/dashboard/checkout': 'Checkout',
  '/dashboard/modules': 'Learning modules',
};

/** Pages where leaving usually means the visitor finished, not gave up. */
const NATURAL_END = new Set([
  '/dashboard/logs/:id/review',
  '/verify-email',
]);

function pageName(path: string): string {
  if (PAGE_NAMES[path]) return PAGE_NAMES[path];
  const words = path
    .replace(/^\/dashboard\/admin\//, 'Admin: ')
    .replace(/^\/(dashboard|cms)\//, '')
    .replace(/\/:(id|token)/g, ' (detail)')
    .replace(/[-/]/g, ' ')
    .trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : path;
}

/** "1m 20s" / "45s" — durations are far easier to scan than raw ms. */
export function formatDuration(ms: number): string {
  const total = Math.round((ms || 0) / 1000);
  if (total < 60) return `${total}s`;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

function rateStyle(p: Page): string {
  if (p.visits < MIN_VISITS) return 'bg-gray-100 text-gray-700';
  if (p.drop_off_rate_pct >= 50) return 'bg-red-100 text-red-800';
  if (p.drop_off_rate_pct >= 25) return 'bg-amber-100 text-amber-800';
  return 'bg-green-100 text-green-800';
}

function sortPages(pages: Page[], sort: Sort): Page[] {
  const enough = (p: Page) => (p.visits >= MIN_VISITS ? 1 : 0);
  return [...pages].sort((a, b) => {
    if (sort === 'visits') return b.visits - a.visits || b.drop_offs - a.drop_offs;
    if (sort === 'rate') {
      return (
        enough(b) - enough(a) ||
        b.drop_off_rate_pct - a.drop_off_rate_pct ||
        b.drop_offs - a.drop_offs
      );
    }
    return b.drop_offs - a.drop_offs || b.drop_off_rate_pct - a.drop_off_rate_pct;
  });
}

/** Admin › Analytics: where visits end, worst first. */
export function DropOffReport({
  report,
  loading,
  failed,
  audience,
  onAudienceChange,
}: {
  report: EngagementReport | null;
  loading: boolean;
  failed: boolean;
  audience: Audience;
  onAudienceChange: (next: Audience) => void;
}) {
  const [sort, setSort] = useState<Sort>('count');
  const [showAll, setShowAll] = useState(false);

  const totals = report?.totals;
  const pages = report ? sortPages(report.pages, sort) : [];
  const shown = showAll ? pages : pages.slice(0, COLLAPSED_ROWS);
  const maxDropOffs = Math.max(1, ...pages.map((p) => p.drop_offs));
  const worst = report
    ? sortPages(report.pages, 'count')
        .filter((p) => p.drop_offs > 0 && p.visits >= MIN_VISITS)
        .slice(0, 3)
    : [];

  const cards = [
    { label: 'Visits', value: totals?.visits ?? 0 },
    { label: 'Page views', value: totals?.views ?? 0 },
    { label: 'Signed-in users', value: totals?.users ?? 0 },
    { label: 'Typical time on a page', value: formatDuration(totals?.median_duration_ms ?? 0) },
    {
      label: 'Left after one page',
      value: `${totals?.bounce_rate_pct ?? 0}%`,
      hint: `${totals?.single_page_visits ?? 0} visits`,
    },
  ];

  const selectClass = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900';

  return (
    <>
      <div className={`grid grid-cols-2 gap-4 lg:grid-cols-5 ${loading ? 'opacity-60' : ''}`}>
        {cards.map((card) => (
          <div key={card.label} className="rounded-lg bg-white p-4 shadow">
            <div className="text-sm font-medium text-gray-600">{card.label}</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">{card.value}</div>
            {card.hint && <div className="mt-0.5 text-xs text-gray-600">{card.hint}</div>}
          </div>
        ))}
      </div>

      <section className="rounded-lg bg-white shadow" aria-busy={loading}>
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 px-5 py-4">
          <div className="max-w-xl">
            <h3 className="text-lg font-semibold text-gray-900">Where people leave</h3>
            <p className="text-sm text-gray-600">
              The last page of each visit. A visit ends after 30 minutes without activity.
              Leaving after a finished practice session is not counted as a drop-off.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="text-xs font-medium text-gray-700">
              <span className="mb-1 block">Who</span>
              <select
                value={audience}
                onChange={(e) => onAudienceChange(e.target.value as Audience)}
                className={selectClass}
              >
                {(Object.keys(AUDIENCE_LABEL) as Audience[]).map((a) => (
                  <option key={a} value={a}>
                    {AUDIENCE_LABEL[a]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-gray-700">
              <span className="mb-1 block">Sort by</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className={selectClass}
              >
                <option value="count">Most people left</option>
                <option value="rate">Highest drop-off rate</option>
                <option value="visits">Most visited</option>
              </select>
            </label>
          </div>
        </div>

        {failed ? (
          <p className="px-5 py-10 text-center text-sm text-red-700">
            Could not load this report. Change a filter or reload the page to try again.
          </p>
        ) : !report ? (
          <p className="px-5 py-10 text-center text-sm text-gray-600">Loading…</p>
        ) : pages.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-gray-600">
            No visits recorded for this filter.
          </p>
        ) : (
          <div className={loading ? 'opacity-60' : ''}>
            {totals && (
              <div className="border-b border-gray-200 px-5 py-4">
                <h4 className="mb-3 text-sm font-semibold text-gray-900">
                  How {totals.ended_visits} visits ended
                </h4>
                <dl className="grid gap-3 sm:grid-cols-3">
                  {[
                    {
                      label: 'Dropped off',
                      value: totals.dropped_off_visits,
                      hint: 'Ranked by page below.',
                      tone: 'border-red-200 bg-red-50 text-red-800',
                    },
                    {
                      label: 'Finished a practice session',
                      value: totals.finished_visits,
                      hint: 'They did what they came for.',
                      tone: 'border-green-200 bg-green-50 text-green-800',
                    },
                    {
                      label: 'No login recorded',
                      value: totals.unidentified_visits,
                      hint: 'Mostly the app reopened for a few seconds. Left out of the pages below.',
                      tone: 'border-gray-200 bg-gray-50 text-gray-800',
                    },
                  ].map((o) => (
                    <div key={o.label} className={`rounded-lg border p-3 ${o.tone}`}>
                      <dt className="text-sm font-medium">{o.label}</dt>
                      <dd className="mt-0.5 text-2xl font-bold tabular-nums">{o.value}</dd>
                      <dd className="mt-0.5 text-xs text-gray-700">{o.hint}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {worst.length > 0 && (
              <div className="border-b border-gray-200 px-5 py-4">
                <h4 className="mb-3 text-sm font-semibold text-gray-900">Biggest drop-off points</h4>
                <ol className="grid gap-3 lg:grid-cols-3">
                  {worst.map((p, i) => (
                    <li key={p.path} className="rounded-lg border border-red-200 bg-red-50 p-4">
                      <div className="text-sm font-semibold text-gray-900">
                        {i + 1}. {pageName(p.path)}
                      </div>
                      <div className="mt-1 text-2xl font-bold text-red-800">
                        {p.drop_offs} <span className="text-sm font-medium">dropped off here</span>
                      </div>
                      <p className="mt-1 text-sm text-gray-700">
                        {p.drop_off_rate_pct}% of the {p.visits} visits that opened it, and{' '}
                        {p.share_pct}% of all drop-offs. They typically left after{' '}
                        {formatDuration(p.median_before_leaving_ms)}.
                      </p>
                      {NATURAL_END.has(p.path) && (
                        <p className="mt-2 text-xs text-gray-700">
                          Partly expected: people often finish what they came for here.
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr className="text-left text-xs font-medium text-gray-600">
                    <th className="px-5 py-2">Page</th>
                    <th className="px-4 py-2">Dropped off here</th>
                    <th className="px-4 py-2">Drop-off rate</th>
                    <th className="px-4 py-2 text-right">Finished practice</th>
                    <th className="px-4 py-2 text-right">Visits</th>
                    <th className="whitespace-nowrap px-4 py-2 text-right">Time before leaving</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {shown.map((p) => (
                    <tr key={p.path}>
                      <td className="px-5 py-2.5">
                        <div className="text-sm font-medium text-gray-900">{pageName(p.path)}</div>
                        <div className="font-mono text-xs text-gray-500">{p.path}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="w-8 text-right text-sm font-semibold tabular-nums text-gray-900">
                            {p.drop_offs}
                          </span>
                          <span className="h-2 w-28 rounded bg-gray-100" aria-hidden="true">
                            <span
                              className="block h-2 rounded bg-red-500"
                              style={{ width: `${(p.drop_offs / maxDropOffs) * 100}%` }}
                            />
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-sm">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${rateStyle(p)}`}
                        >
                          {p.drop_off_rate_pct}%
                        </span>
                        {p.visits < MIN_VISITS && (
                          <span className="ml-2 text-xs text-gray-500">few visits</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right text-sm tabular-nums text-gray-800">
                        {p.finished || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right text-sm tabular-nums text-gray-800">
                        {p.visits}
                      </td>
                      <td className="px-4 py-2.5 text-right text-sm tabular-nums text-gray-800">
                        {p.drop_offs ? formatDuration(p.median_before_leaving_ms) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 px-5 py-3">
              <p className="text-xs text-gray-600">
                Drop-off rate: red is 50% or more, amber 25% or more. Pages with under {MIN_VISITS}{' '}
                visits stay grey.
              </p>
              {pages.length > COLLAPSED_ROWS && (
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  {showAll ? 'Show top 10' : `Show all ${pages.length} pages`}
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </>
  );
}
