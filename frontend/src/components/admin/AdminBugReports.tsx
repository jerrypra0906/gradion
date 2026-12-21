'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Image as ImageIcon, X } from 'lucide-react';
import { apiClient, ApiResponse, getApiErrorMessage } from '@/lib/api';

type Status = 'new' | 'in_progress' | 'resolved' | 'wont_fix';

type ListItem = {
  id: number;
  category: string;
  description: string;
  path: string | null;
  device: string | null;
  status: Status;
  role: string | null;
  created_at: string;
  has_screenshot: boolean;
  user: { id: number; name: string; email: string } | null;
};

type ListData = {
  total: number;
  open_total: number;
  counts: Record<Status, number>;
  reports: ListItem[];
};

type Breadcrumb =
  | { t: number; type: 'nav'; path: string }
  | { t: number; type: 'api'; method: string; url: string; status: number | null; ms: number | null }
  | { t: number; type: 'error'; message: string };

type Detail = ListItem & {
  page_url: string | null;
  session_id: string | null;
  admin_note: string | null;
  resolved_at: string | null;
  screenshot_deleted_at: string | null;
  context: (Record<string, unknown> & { breadcrumbs?: Breadcrumb[] }) | null;
  user: { id: number; name: string; email: string; role: string; phone_number: string | null } | null;
};

const CATEGORY: Record<string, string> = {
  not_working: 'Not working',
  error: 'Error message',
  display: 'Display',
  video: 'Video',
  other: 'Other',
};

const STATUS_LABEL: Record<Status, string> = {
  new: 'New',
  in_progress: 'In progress',
  resolved: 'Resolved',
  wont_fix: "Won't fix",
};

const STATUS_STYLE: Record<Status, string> = {
  new: 'bg-red-100 text-red-800',
  in_progress: 'bg-amber-100 text-amber-800',
  resolved: 'bg-green-100 text-green-800',
  wont_fix: 'bg-gray-100 text-gray-700',
};

type Filter = 'open' | 'all' | Status;

