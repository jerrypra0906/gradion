'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Activity, Clock, Coins, Plus, Search, UserPlus, Users } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { DashboardPageHeader } from '@/components/dashboard/DashboardPageHeader';
import { DashboardStatCard } from '@/components/dashboard/DashboardStatCard';
import { ChildCard } from '@/components/dashboard/ChildCard';
import { ChildDraftResumeCard, useChildDraftSummary } from '@/components/dashboard/ChildDraftResumeCard';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/hooks/useTranslation';
import { apiClient, AITokenWalletSummary, Child, ApiResponse } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { humanHours } from '@/lib/utils';

/** "4 tahun 8 bulan" — the design's age line, in words rather than a date. */
function formatChildAge(birthdate: string | undefined, language: string) {
  const id = language === 'id';
  if (!birthdate) return id ? 'Usia belum diisi' : 'Age not set';
  const b = new Date(birthdate);
  const now = new Date();
  let months = (now.getFullYear() - b.getFullYear()) * 12 + (now.getMonth() - b.getMonth());
  if (now.getDate() < b.getDate()) months -= 1;
  months = Math.max(0, months);
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (id) return y > 0 ? `${y} tahun${m ? ` ${m} bulan` : ''}` : `${m} bulan`;
  return y > 0 ? `${y} yr${m ? ` ${m} mo` : ''}` : `${m} mo`;
}

type PracticeRow = { child_id: number; hours_target: number; hours_executed: number };

