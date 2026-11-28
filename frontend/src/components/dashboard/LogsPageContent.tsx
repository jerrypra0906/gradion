'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PenLine, Plus } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { DashboardPageHeader } from '@/components/dashboard/DashboardPageHeader';
import { ActivityLogEntryBody } from '@/components/dashboard/ActivityLogEntryBody';
import { getCreatorBadgeClass, getLogStatusBadgeClass } from '@/components/dashboard/dashboardBadges';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/hooks/useTranslation';
import { apiClient, ApiResponse, Child, ParentLog } from '@/lib/api';
import { isClinicalStaff } from '@/lib/roles';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

export function LogsPageContent() {
  const { user } = useAuthStore();
  const { t, language } = useTranslation();
  const [logs, setLogs] = useState<ParentLog[]>([]);
  const [children, setChildren] = useState<Child[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [childFilterId, setChildFilterId] = useState<string>('all');

  useEffect(() => {
    if (user) {
      fetchLogs();
      fetchChildren();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, childFilterId]);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      setError('');
      const params = childFilterId !== 'all' ? `?child_id=${encodeURIComponent(childFilterId)}` : '';
      const response = await apiClient.get<ApiResponse<ParentLog[]>>(`/parent-logs${params}`);
      if (response.data.success) {
        setLogs(response.data.data || []);
      } else {
        setError(response.data.error || 'Failed to load logs');
      }
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined;
      setError(message || 'Failed to load logs');
    } finally {
      setLoading(false);
    }
  };

  const fetchChildren = async () => {
    try {
      const resp = await apiClient.get<ApiResponse<Child[]>>('/children');
      if (resp.data.success) {
        setChildren(resp.data.data || []);
      }
    } catch {
      // Non-blocking: logs list can still work without this dropdown.
    }
  };

  if (!user) return null;

  const pageTitle = user.role === 'parent' ? t('myLogs') : t('activityLogs');
  const pageSubtitle =
    user.role === 'parent'
      ? 'Lihat semua catatan aktivitas anak Anda'
      : isClinicalStaff(user.role)
        ? 'Lihat catatan aktivitas untuk anak yang ditugaskan'
        : 'Lihat semua catatan aktivitas';

  const id = language === 'id';
  const statusLabel = (st: string) =>
    ({
      pending: id ? 'Menunggu tinjauan' : 'Awaiting review',
      reviewed: id ? 'Ditinjau' : 'Reviewed',
      approved: id ? 'Disetujui' : 'Approved',
      rejected: id ? 'Perlu diperbaiki' : 'Needs changes',
    })[st] ?? st;
  // "20 menit" reads better than "0.33 jam" (README: hours in words).
  const fmtDuration = (h: number) => {
    if (h < 1) return `${Math.max(1, Math.round(h * 60))} ${id ? 'menit' : 'min'}`;
    const v = h % 1 === 0 ? String(h) : String(Number(h.toFixed(1))).replace('.', id ? ',' : '.');
    return `${v} ${id ? 'jam' : 'h'}`;
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl space-y-4 lg:space-y-6">
        <DashboardPageHeader
          title={user.role === 'parent' ? (id ? 'Catatan saya' : 'My notes') : pageTitle}
          subtitle={user.role === 'parent' ? (id ? 'Semua catatan aktivitas anak Anda.' : "All your children's activity notes.") : pageSubtitle}
          action={
            user.role !== 'admin' ? (
              <Link href="/dashboard/logs/new">
                <Button size="sm">
                  <Plus className="h-4 w-4" aria-hidden />
                  {id ? 'Catat' : 'Log'}
                </Button>
              </Link>
            ) : undefined
          }
        />

        {/* Filter applies on change — no separate "Terapkan" button. */}
        <div>
          <label htmlFor="logChildFilter" className="mb-1.5 block text-sm font-bold text-g-navy">
            {id ? 'Tampilkan untuk' : 'Show for'}
          </label>
          <select
            id="logChildFilter"
            className="min-h-[52px] w-full rounded-[14px] border-2 border-g-line bg-white px-4 text-base text-g-navy outline-none focus:border-g-teal focus:ring-2 focus:ring-g-teal/30 lg:max-w-sm"
            value={childFilterId}
            onChange={(e) => setChildFilterId(e.target.value)}
          >
            <option value="all">{id ? 'Semua anak' : 'All children'}</option>
            {children.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div role="alert" className="rounded-2xl bg-g-amber-bg px-4 py-3 text-sm font-bold text-g-danger">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-[20px] border border-g-line bg-white" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="rounded-[20px] border border-g-line bg-white px-5 py-8 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-g-teal-bg">
              <PenLine className="h-7 w-7 text-g-teal-ink" aria-hidden />
            </div>
            <h2 className="font-display text-lg font-bold text-g-navy">
              {childFilterId === 'all'
                ? id ? 'Belum ada catatan aktivitas' : 'No activity notes yet'
                : id ? 'Belum ada catatan untuk anak ini' : 'No notes for this child'}
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-g-mut">
              {id
                ? 'Catat latihan di rumah, terapi, atau kegiatan sehari-hari. Catatan membantu terapis melihat perkembangan anak.'
                : 'Note home practice, therapy, or daily activities. Notes help the therapist see progress.'}
            </p>
            {user.role !== 'admin' && (
              <Link href="/dashboard/logs/new" className="mx-auto mt-5 block max-w-xs">
                <Button className="w-full">{id ? 'Buat catatan pertama' : 'Write the first note'}</Button>
              </Link>
            )}
          </div>
        ) : (
          <ul className="space-y-3">
            {logs.map((log) => {
              const hours = log.duration_hours ?? 3;
              return (
                <li key={log.id} className="rounded-[20px] border border-g-line bg-white p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/dashboard/logs/${log.id}/review`} className="min-w-0 flex-1">
                      <p className="font-display text-[17px] font-bold text-g-navy">
                        {log.child?.name ?? '—'} ·{' '}
                        {new Date(log.log_date).toLocaleDateString(id ? 'id-ID' : 'en-GB', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'short',
                        })}
                      </p>
                    </Link>
                    <span className="shrink-0 rounded-full bg-g-gray px-2.5 py-1 text-xs font-bold text-g-gray-ink">
                      {fmtDuration(hours)}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', getLogStatusBadgeClass(log.status))}>
                      {statusLabel(log.status)}
                    </span>
                    {log.aba_session_id && (
                      <span className="rounded-full bg-g-teal-bg px-2.5 py-1 text-xs font-bold text-g-teal-ink">
                        Program ABA
                      </span>
                    )}
                    {log.creator && user.role !== 'parent' && (
                      <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', getCreatorBadgeClass(log.creator.role))}>
                        {log.creator.role}: {log.creator.name}
                      </span>
                    )}
                  </div>

                  <ActivityLogEntryBody log={log} language={id ? 'id' : 'en'} compact />

                  {log.behavior_notes && (
                    <p className="mt-3 line-clamp-3 whitespace-pre-line text-[15px] leading-relaxed text-g-body">
                      {log.behavior_notes}
                    </p>
                  )}

                  {log.therapist_comment && (
                    <div className="mt-3 rounded-2xl bg-g-teal-bg p-3">
                      <p className="text-xs font-bold uppercase tracking-[0.04em] text-g-teal-ink">
                        {id ? 'Komentar terapis' : 'Therapist comment'}
                      </p>
                      <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-g-body">{log.therapist_comment}</p>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link href={`/dashboard/logs/${log.id}/review`}>
                      <Button variant="outline" size="sm">
                        {id ? 'Lihat detail' : 'View details'}
                      </Button>
                    </Link>
                    {log.status === 'pending' && log.creator_id === user?.id && (
                      <Link href={`/dashboard/logs/${log.id}/edit`}>
                        <Button variant="outline" size="sm">
                          {id ? 'Ubah' : 'Edit'}
                        </Button>
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </DashboardLayout>
  );
}
