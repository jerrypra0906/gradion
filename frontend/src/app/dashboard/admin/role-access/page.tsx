'use client';

import { Fragment, useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/Button';
import { apiClient, ApiResponse, getApiErrorMessage } from '@/lib/api';
import type { PageKey } from '@/lib/pageAccess';
import { useAuthStore } from '@/store/authStore';

const ROLES = ['parent', 'therapist', 'consultant'] as const;
type Role = (typeof ROLES)[number];
type Row = { key: PageKey; group: string; roles: Record<Role, boolean | null> };

const GROUPS: Record<string, string> = {
  daily: 'Everyday pages',
  content: 'Content and promotions',
  clinical: 'ABA and clinical review',
  tools: 'Admin tools',
};

const PAGES: Record<PageKey, { label: string; note?: string }> = {
  logs: { label: 'Activity logs' },
  reports: { label: 'Reports' },
  modules: { label: 'Learning modules' },
  goals: { label: 'Goals' },
  sessions: { label: 'Therapy sessions', note: 'Parents use this to review a therapist’s session.' },
  cms: { label: 'CMS and landing page', note: 'Can change the public website.' },
  banners: { label: 'Banners' },
  promotion_codes: { label: 'Promo codes', note: 'Can create discounts.' },
  initial_observation: { label: 'Initial observation template' },
  learning_modules: { label: 'Learning modules editor' },
  master_programs: { label: 'Master programs' },
  autism_cases: { label: 'Autism cases' },
  ai_review: { label: 'AI content review', note: 'Shows every child’s reports and programs.' },
  video_validation: { label: 'Video validation', note: 'Shows every family’s practice videos.' },
  analytics: { label: 'Analytics and bug reports', note: 'Shows all users’ names and emails.' },
  send_email: { label: 'Send email', note: 'Can email every user.' },
};

const LOCKED = ['Users', 'Role access', 'Quota', 'Plans'];

export default function RoleAccessPage() {
  const { user } = useAuthStore();
  const [rows, setRows] = useState<Row[]>([]);
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (!isAdmin) return;
    apiClient
      .get<ApiResponse<Row[]>>('/role-access')
      .then((res) => setRows(res.data.data ?? []))
      .catch((e) => setNote({ ok: false, text: getApiErrorMessage(e, 'Could not load role access.') }))
      .finally(() => setLoading(false));
  }, [isAdmin]);

  if (!isAdmin) return null;

  const toggle = (row: Row, role: Role, allowed: boolean) => {
    setNote(null);
    setChanges((prev) => {
      const next = { ...prev };
      const id = `${role}:${row.key}`;
      if (row.roles[role] === allowed) delete next[id];
      else next[id] = allowed;
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    setNote(null);
    try {
      const res = await apiClient.put<ApiResponse<Row[]>>('/role-access', {
        changes: Object.entries(changes).map(([id, allowed]) => {
          const [role, page_key] = id.split(':');
          return { role, page_key, allowed };
        }),
      });
      setRows(res.data.data ?? []);
      setChanges({});
      setNote({ ok: true, text: 'Saved. The new access applies right away.' });
    } catch (e) {
      setNote({ ok: false, text: getApiErrorMessage(e, 'Could not save role access.') });
    } finally {
      setSaving(false);
    }
  };

  const count = Object.keys(changes).length;

  return (
    <DashboardLayout>
      <div className="py-6">
        <h1 className="text-3xl font-bold text-gray-900">Role access</h1>
        <p className="mt-2 max-w-2xl text-gray-600">
          Choose which pages each role can open. Admins can always open everything. To change one person’s role, go to
          Users.
        </p>

        {loading ? (
          <p className="py-12 text-center text-gray-600">Loading role access...</p>
        ) : rows.length > 0 ? (
          <>
            <div className="mt-6 overflow-x-auto rounded-lg bg-white shadow">
              <table className="min-w-full text-sm">
                <thead className="border-b border-gray-200 bg-gray-50 text-gray-700">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-left font-semibold sm:px-6">
                      Page
                    </th>
                    {ROLES.map((role) => (
                      <th key={role} scope="col" className="px-3 py-3 text-center font-semibold capitalize">
                        {role}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <Fragment key={row.key}>
                      {row.group !== rows[i - 1]?.group && (
                        <tr className="border-t border-gray-200 bg-gray-50">
                          <th scope="colgroup" colSpan={4} className="px-4 py-2 text-left font-semibold text-gray-900 sm:px-6">
                            {GROUPS[row.group] ?? row.group}
                          </th>
                        </tr>
                      )}
                      <tr className="border-t border-gray-100">
                        <th scope="row" className="px-4 py-3 text-left font-medium text-gray-900 sm:px-6">
                          {PAGES[row.key]?.label ?? row.key}
                          {PAGES[row.key]?.note && (
                            <span className="block text-xs font-normal text-gray-600">{PAGES[row.key].note}</span>
                          )}
                        </th>
                        {ROLES.map((role) => {
                          const saved = row.roles[role];
                          const id = `${role}:${row.key}`;
                          return (
                            <td key={role} className={`px-3 py-1 text-center ${id in changes ? 'bg-amber-50' : ''}`}>
                              {saved === null ? (
                                <span className="text-gray-500" title="Parents cannot be given admin pages">
                                  –<span className="sr-only">Not available</span>
                                </span>
                              ) : (
                                <label className="inline-flex h-11 w-11 cursor-pointer items-center justify-center">
                                  <input
                                    type="checkbox"
                                    className="h-5 w-5 accent-[#0E6B62]"
                                    checked={changes[id] ?? saved}
                                    disabled={saving}
                                    onChange={(e) => toggle(row, role, e.target.checked)}
                                    aria-label={`${PAGES[row.key]?.label ?? row.key}: ${role}`}
                                  />
                                </label>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-gray-600">
              Always admin only: {LOCKED.join(', ')}. Home, Children and Profile are open to every role.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button onClick={() => void save()} disabled={saving || count === 0}>
                {saving ? 'Saving...' : count ? `Save ${count} change${count > 1 ? 's' : ''}` : 'Save changes'}
              </Button>
              {count > 0 && !saving && (
                <Button variant="outline" onClick={() => setChanges({})}>
                  Discard
                </Button>
              )}
            </div>
          </>
        ) : null}
        {note && (
          <p role="status" className={`mt-4 text-sm ${note.ok ? 'text-green-700' : 'text-red-700'}`}>
            {note.text}
          </p>
        )}
      </div>
    </DashboardLayout>
  );
}
