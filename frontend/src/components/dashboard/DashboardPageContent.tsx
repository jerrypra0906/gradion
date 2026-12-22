'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Calendar,
  ClipboardList,
  Clock,
  PenLine,
  Play,
  Plus,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { DashboardStatCard } from '@/components/dashboard/DashboardStatCard';
import { DashboardSectionCard } from '@/components/dashboard/DashboardSectionCard';
import { getRoleBadgeClass } from '@/components/dashboard/dashboardBadges';
import { DashboardTour } from '@/components/dashboard/DashboardTour';
import { ChildDraftResumeCard, useChildDraftSummary } from '@/components/dashboard/ChildDraftResumeCard';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/hooks/useTranslation';
import { apiClient, Child, Session, ParentLog, ApiResponse } from '@/lib/api';
import { isClinicalOrAdmin, isClinicalStaff } from '@/lib/roles';
import { useAuthStore } from '@/store/authStore';
import { canAccessPage } from '@/lib/pageAccess';
import { cn, humanHours } from '@/lib/utils';

/** Per-child weekly program scores + practice hours, for the dashboard. */
type AbaDashboardChild = {
  child_id: number;
  child_name: string;
  hours_target: number;
  hours_executed: number;
  week: { id: number; week_start: string; review_status: string } | null;
  awaiting_review: boolean;
  programs: Array<{
    program_id: string;
    program_name: string;
    executions: number;
    trials: number;
    score_pct: number | null;
  }>;
  avg_score_pct: number | null;
  /** Rough length of one day's guided practice. */
  session_minutes: number | null;
  /** Sessions left before the next-stage program is generated. */
  sessions_to_gate: number | null;
  blocking_program_name: string | null;
  gate_mode: 'advance' | 'reinforce' | null;
  /** Mon…Sun: which days this week already have a completed session. */
  practice_days: boolean[] | null;
};

const DAY_LABELS = {
  id: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
} as const;