export function ChildrenPageContent() {
  const { user } = useAuthStore();
  const { t, language } = useTranslation();
  const childDraft = useChildDraftSummary(user?.role === 'parent' ? user.id : null);
  const [children, setChildren] = useState<Child[]>([]);
  const [tokenWallet, setTokenWallet] = useState<AITokenWalletSummary | null>(null);
  const [practice, setPractice] = useState<Record<number, PracticeRow>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Admin list controls: status filter (deactivated children are only visible
  // to admins) and name sorting.
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'deactivated'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'name_asc' | 'name_desc'>('newest');
  // Search by child name or parent name/email (staff views only).
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (user) {
      fetchChildren();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const fetchChildren = async () => {
    try {
      setLoading(true);
      setError('');

      const [childrenRes, walletRes] = await Promise.all([
        apiClient.get<ApiResponse<Child[]>>('/children'),
        apiClient.get<
          ApiResponse<
            AITokenWalletSummary & {
              monthly_token_limit: number;
              current_token_usage: number;
              tokens_remaining: number;
            }
          >
        >('/ai-tokens/wallet').catch(() => null),
      ]);

      if (childrenRes.data.success) {
        setChildren(childrenRes.data.data || []);
      }

      // Parent view: hours practised vs weekly target, per child.
      if (user?.role === 'parent') {
        try {
          const summary = await apiClient.get<ApiResponse<{ children: PracticeRow[] }>>('/aba-program/summary');
          const rows = summary.data.data?.children || [];
          setPractice(Object.fromEntries(rows.map((r) => [r.child_id, r])));
        } catch {
          // Non-fatal: cards simply omit the practice bar.
        }
      }

      if (walletRes?.data.success && walletRes.data.data) {
        const wallet = walletRes.data.data;
        const limit = wallet.plan_monthly_token_limit ?? wallet.monthly_token_limit;
        setTokenWallet({
          monthly_token_limit: limit,
          current_token_usage: wallet.current_token_usage,
          tokens_remaining: wallet.tokens_remaining,
          plan_type: wallet.plan_type,
          plan_monthly_token_limit: wallet.plan_monthly_token_limit,
        });
      } else {
        setTokenWallet({
          monthly_token_limit: 0,
          current_token_usage: 0,
          tokens_remaining: 0,
        });
      }
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined;
      setError(message || 'Failed to fetch children');
    } finally {
      setLoading(false);
    }
  };

  const visibleChildren = useMemo(() => {
    let list = [...children];
    const query = search.trim().toLowerCase();
    if (query) {
      list = list.filter((c) =>
        [c.name, c.parent?.name, c.parent?.email].some((field) =>
          (field || '').toLowerCase().includes(query),
        ),
      );
    }
    if (statusFilter !== 'all') {
      list = list.filter((c) =>
        statusFilter === 'active' ? c.is_active !== false : c.is_active === false,
      );
    }
    if (sortBy === 'name_asc') {
      list.sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));
    } else if (sortBy === 'name_desc') {
      list.sort((a, b) => b.name.localeCompare(a.name, 'id', { sensitivity: 'base' }));
    }
    // 'newest' keeps the API order (created_at desc)
    return list;
  }, [children, statusFilter, sortBy, search]);

  if (!user) return null;

  const tokenUsed = tokenWallet?.current_token_usage ?? 0;
  const tokenLimit = tokenWallet?.monthly_token_limit ?? 0;
  const tokenPercent =
    tokenLimit > 0 ? Math.min(100, Math.round((tokenUsed / tokenLimit) * 100)) : 0;
  const canAddChild = user.role === 'parent';
  const isParentView = user.role === 'parent';
  const isAdminView = user.role === 'admin';
  // Non-parent viewers (admin/therapist) aggregate the children's own ledger
  // usage — their personal wallet is irrelevant to this list.
  const childTokensTotal = children.reduce((sum, c) => sum + (c.ai_tokens_used ?? 0), 0);
  const perChildTokenLabel = language === 'id' ? 'Token AI anak ini' : "This child's AI tokens";

  return (
    <DashboardLayout>
      <div className="space-y-4 lg:space-y-6">
        <DashboardPageHeader
          title={isParentView ? (language === 'id' ? 'Anak' : 'Children') : t('children')}
          subtitle={isParentView ? undefined : t('viewAssignedChildren')}
          action={
            canAddChild ? (
              <Link href="/dashboard/children/new">
                <Button size="sm">
                  <Plus className="h-4 w-4" aria-hidden />
                  {language === 'id' ? 'Tambah anak' : 'Add child'}
                </Button>
              </Link>
            ) : undefined
          }
        />

        {error && (
          <div role="alert" className="rounded-2xl bg-g-amber-bg px-4 py-3 text-sm font-bold text-g-danger">
            {error}
          </div>
        )}

        {childDraft && canAddChild && <ChildDraftResumeCard draft={childDraft} language={language} />}

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-[20px] border border-g-line bg-white" />
            ))}
          </div>
        ) : children.length === 0 && childDraft && canAddChild ? null : children.length === 0 ? (
          <div className="rounded-[20px] border border-g-line bg-white px-6 py-12 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-g-teal-bg">
              <UserPlus className="h-7 w-7 text-g-teal-ink" aria-hidden />
            </div>
            <h2 className="font-display text-xl font-bold text-g-navy">{t('noChildren')}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-g-mut">
              {user.role === 'parent'
                ? 'Kenalkan anak Anda dan isi asesmen awal. Gradion lalu menyusun program latihan pertama, diperiksa tim klinis dalam 1–2 hari kerja.'
                : 'Belum ada anak yang ditugaskan ke akun Anda.'}
            </p>
            {canAddChild && (
              <div className="mx-auto mt-6 max-w-xs">
                <Link href="/dashboard/children/new">
                  <Button variant="amber" className="w-full">
                    {language === 'id' ? 'Kenalkan anak' : 'Introduce your child'}
                  </Button>
                </Link>
              </div>
            )}
          </div>
        ) : (
          <>
            <section>
              <h2 className="sr-only">Ringkasan</h2>
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 lg:gap-4">
                <DashboardStatCard
                  value={children.length}
                  label={user.role === 'parent' ? (language === 'id' ? 'Anak saya' : 'My children') : t('children')}
                  icon={Users}
                  accent="teal"
                />
                {isParentView ? (
                  // AI token metering is billing data a parent cannot act on
                  // (README "Numbers to parents"), so the parent tile shows
                  // this week's practice instead of the design's token quota.
                  <DashboardStatCard
                    value={humanHours(
                      Object.values(practice).reduce((sum, r) => sum + r.hours_executed, 0),
                      language,
                    )}
                    label={`${language === 'id' ? 'Latihan minggu ini · target' : 'Practice this week · target'} ${humanHours(
                      Object.values(practice).reduce((sum, r) => sum + r.hours_target, 0),
                      language,
                    )}`}
                    icon={Clock}
                    accent="gold"
                  />
                ) : (
                  <>
                    <DashboardStatCard
                      value={childTokensTotal.toLocaleString('id-ID')}
                      label={
                        language === 'id'
                          ? 'Total token AI (semua anak)'
                          : 'Total AI tokens (all children)'
                      }
                      icon={Coins}
                      accent="gold"
                    />
                    <DashboardStatCard
                      value={
                        children.length > 0
                          ? Math.round(childTokensTotal / children.length).toLocaleString('id-ID')
                          : '0'
                      }
                      label={
                        language === 'id' ? 'Rata-rata token / anak' : 'Average tokens / child'
                      }
                      icon={Activity}
                      accent="navy"
                    />
                  </>
                )}
              </div>
            </section>

            <section>
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className={isParentView ? 'sr-only' : 'font-display text-[17px] font-bold text-g-navy'}>
                  {user.role === 'parent' ? t('myChildren') : t('children')}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {!isParentView && (
                    <div className="relative w-full sm:w-72">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#152354]/40"
                        aria-hidden
                      />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={
                          language === 'id'
                            ? 'Cari nama anak atau orang tua…'
                            : 'Search child or parent name…'
                        }
                        aria-label={
                          language === 'id'
                            ? 'Cari berdasarkan nama anak atau orang tua'
                            : 'Search by child or parent name'
                        }
                        className="w-full rounded-lg border border-[#E5E8EB] bg-white py-1.5 pl-9 pr-3 text-sm text-[#152354] placeholder:text-[#152354]/40 focus:border-[#2BBFAB] focus:outline-none focus:ring-2 focus:ring-[#2BBFAB]/30"
                      />
                    </div>
                  )}
                  {isAdminView && (
                    <select
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as 'all' | 'active' | 'deactivated')
                      }
                      aria-label={language === 'id' ? 'Filter status anak' : 'Filter child status'}
                      className="rounded-lg border border-[#E5E8EB] bg-white px-3 py-1.5 text-sm text-[#152354] focus:border-[#2BBFAB] focus:outline-none focus:ring-2 focus:ring-[#2BBFAB]/30"
                    >
                      <option value="all">{language === 'id' ? 'Semua status' : 'All statuses'}</option>
                      <option value="active">{language === 'id' ? 'Aktif' : 'Activated'}</option>
                      <option value="deactivated">
                        {language === 'id' ? 'Nonaktif' : 'Deactivated'}
                      </option>
                    </select>
                  )}
                  {isAdminView && (
                    <select
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(e.target.value as 'newest' | 'name_asc' | 'name_desc')
                      }
                      aria-label={language === 'id' ? 'Urutkan anak' : 'Sort children'}
                      className="rounded-lg border border-[#E5E8EB] bg-white px-3 py-1.5 text-sm text-[#152354] focus:border-[#2BBFAB] focus:outline-none focus:ring-2 focus:ring-[#2BBFAB]/30"
                    >
                      <option value="newest">{language === 'id' ? 'Terbaru' : 'Newest'}</option>
                      <option value="name_asc">
                        {language === 'id' ? 'Nama A–Z' : 'Name A–Z'}
                      </option>
                      <option value="name_desc">
                        {language === 'id' ? 'Nama Z–A' : 'Name Z–A'}
                      </option>
                    </select>
                  )}
                  {!isParentView && (
                    <span className="text-sm text-g-mut">{visibleChildren.length} anak</span>
                  )}
                </div>
              </div>
              {visibleChildren.length === 0 ? (
                <div className="rounded-2xl border border-[#E5E8EB] bg-white px-6 py-10 text-center text-sm text-[#152354]/55">
                  {search.trim()
                    ? language === 'id'
                      ? `Tidak ada anak atau orang tua yang cocok dengan “${search.trim()}”.`
                      : `No child or parent matches “${search.trim()}”.`
                    : language === 'id'
                      ? 'Tidak ada anak yang cocok dengan filter ini.'
                      : 'No children match this filter.'}
                </div>
              ) : (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4 xl:grid-cols-3">
                {visibleChildren.map((child) => (
                  <ChildCard
                    key={child.id}
                    child={child}
                    ageLabel={formatChildAge(child.birthdate, language)}
                    diagnosisLabel={language === 'id' ? 'tanpa diagnosis tercatat' : 'no diagnosis recorded'}
                    practice={
                      isParentView && practice[child.id]
                        ? { executed: practice[child.id].hours_executed, target: practice[child.id].hours_target }
                        : null
                    }
                    chips={
                      isParentView
                        ? [
                            child.initial_observation || child.initial_assessment_report_id
                              ? { label: language === 'id' ? 'Asesmen lengkap' : 'Assessment done', tone: 'ok' as const }
                              : { label: language === 'id' ? 'Asesmen belum selesai' : 'Assessment pending', tone: 'warn' as const },
                            {
                              label: `${language === 'id' ? 'Kuota' : 'Quota'} ${child.used_sessions}/${child.monthly_quota} ${language === 'id' ? 'sesi' : 'sessions'}`,
                              tone: 'gray' as const,
                            },
                          ]
                        : undefined
                    }
                    tokenLabel={perChildTokenLabel}
                    showTokens={!isParentView}
                    tokenUsed={child.ai_tokens_used ?? 0}
                    tokenLimit={isParentView ? tokenLimit : 0}
                    parentLabel={
                      !isParentView && child.parent
                        ? `${child.parent.name}${child.parent.email ? ` · ${child.parent.email}` : ''}`
                        : null
                    }
                  />
                ))}
                {canAddChild && (
                  <Link
                    href="/dashboard/children/new"
                    className="flex min-h-[140px] flex-col items-center justify-center gap-1.5 rounded-[20px] border-2 border-dashed border-g-line p-5 text-center hover:border-g-teal"
                  >
                    <Plus className="h-6 w-6 text-g-teal-ink" aria-hidden />
                    <span className="font-display font-bold text-g-navy">
                      {language === 'id' ? 'Tambah anak lain' : 'Add another child'}
                    </span>
                    <span className="text-sm text-g-mut">
                      {language === 'id'
                        ? 'Setiap anak punya asesmen dan program sendiri.'
                        : 'Each child gets their own assessment and program.'}
                    </span>
                  </Link>
                )}
              </div>
              )}
            </section>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
