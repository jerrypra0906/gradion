'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/Button';
import { AssessmentReportView } from '@/components/aba/AssessmentReportView';
import { WeeklyProgramView } from '@/components/aba/WeeklyProgramView';
import { WeeklyProgramEditor } from '@/components/aba/WeeklyProgramEditor';
import { MarkdownRichEditor } from '@/components/aba/MarkdownRichEditor';
import { WeekVideoEvidencePanel } from '@/components/admin/WeekVideoEvidencePanel';
import { apiClient, ApiResponse, AiReviewStatus, WeekVideoEvidence } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { canAccessPage } from '@/lib/pageAccess';

type AssessmentItem = {
  child_id: number;
  child_name: string;
  parent_name: string | null;
  review_status: AiReviewStatus;
  reviewed_at: string | null;
  report_en: string | null;
  report_id: string | null;
  created_at: string;
};

type WeekItem = {
  week_id: number;
  child_id: number;
  child_name: string | null;
  parent_name: string | null;
  week_start: string;
  lifecycle_status: string;
  review_status: AiReviewStatus;
  reviewed_at: string | null;
  plan_json: unknown;
  video_evidence: WeekVideoEvidence | null;
  videos_reviewed_since: number;
  updated_at: string;
};

type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all';

const statusBadge = (status: AiReviewStatus) => {
  const map: Record<AiReviewStatus, string> = {
    pending: 'bg-amber-100 text-amber-800',
    approved: 'bg-green-100 text-green-800',
    rejected: 'bg-red-100 text-red-800',
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${map[status]}`}>{status}</span>
  );
};

const planLanguage = (plan: unknown): 'en' | 'id' =>
  plan && typeof plan === 'object' && (plan as any).language === 'en' ? 'en' : 'id';

export default function AiContentReviewPage() {
  const { user } = useAuthStore();
  const canAccess = canAccessPage(user, 'ai_review');

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending');
  const [search, setSearch] = useState('');
  const [assessments, setAssessments] = useState<AssessmentItem[]>([]);
  const [weeks, setWeeks] = useState<WeekItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  // Which item is expanded for review.
  const [openAssessment, setOpenAssessment] = useState<number | null>(null);
  const [openWeek, setOpenWeek] = useState<number | null>(null);
  // Which item is in edit mode + its edit buffers.
  const [editAssessmentId, setEditAssessmentId] = useState<number | null>(null);
  const [assessmentDraft, setAssessmentDraft] = useState<{ en: string; id: string }>({ en: '', id: '' });
  const [editWeekId, setEditWeekId] = useState<number | null>(null);
  const [weekPlanDraft, setWeekPlanDraft] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setMsg('');
    try {
      const res = await apiClient.get<ApiResponse<{ assessments: AssessmentItem[]; weeks: WeekItem[] }>>(
        `/admin/ai-content?status=${statusFilter}`
      );
      if (res.data.success && res.data.data) {
        setAssessments(res.data.data.assessments);
        setWeeks(res.data.data.weeks);
      } else {
        setError(res.data.error || 'Failed to load');
      }
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } };
      setError(err.response?.data?.error || 'Failed to load AI content');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (!canAccess) return;
    void load();
  }, [canAccess, load]);

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(''), 2500);
  };

  // ---- Assessment actions ----
  const reviewAssessment = async (
    childId: number,
    decision: 'approved' | 'rejected' | 'pending'
  ) => {
    try {
      await apiClient.post(`/admin/ai-content/assessment/${childId}/review`, { decision });
      flash(
        decision === 'pending'
          ? 'Assessment set back to pending — hidden from the parent until re-approved.'
          : `Assessment ${decision}.`
      );
      await load();
    } catch {
      setError('Failed to update assessment review status.');
    }
  };

  const saveAssessment = async (childId: number) => {
    try {
      await apiClient.put(`/admin/ai-content/assessment/${childId}`, {
        report_en: assessmentDraft.en,
        report_id: assessmentDraft.id,
      });
      flash('Assessment content saved.');
      setEditAssessmentId(null);
      await load();
    } catch {
      setError('Failed to save assessment content.');
    }
  };

  const deleteAssessment = async (childId: number) => {
    if (!confirm('Delete (clear) this assessment report? It will reset to pending.')) return;
    try {
      await apiClient.delete(`/admin/ai-content/assessment/${childId}`);
      flash('Assessment cleared.');
      await load();
    } catch {
      setError('Failed to delete assessment.');
    }
  };

  // ---- Week actions ----
  const reviewWeek = async (
    weekId: number,
    decision: 'approved' | 'rejected' | 'pending'
  ) => {
    try {
      await apiClient.post(`/admin/ai-content/week/${weekId}/review`, { decision });
      flash(
        decision === 'pending'
          ? 'Weekly program set back to pending — hidden from the parent until re-approved.'
          : `Weekly program ${decision}.`
      );
      await load();
    } catch {
      setError('Failed to update week review status.');
    }
  };

  const saveWeek = async (weekId: number) => {
    if (!weekPlanDraft || typeof weekPlanDraft !== 'object') {
      setError('Nothing to save.');
      return;
    }
    // Trim and drop blank target/material rows so empty entries aren't persisted.
    const cleaned = {
      ...weekPlanDraft,
      programs: Array.isArray(weekPlanDraft.programs)
        ? weekPlanDraft.programs.map((pr: any) => ({
            ...pr,
            targets: Array.isArray(pr.targets)
              ? pr.targets.map((t: any) => String(t).trim()).filter(Boolean)
              : pr.targets,
            materials: Array.isArray(pr.materials)
              ? pr.materials.map((m: any) => String(m).trim()).filter(Boolean)
              : pr.materials,
          }))
        : weekPlanDraft.programs,
    };
    try {
      await apiClient.put(`/admin/ai-content/week/${weekId}`, { plan_json: cleaned });
      flash('Weekly program saved.');
      setEditWeekId(null);
      await load();
    } catch {
      setError('Failed to save weekly program.');
    }
  };

  const deleteWeek = async (weekId: number) => {
    if (!confirm('Delete this weekly program entirely?')) return;
    try {
      await apiClient.delete(`/admin/ai-content/week/${weekId}`);
      flash('Weekly program deleted.');
      await load();
    } catch {
      setError('Failed to delete week.');
    }
  };

  // Search by child or parent name (case-insensitive, matches either field).
  const query = search.trim().toLowerCase();
  const matches = (...fields: Array<string | null | undefined>) =>
    !query || fields.some((f) => (f || '').toLowerCase().includes(query));

  const visibleAssessments = useMemo(
    () => assessments.filter((a) => matches(a.child_name, a.parent_name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assessments, query]
  );
  const visibleWeeks = useMemo(
    () => weeks.filter((w) => matches(w.child_name, w.parent_name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [weeks, query]
  );

  if (!canAccess) {
    return (
      <DashboardLayout>
        <div className="px-4 py-6">
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
            Access denied. Admin only.
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="px-4 py-6 sm:px-0 space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">AI Content Review</h1>
          <p className="mt-2 text-gray-600">
            Review AI-generated content exactly as parents will see it, then edit, approve, or
            reject before it becomes visible.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm text-gray-700">Status:</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          >
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="all">All</option>
          </select>
          <Button type="button" variant="outline" size="sm" onClick={() => load()} disabled={loading}>
            {loading ? 'Loading…' : 'Refresh'}
          </Button>

          <div className="relative ml-auto w-full sm:w-80">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-600"
              aria-hidden
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama anak atau orang tua…"
              aria-label="Search by child or parent name"
              className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-600 focus:border-[#2BBFAB] focus:outline-none focus:ring-2 focus:ring-[#2BBFAB]/30"
            />
          </div>
        </div>

        {query && (
          <p className="-mt-2 text-sm text-gray-600">
            Menampilkan {visibleAssessments.length} laporan asesmen dan {visibleWeeks.length} program
            mingguan untuk “{search.trim()}”.
          </p>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">{error}</div>
        )}
        {msg && (
          <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded">{msg}</div>
        )}

        {/* Assessment reports */}
        <section className="bg-white shadow sm:rounded-lg p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-3">
            Assessment Reports ({visibleAssessments.length})
          </h2>
          {visibleAssessments.length === 0 ? (
            <p className="text-sm text-gray-500">
              {query
                ? 'Tidak ada laporan asesmen yang cocok dengan pencarian.'
                : 'No assessment reports for this filter.'}
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {visibleAssessments.map((a) => {
                const open = openAssessment === a.child_id;
                const editing = editAssessmentId === a.child_id;
                return (
                  <li key={a.child_id} className="py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium text-gray-900">
                          {a.child_name}{' '}
                          <span className="text-xs text-gray-500">
                            (child #{a.child_id}{a.parent_name ? ` · ${a.parent_name}` : ''})
                          </span>
                        </div>
                        <div className="mt-1">{statusBadge(a.review_status)}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setOpenAssessment(open ? null : a.child_id);
                            setEditAssessmentId(null);
                          }}
                        >
                          {open ? 'Close' : 'Review'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => reviewAssessment(a.child_id, 'approved')}
                          disabled={a.review_status === 'approved'}
                        >
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => reviewAssessment(a.child_id, 'rejected')}
                          disabled={a.review_status === 'rejected'}
                        >
                          Reject
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          title="Hide from the parent again while you revise the content"
                          onClick={() => reviewAssessment(a.child_id, 'pending')}
                          disabled={a.review_status === 'pending'}
                        >
                          Set pending
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => deleteAssessment(a.child_id)}>
                          Delete
                        </Button>
                      </div>
                    </div>

                    {open && (
                      <div className="mt-3 space-y-4">
                        {/* Parent-style rendered preview */}
                        <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 space-y-4">
                          {a.report_id && (
                            <div>
                              <div className="text-xs font-semibold text-gray-500 mb-1">
                                Bahasa Indonesia — as the parent sees it
                              </div>
                              <div className="rounded border border-blue-100 bg-white p-3">
                                <AssessmentReportView markdown={a.report_id} />
                              </div>
                            </div>
                          )}
                          {a.report_en && (
                            <div>
                              <div className="text-xs font-semibold text-gray-500 mb-1">
                                English — as the parent sees it
                              </div>
                              <div className="rounded border border-blue-100 bg-white p-3">
                                <AssessmentReportView markdown={a.report_en} />
                              </div>
                            </div>
                          )}
                          {!a.report_id && !a.report_en && (
                            <div className="text-sm text-gray-500">No report content.</div>
                          )}
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (editing) {
                              setEditAssessmentId(null);
                            } else {
                              setEditAssessmentId(a.child_id);
                              setAssessmentDraft({ en: a.report_en || '', id: a.report_id || '' });
                            }
                          }}
                        >
                          {editing ? 'Hide editor' : 'Edit / add content'}
                        </Button>

                        {editing && (
                          <div className="space-y-4">
                            <div>
                              <label className="block text-xs font-medium text-gray-600 mb-1">
                                Report (Bahasa Indonesia)
                              </label>
                              <MarkdownRichEditor
                                value={assessmentDraft.id}
                                onChange={(v) => setAssessmentDraft((prev) => ({ ...prev, id: v }))}
                                language="id"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-gray-600 mb-1">
                                Report (English)
                              </label>
                              <MarkdownRichEditor
                                value={assessmentDraft.en}
                                onChange={(v) => setAssessmentDraft((prev) => ({ ...prev, en: v }))}
                                language="en"
                              />
                            </div>
                            <Button type="button" size="sm" onClick={() => saveAssessment(a.child_id)}>
                              Save content
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Weekly programs */}
        <section className="bg-white shadow sm:rounded-lg p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-3">
            Weekly ABA Programs ({visibleWeeks.length})
          </h2>
          {visibleWeeks.length === 0 ? (
            <p className="text-sm text-gray-500">
              {query
                ? 'Tidak ada program mingguan yang cocok dengan pencarian.'
                : 'No weekly programs for this filter.'}
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {visibleWeeks.map((w) => {
                const open = openWeek === w.week_id;
                const editing = editWeekId === w.week_id;
                return (
                  <li key={w.week_id} className="py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium text-gray-900">
                          {w.child_name || `child #${w.child_id}`}{' '}
                          <span className="text-xs text-gray-500">
                            (week {String(w.week_start).slice(0, 10)} · #{w.week_id})
                          </span>
                          {w.parent_name && (
                            <span className="ml-1 text-xs font-normal text-gray-500">
                              · orang tua: {w.parent_name}
                            </span>
                          )}
                        </div>
                        <div className="mt-1">{statusBadge(w.review_status)}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setOpenWeek(open ? null : w.week_id);
                            setEditWeekId(null);
                          }}
                        >
                          {open ? 'Close' : 'Review'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => reviewWeek(w.week_id, 'approved')}
                          disabled={w.review_status === 'approved'}
                        >
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => reviewWeek(w.week_id, 'rejected')}
                          disabled={w.review_status === 'rejected'}
                        >
                          Reject
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          title="Hide from the parent again while you revise the program"
                          onClick={() => reviewWeek(w.week_id, 'pending')}
                          disabled={w.review_status === 'pending'}
                        >
                          Set pending
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => deleteWeek(w.week_id)}>
                          Delete
                        </Button>
                      </div>
                    </div>

                    {open && (
                      <div className="mt-3 space-y-4">
                        <WeekVideoEvidencePanel
                          evidence={w.video_evidence}
                          reviewedSince={w.videos_reviewed_since}
                        />
                        {/* Parent-style rendered preview */}
                        <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                          <WeeklyProgramView plan={w.plan_json} language={planLanguage(w.plan_json)} />
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (editing) {
                              setEditWeekId(null);
                            } else {
                              setEditWeekId(w.week_id);
                              setWeekPlanDraft(JSON.parse(JSON.stringify(w.plan_json ?? {})));
                            }
                          }}
                        >
                          {editing ? 'Hide editor' : 'Edit / add programs'}
                        </Button>

                        {editing && (
                          <div className="space-y-3 rounded-lg border border-gray-200 bg-white p-4">
                            <WeeklyProgramEditor
                              plan={weekPlanDraft}
                              language={planLanguage(weekPlanDraft)}
                              onChange={setWeekPlanDraft}
                            />
                            <Button type="button" size="sm" onClick={() => saveWeek(w.week_id)}>
                              Save program
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