/** "3" not "3.00", but keeps a meaningful fraction like 2.5. */
export function DashboardPageContent() {
  const { user } = useAuthStore();
  const { t, language } = useTranslation();
  const [children, setChildren] = useState<Child[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [pendingLogs, setPendingLogs] = useState<ParentLog[]>([]);
  const [abaSummary, setAbaSummary] = useState<AbaDashboardChild[]>([]);
  const [loading, setLoading] = useState(true);
  const [showTour, setShowTour] = useState(false);
  const childDraft = useChildDraftSummary(user?.role === 'parent' ? user.id : null);

  useEffect(() => {
    if (user) {
      fetchData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // The tour no longer owns the only button above the fold. It runs once for a
  // new account, and after that lives behind Profile → "Lihat tur lagi", which
  // links back here with ?tour=1.
  useEffect(() => {
    if (!user) return;
    try {
      const replay = new URLSearchParams(window.location.search).get('tour') === '1';
      if (replay) {
        window.localStorage.removeItem('lk_has_seen_dashboard_tour');
        window.history.replaceState(null, '', window.location.pathname);
        setShowTour(true);
        return;
      }
      if (!window.localStorage.getItem('lk_has_seen_dashboard_tour')) setShowTour(true);
    } catch {
      // Private mode / blocked storage — simply skip the tour.
    }
  }, [user]);

  const fetchData = async () => {
    if (!user) return;

    try {
      setLoading(true);
      const promises: Promise<{ data: ApiResponse<unknown> }>[] = [
        apiClient.get<ApiResponse<Child[]>>('/children'),
      ];

      if (isClinicalOrAdmin(user.role)) {
        // A page switched off for this role (Admin › Role access) answers 403.
        const none = Promise.resolve({ data: { success: true, data: [] } });
        promises.push(
          canAccessPage(user, 'sessions') ? apiClient.get<ApiResponse<Session[]>>('/sessions') : none,
          canAccessPage(user, 'logs') ? apiClient.get<ApiResponse<ParentLog[]>>('/parent-logs?status=pending') : none,
        );
      }

      const results = await Promise.all(promises);

      if (results[0].data.success) {
        setChildren((results[0].data.data as Child[]) || []);
      }
      if (isClinicalOrAdmin(user.role)) {
        if (results[1]?.data.success && results[1].data.data) {
          setSessions((results[1].data.data as Session[]).slice(0, 5));
        }
        if (results[2]?.data.success && results[2].data.data) {
          setPendingLogs((results[2].data.data as ParentLog[]) || []);
        }
      }
      // Weekly program scores + practice hours for each child (one request).
      try {
        const summary = await apiClient.get<ApiResponse<{ children: AbaDashboardChild[] }>>(
          '/aba-program/summary',
        );
        if (summary.data.success) {
          setAbaSummary(summary.data.data?.children || []);
        }
      } catch {
        // Non-fatal: the section simply stays empty.
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  // Only children actually running a program count toward the headline hours —
  // otherwise children without a plan inflate the target with hours nobody owes.
  const practising = abaSummary.filter((r) => r.week !== null || r.awaiting_review);
  const totalHoursTarget = practising.reduce((sum, r) => sum + r.hours_target, 0);
  const totalHoursExecuted = practising.reduce((sum, r) => sum + r.hours_executed, 0);
  // "Weekly home program" should actually start the program, not just browse:
  // when exactly one child has a runnable program, deep-link to that child and
  // open the start chooser. Otherwise the parent has to pick a child first.
  const runnable = abaSummary.filter((r) => r.week !== null && r.programs.length > 0);
  // Straight to the weekly program, not the child's file. Landing on the child
  // page meant opening with stats, the observation checklist and the activity
  // log while the session tried to start behind them.
  const weeklyProgramHref =
    runnable.length === 1
      ? `/dashboard/children/${runnable[0].child_id}/program`
      : runnable.length > 1
        ? '/dashboard/children'
        : children.length === 1
          ? `/dashboard/children/${children[0].id}`
          : '/dashboard/children';
  /** The one thing a parent opened the app to do, when there is exactly one. */
  const todaysChild = runnable.length === 1 ? runnable[0] : null;

  if (!user) return null;

  const handleFinishTour = () => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('lk_has_seen_dashboard_tour', 'true');
      } catch {
        // ignore
      }
    }
    setShowTour(false);
  };

  const id = language === 'id';
  const hour = new Date().getHours();
  const greeting = id
    ? hour < 11 ? 'Selamat pagi,' : hour < 15 ? 'Selamat siang,' : hour < 19 ? 'Selamat sore,' : 'Selamat malam,'
    : hour < 12 ? 'Good morning,' : hour < 18 ? 'Good afternoon,' : 'Good evening,';
  const isParent = user.role === 'parent';
  const firstTime = isParent && !loading && children.length === 0;
  const weekPct = totalHoursTarget > 0 ? Math.min(100, Math.round((totalHoursExecuted / totalHoursTarget) * 100)) : 0;
  const programRows = abaSummary.filter((r) => r.week !== null || r.awaiting_review);

  return (
    <DashboardLayout>
      <div className="space-y-4 lg:space-y-6">
        {/* Greeting: one line, then straight to today's practice. */}
        <section className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div>
            <p className="text-sm text-g-mut">{firstTime ? (id ? 'Selamat datang di Gradion,' : 'Welcome to Gradion,') : greeting}</p>
            <h1 className="font-display text-[22px] font-extrabold leading-tight text-g-navy lg:text-[28px]">
              {user.name}
            </h1>
          </div>
          {!isParent && (
            <span
              className={cn(
                'inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold capitalize',
                getRoleBadgeClass(user.role),
              )}
            >
              {user.role}
            </span>
          )}
        </section>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-40 animate-pulse rounded-[20px] border border-g-line bg-white" />
            ))}
          </div>
        ) : firstTime ? (
          /* ---------- B1 · first visit: no child yet ---------- */
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5 lg:gap-6">
            <section className="rounded-[22px] bg-g-navy p-5 text-white lg:col-span-3 lg:p-8">
              <h2 className="font-display text-[22px] font-extrabold leading-snug lg:text-[28px]">
                {childDraft
                  ? id
                    ? `Lanjutkan ${childDraft.step === 3 ? 'asesmen awal' : 'data'} ${childDraft.name || 'anak'}`
                    : `Continue ${childDraft.name || 'your child'}'s ${childDraft.step === 3 ? 'first assessment' : 'profile'}`
                  : id
                    ? 'Siapkan program pertama anak Anda'
                    : "Set up your child's first program"}
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-g-navy-soft">
                {childDraft
                  ? id
                    ? 'Jawaban Anda sudah tersimpan. Lanjutkan dari pertanyaan terakhir yang Anda isi.'
                    : 'Your answers are saved. Pick up at the last question you answered.'
                  : id
                    ? 'Kenalkan anak dan jawab asesmen awal (± 8 menit, bisa dicicil). Gradion lalu menyusun program latihan pertama untuk Anda.'
                    : 'Introduce your child and answer the first assessment (about 8 minutes, you can pause). Gradion then builds your first practice program.'}
              </p>
              <Link href="/dashboard/children/new" className="mt-5 block lg:max-w-xs">
                <Button variant="amber" className="w-full">
                  {childDraft
                    ? id
                      ? childDraft.step === 3
                        ? 'Lanjutkan asesmen'
                        : 'Lanjutkan'
                      : childDraft.step === 3
                        ? 'Continue assessment'
                        : 'Continue'
                    : id
                      ? 'Kenalkan anak'
                      : 'Introduce your child'}
                </Button>
              </Link>
            </section>
            <section className="lg:col-span-2">
              <h2 className="mb-3 font-display text-[17px] font-bold text-g-navy">
                {id ? 'Perjalanan Anda di Gradion' : 'Your path in Gradion'}
              </h2>
              <ol className="space-y-2.5">
                {[
                  [id ? 'Kenalkan anak' : 'Introduce your child', id ? '± 1 menit' : 'about 1 min'],
                  [id ? 'Asesmen awal' : 'First assessment', id ? '22 pertanyaan ketuk · ± 6 menit · bisa dicicil' : '22 tap questions · about 6 min · can pause'],
                  [
                    id ? 'Program latihan pertama' : 'First practice program',
                    id
                      ? 'Disusun dari jawaban Anda, diperiksa tim klinis · 1–2 hari kerja'
                      : 'Built from your answers, checked by the clinical team · 1–2 working days',
                  ],
                ].map(([title, sub], i) => {
                  const current = childDraft?.step === 3 ? 1 : 0;
                  return (
                  <li
                    key={title}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl border bg-white p-4',
                      i === current ? 'border-2 border-g-amber' : 'border-g-line',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-sm font-extrabold',
                        i < current
                          ? 'bg-g-teal-ink text-white'
                          : i === current
                            ? 'bg-g-amber text-g-navy'
                            : 'bg-g-gray text-g-gray-ink',
                      )}
                    >
                      {i < current ? '✓' : i + 1}
                    </span>
                    <div>
                      <p className="font-bold text-g-navy">{title}</p>
                      <p className="text-sm text-g-mut">{sub}</p>
                    </div>
                  </li>
                  );
                })}
              </ol>
            </section>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
            {/* ---------- main column ---------- */}
            <div className="space-y-4 lg:col-span-2 lg:space-y-6">
              {isParent && childDraft && <ChildDraftResumeCard draft={childDraft} language={language} />}
              {isParent && todaysChild && (
                <section className="flex flex-col gap-3 rounded-[22px] bg-g-navy p-5 text-white lg:p-7">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-bold uppercase tracking-[0.04em] text-[#BFE9E2]">
                      {id ? 'Latihan hari ini' : "Today's practice"} · {todaysChild.child_name}
                    </span>
                    {todaysChild.session_minutes ? (
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-g-teal px-2.5 py-1 text-xs font-bold text-g-navy">
                        ± {todaysChild.session_minutes} {id ? 'menit' : 'min'}
                      </span>
                    ) : null}
                  </div>
                  <h2 className="font-display text-[19px] font-bold leading-snug lg:text-2xl">
                    {todaysChild.programs[0]?.program_name ?? todaysChild.child_name}
                  </h2>
                  <p className="text-sm text-g-navy-soft">
                    {todaysChild.programs.length} {id ? 'program hari ini. Boleh berhenti kapan saja, setiap trial tetap tercatat.' : 'programs today. Stop any time; every trial is saved.'}
                  </p>
                  <Link href={weeklyProgramHref} className="block lg:max-w-xs">
                    <Button variant="amber" className="w-full">
                      {id ? 'Mulai latihan' : 'Start practice'}
                    </Button>
                  </Link>
                  {/* The paper path stays one tap away. */}
                  <Link
                    href={`/dashboard/children/${todaysChild.child_id}/program?print=1`}
                    className="text-center text-sm font-bold text-[#BFE9E2] underline underline-offset-2 hover:text-white lg:text-left"
                  >
                    {id ? 'Pakai lembar cetak' : 'Use the printed sheet'}
                  </Link>
                </section>
              )}

              {/* Weekly home program — status per program, not a score. */}
              {programRows.length > 0 && (
                <section className="rounded-[20px] border border-g-line bg-white p-4 sm:p-6">
                  <div className="flex items-start justify-between gap-3 pb-1">
                    <h2 className="font-display text-[17px] font-bold text-g-navy">{t('abaProgramTitle')}</h2>
                    <Link href={weeklyProgramHref} className="shrink-0 text-sm font-bold text-g-teal-ink underline underline-offset-2">
                      {id ? 'Lihat semua' : 'View all'}
                    </Link>
                  </div>
                  {programRows.map((row) => {
                    const pct = row.hours_target > 0 ? Math.round((row.hours_executed / row.hours_target) * 100) : 0;
                    return (
                      <div key={row.child_id} className="mt-3">
                        {programRows.length > 1 && (
                          <div className="flex items-center justify-between gap-3 pt-2 text-sm">
                            <Link href={`/dashboard/children/${row.child_id}`} className="font-bold text-g-navy hover:text-g-teal-ink">
                              {row.child_name}
                            </Link>
                            <span className="text-g-mut">
                              {humanHours(row.hours_executed, language)} {id ? 'dari' : 'of'} {humanHours(row.hours_target, language)} ({pct}%)
                            </span>
                          </div>
                        )}
                        {row.awaiting_review ? (
                          <p className="mt-2 rounded-xl bg-g-amber-bg px-3 py-2.5 text-sm text-g-amber-ink">
                            {id ? 'Program mingguan sedang ditinjau tim Gradion.' : 'The weekly program is being reviewed by the Gradion team.'}
                          </p>
                        ) : row.programs.length === 0 ? (
                          <p className="mt-2 text-sm text-g-mut">{id ? 'Belum ada program mingguan.' : 'No weekly program yet.'}</p>
                        ) : (
                          <ul>
                            {row.programs.map((p, i) => {
                              const done = p.executions > 0;
                              const href = `/dashboard/children/${row.child_id}/program`;
                              return (
                                <li key={p.program_id} className="border-b border-g-line last:border-b-0">
                                  <Link href={href} className="flex items-center gap-3 py-3">
                                    <span
                                      className={cn(
                                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                                        i === 0 ? 'bg-g-amber-bg text-g-amber-ink' : 'bg-g-gray text-g-gray-ink',
                                      )}
                                    >
                                      <Play className="h-4 w-4" aria-hidden />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block font-bold text-g-navy">{p.program_name}</span>
                                      <span className="block text-sm text-g-mut">
                                        {id ? `Dijalankan ${p.executions}× minggu ini` : `Practised ${p.executions}× this week`}
                                      </span>
                                    </span>
                                    <span
                                      className={cn(
                                        'shrink-0 rounded-full px-2.5 py-1 text-xs font-bold',
                                        done ? 'bg-g-teal-bg text-g-teal-ink' : 'bg-g-gray text-g-gray-ink',
                                      )}
                                    >
                                      {done ? (id ? 'Sudah' : 'Done') : id ? 'Belum' : 'Not yet'}
                                    </span>
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </section>
              )}

              {/* Staff: quick actions and recent children stay, in the new card style. */}
              {!isParent && (
                <DashboardSectionCard title={t('quickActions')}>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {isClinicalStaff(user.role) && (
                      <>
                        <Link href="/dashboard/logs/new">
                          <Button className="w-full">
                            <Plus className="h-4 w-4" aria-hidden />
                            {t('recordSession')}
                          </Button>
                        </Link>
                        {pendingLogs.length > 0 && (
                          <Link href="/dashboard/logs?status=pending">
                            <Button variant="outline" className="w-full">
                              <ClipboardList className="h-4 w-4" aria-hidden />
                              {t('reviewLogs')} ({pendingLogs.length})
                            </Button>
                          </Link>
                        )}
                      </>
                    )}
                    {user.role === 'admin' && (
                      <Link href="/dashboard/admin/analytics">
                        <Button className="w-full">
                          <Sparkles className="h-4 w-4" aria-hidden />
                          {t('analytics')}
                        </Button>
                      </Link>
                    )}
                    <Link href="/dashboard/modules">
                      <Button variant="outline" className="w-full">
                        <BookOpen className="h-4 w-4" aria-hidden />
                        {t('modules')}
                      </Button>
                    </Link>
                  </div>
                </DashboardSectionCard>
              )}

              {!isParent && children.length > 0 && (
                <DashboardSectionCard
                  title={t('children')}
                  noPadding
                  action={
                    children.length > 5 ? (
                      <Link href="/dashboard/children" className="text-sm font-bold text-g-teal-ink underline underline-offset-2">
                        {t('viewAll')}
                      </Link>
                    ) : undefined
                  }
                >
                  <div className="mt-2 divide-y divide-g-line">
                    {children.slice(0, 5).map((child) => (
                      <Link
                        key={child.id}
                        href={`/dashboard/children/${child.id}`}
                        className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-g-bg sm:px-6"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-g-navy">{child.name}</p>
                          {child.parent && (
                            <p className="truncate text-sm text-g-mut">
                              {child.parent.name}
                              {child.parent.email ? ` · ${child.parent.email}` : ''}
                            </p>
                          )}
                        </div>
                        <span className="hidden shrink-0 text-sm text-g-mut sm:block">{child.diagnosis || t('noDiagnosis')}</span>
                      </Link>
                    ))}
                  </div>
                </DashboardSectionCard>
              )}
            </div>

            {/* ---------- side column ---------- */}
            <div className="space-y-4 lg:space-y-6">
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-1 lg:gap-4">
                <DashboardStatCard
                  value={children.length}
                  label={isParent ? (id ? 'Anak saya' : 'My children') : t('children')}
                  icon={Users}
                  href="/dashboard/children"
                />
                {isParent ? (
                  <div className="rounded-[20px] border border-g-line bg-white p-4 sm:p-5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-g-amber-bg">
                      <Clock className="h-5 w-5 text-g-amber-ink" aria-hidden />
                    </span>
                    <p className="mt-3 font-display text-[24px] font-extrabold leading-none text-g-navy">
                      {humanHours(totalHoursExecuted, language)}
                    </p>
                    <p className="mt-1.5 text-sm text-g-mut">
                      {id
                        ? `Latihan minggu ini · target ${humanHours(totalHoursTarget, language)}`
                        : `Practice this week · target ${humanHours(totalHoursTarget, language)}`}
                    </p>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-g-line">
                      <div
                        className="h-full rounded-full bg-g-teal"
                        style={{ width: `${Math.max(weekPct, 2)}%` }}
                        role="progressbar"
                        aria-valuenow={weekPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      />
                    </div>
                  </div>
                ) : (
                  isClinicalStaff(user.role) && (
                    <DashboardStatCard
                      value={pendingLogs.length}
                      label={t('pendingLogs')}
                      icon={ClipboardList}
                      accent="gold"
                      href={pendingLogs.length > 0 ? '/dashboard/logs?status=pending' : undefined}
                    />
                  )
                )}
                {isClinicalStaff(user.role) && (
                  <DashboardStatCard value={sessions.length} label={t('recentSessions')} icon={Calendar} accent="navy" />
                )}
              </div>

              {/* "Did we practise today?" — one dot per day. */}
              {isParent && todaysChild?.practice_days && (
                <section className="rounded-[20px] border border-g-line bg-white p-4 sm:p-5">
                  <p className="text-sm text-g-navy">
                    {id ? 'Minggu ini latihan ' : 'This week: practised '}
                    <strong>
                      {todaysChild.practice_days.filter(Boolean).length} {id ? 'dari 7 hari' : 'of 7 days'}
                    </strong>
                  </p>
                  <div className="mt-3 grid grid-cols-7 gap-1.5">
                    {todaysChild.practice_days.map((done, i) => (
                      <div key={i} className="min-w-0 text-center">
                        <div className="mb-1 text-[11px] text-g-mut">{DAY_LABELS[id ? 'id' : 'en'][i]}</div>
                        <div
                          className={cn('mx-auto h-2.5 rounded-full', done ? 'bg-g-teal' : 'bg-g-line')}
                          title={done ? (id ? 'Sudah latihan' : 'Practised') : ''}
                        />
                      </div>
                    ))}
                  </div>
                  {typeof todaysChild.sessions_to_gate === 'number' && todaysChild.sessions_to_gate > 0 && (
                    <p className="mt-3 text-sm leading-relaxed text-g-mut">
                      {id
                        ? `${todaysChild.sessions_to_gate} sesi lagi${todaysChild.blocking_program_name ? ` untuk ${todaysChild.blocking_program_name}` : ''}, lalu ${todaysChild.child_name} naik tahap.`
                        : `${todaysChild.sessions_to_gate} more sessions${todaysChild.blocking_program_name ? ` for ${todaysChild.blocking_program_name}` : ''}, then ${todaysChild.child_name} moves up a stage.`}
                    </p>
                  )}
                </section>
              )}

              {isParent && (
                <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-1">
                  <Link href="/dashboard/logs/new">
                    <Button variant="outline" size="sm" className="w-full">
                      <PenLine className="h-5 w-5" aria-hidden />
                      {id ? 'Catat aktivitas' : 'Log activity'}
                    </Button>
                  </Link>
                  <Link href="/dashboard/modules">
                    <Button variant="outline" size="sm" className="w-full">
                      <BookOpen className="h-5 w-5" aria-hidden />
                      {id ? 'Modul belajar' : 'Learning modules'}
                    </Button>
                  </Link>
                  {!todaysChild && (
                    <Link href={weeklyProgramHref} className="col-span-2 lg:col-span-1">
                      <Button size="sm" className="w-full">
                        <Target className="h-5 w-5" aria-hidden />
                        {t('abaProgramTitle')}
                      </Button>
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {showTour && <DashboardTour role={user.role} onFinish={handleFinishTour} />}
    </DashboardLayout>
  );
}