function fmt(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Admin › Analytics: problems reported by parents from the floating bug button. */
export function AdminBugReports({ rangeDays, rangeQuery }: { rangeDays: number; rangeQuery: string }) {
  const [filter, setFilter] = useState<Filter>('open');
  const [data, setData] = useState<ListData | null>(null);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // "Open" ignores the date range so nothing unresolved slips out of view.
      const qs =
        filter === 'open'
          ? 'days=365'
          : `days=${rangeDays}${rangeQuery ? `&${rangeQuery}` : ''}${filter !== 'all' ? `&status=${filter}` : ''}`;
      const res = await apiClient.get<ApiResponse<ListData>>(`/admin/bug-reports?${qs}`);
      if (res.data.success && res.data.data) {
        const d = res.data.data;
        if (filter === 'open') d.reports = d.reports.filter((r) => r.status === 'new' || r.status === 'in_progress');
        setData(d);
      }
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [filter, rangeDays, rangeQuery]);

  useEffect(() => {
    void load();
  }, [load]);

  // Deep link from the alert email: /dashboard/admin/analytics?bug=12#bug-reports
  useEffect(() => {
    const bug = new URLSearchParams(window.location.search).get('bug');
    if (bug && /^\d+$/.test(bug)) {
      setOpenId(Number(bug));
      document.getElementById('bug-reports')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  const filters: Array<{ key: Filter; label: string }> = [
    { key: 'open', label: `Open (${data?.open_total ?? '…'})` },
    { key: 'all', label: 'All in range' },
    { key: 'resolved', label: 'Resolved' },
    { key: 'wont_fix', label: "Won't fix" },
  ];

  return (
    <div id="bug-reports" className="scroll-mt-6 rounded-lg bg-white shadow">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Bug reports from users</h3>
          <p className="text-sm text-gray-600">
            Sent with the floating bug button. Each report includes a screenshot (unless the user removed it), the
            page, device, and the last pages, API calls and errors before the report. New reports email care@gradion.id.
            Screenshots are deleted after 90 days.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`rounded-full px-3 py-1 text-sm font-medium ${
                filter === f.key ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="px-5 py-10 text-center text-sm text-gray-500">Loading…</div>
      ) : !data || data.reports.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-green-700">
          {filter === 'open' ? 'No open bug reports. 🎉' : 'No bug reports in this range.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['#', 'Reported', 'From', 'Type', 'Problem', 'Page', 'Status'].map((h) => (
                  <th key={h} className="px-4 py-2 text-left text-xs font-medium uppercase text-gray-500">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {data.reports.map((r) => (
                <tr key={r.id} className="cursor-pointer hover:bg-gray-50" onClick={() => setOpenId(r.id)}>
                  <td className="px-4 py-2 text-sm font-semibold text-gray-900">{r.id}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-xs text-gray-600">{fmt(r.created_at)}</td>
                  <td className="px-4 py-2 text-sm text-gray-900">
                    <div className="font-medium">{r.user?.name || '—'}</div>
                    <div className="text-xs text-gray-500">{r.device || ''}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-sm text-gray-700">{CATEGORY[r.category] || r.category}</td>
                  <td className="max-w-sm px-4 py-2 text-sm text-gray-800">
                    <div className="flex items-center gap-1.5">
                      {r.has_screenshot && <ImageIcon className="h-4 w-4 shrink-0 text-gray-400" aria-label="Has screenshot" />}
                      <span className="truncate" title={r.description}>
                        {r.description}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-2 font-mono text-xs text-gray-700">{r.path || '—'}</td>
                  <td className="px-4 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[r.status]}`}>
                      {STATUS_LABEL[r.status]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {openId !== null && (
        <BugReportDetail
          id={openId}
          onClose={() => setOpenId(null)}
          onChanged={() => void load()}
        />
      )}
    </div>
  );
}

function BugReportDetail({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const [report, setReport] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('new');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    void (async () => {
      try {
        const res = await apiClient.get<ApiResponse<Detail>>(`/admin/bug-reports/${id}`);
        if (cancelled || !res.data.data) return;
        const d = res.data.data;
        setReport(d);
        setStatus(d.status);
        setNote(d.admin_note || '');
        if (d.has_screenshot) {
          const img = await apiClient.get(`/admin/bug-reports/${id}/screenshot`, { responseType: 'blob' });
          if (cancelled) return;
          objectUrl = URL.createObjectURL(img.data as Blob);
          setImgUrl(objectUrl);
        }
      } catch (e) {
        if (!cancelled) setError(getApiErrorMessage(e, 'Could not load the report.'));
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  const save = async () => {
    setSaving(true);
    setSaved(false);
    try {
      await apiClient.patch(`/admin/bug-reports/${id}`, { status, admin_note: note.trim() || null });
      setSaved(true);
      onChanged();
    } catch (e) {
      setError(getApiErrorMessage(e, 'Could not save.'));
    } finally {
      setSaving(false);
    }
  };

  const ctx = report?.context || {};
  const viewport = ctx.viewport as { width?: number; height?: number; dpr?: number } | undefined;
  const connection = ctx.connection as { type?: string; downlink?: number } | null | undefined;
  const crumbs = (report?.context?.breadcrumbs || []).slice().reverse();
  // Breadcrumb times are the device's clock, so measure against the device's capture time.
  const reportTime = ctx.captured_at ? Date.parse(String(ctx.captured_at)) : report ? Date.parse(report.created_at) : 0;

  const facts: Array<[string, string]> = report
    ? [
        ['Page', report.page_url || report.path || '—'],
        ['Page title', String(ctx.page_title || '—')],
        ['Device', report.device || '—'],
        ['Viewport', viewport ? `${viewport.width}×${viewport.height} @${viewport.dpr}x` : '—'],
        ['Browser', String(ctx.user_agent || '—')],
        ['Language', `${String(ctx.app_language || '—')} (browser ${String(ctx.language || '—')})`],
        ['Time zone', String(ctx.timezone || '—')],
        ['Network', `${ctx.online === false ? 'OFFLINE' : 'online'}${connection?.type ? ` · ${connection.type}` : ''}${connection?.downlink ? ` · ${connection.downlink} Mbps` : ''}`],
        ['Installed app', ctx.installed_app ? 'yes (home screen)' : 'no (browser)'],
        ['Session', report.session_id || '—'],
      ]
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4" onClick={onClose}>
      <div className="my-8 w-full max-w-5xl rounded-lg bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-gray-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Bug report #{id}
              {report && <span className="ml-2 text-sm font-normal text-gray-500">{CATEGORY[report.category] || report.category}</span>}
            </h2>
            {report && (
              <p className="text-sm text-gray-600">
                {new Date(report.created_at).toLocaleString()} ·{' '}
                {report.user ? (
                  <Link href={`/dashboard/admin/users/${report.user.id}`} className="text-blue-700 underline">
                    {report.user.name}
                  </Link>
                ) : (
                  'deleted user'
                )}
                {report.user && ` · ${report.user.email}`}
                {report.user?.phone_number && ` · ${report.user.phone_number}`}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-gray-500 hover:bg-gray-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && <p className="mx-6 mt-4 rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {!report && !error && <p className="px-6 py-10 text-center text-sm text-gray-500">Loading…</p>}

        {report && (
          <div className="grid gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <h3 className="text-sm font-semibold uppercase text-gray-500">What the user wrote</h3>
              <p className="mt-1 whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm text-gray-900">{report.description}</p>

              <h3 className="mt-5 text-sm font-semibold uppercase text-gray-500">Screenshot</h3>
              {imgUrl ? (
                <a href={imgUrl} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imgUrl} alt={`Screenshot for bug report ${id}`} className="mt-1 max-h-[520px] w-auto rounded-lg border border-gray-200" />
                </a>
              ) : (
                <p className="mt-1 text-sm text-gray-500">
                  {report.screenshot_deleted_at
                    ? `Deleted ${new Date(report.screenshot_deleted_at).toLocaleDateString()} (retention).`
                    : report.has_screenshot
                      ? 'Loading…'
                      : 'No screenshot (the user removed it, or the device could not take one).'}
                </p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold uppercase text-gray-500">Status</h3>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value as Status);
                    setSaved(false);
                  }}
                  className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
                >
                  {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void save()}
                  disabled={saving}
                  className="rounded-md bg-gray-900 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
                {saved && <span className="text-sm text-green-700">Saved</span>}
              </div>
              <textarea
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setSaved(false);
                }}
                rows={2}
                placeholder="Internal note (cause, fix, PR link…)"
                className="mt-2 w-full rounded-md border border-gray-300 p-2 text-sm"
              />

              <h3 className="mt-5 text-sm font-semibold uppercase text-gray-500">Page &amp; device</h3>
              <dl className="mt-1 divide-y divide-gray-100 text-sm">
                {facts.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[110px_minmax(0,1fr)] gap-2 py-1.5">
                    <dt className="text-gray-500">{k}</dt>
                    <dd className="break-words text-gray-900">{v}</dd>
                  </div>
                ))}
              </dl>

              <h3 className="mt-5 text-sm font-semibold uppercase text-gray-500">
                Before the report <span className="font-normal normal-case">(newest first)</span>
              </h3>
              {crumbs.length === 0 ? (
                <p className="mt-1 text-sm text-gray-500">No activity recorded.</p>
              ) : (
                <ol className="mt-1 max-h-72 space-y-1 overflow-y-auto rounded-lg bg-gray-50 p-2 font-mono text-xs">
                  {crumbs.map((c, i) => {
                    const ago = Math.max(0, Math.round((reportTime - c.t) / 1000));
                    const failed = c.type === 'error' || (c.type === 'api' && (c.status === null || c.status >= 400));
                    return (
                      <li key={i} className={failed ? 'text-red-700' : 'text-gray-700'}>
                        <span className="text-gray-400">-{ago}s </span>
                        {c.type === 'nav' && <>→ {c.path}</>}
                        {c.type === 'api' && (
                          <>
                            {c.method} {c.url} · {c.status ?? 'network error'}
                            {c.ms !== null ? ` · ${c.ms}ms` : ''}
                          </>
                        )}
                        {c.type === 'error' && <>⚠ {c.message}</>}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
