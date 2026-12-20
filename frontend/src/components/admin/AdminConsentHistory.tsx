'use client';

import { UserConsentRecord } from '@/lib/api';
import {
  CONSENT_ITEM_LABELS,
  CONSENT_KIND_LABELS,
  CONSENT_SOURCE_LABELS,
} from '@/lib/consents';

/** Show answers in the order the parent saw them (JSON storage re-orders keys). */
const ITEM_ORDER = [
  'terms_of_service',
  'privacy_policy',
  'parent_guardian',
  'own_image_voice',
  'child_health_share',
  'ai_improvement',
  'agree',
];
function orderedItems(items: Record<string, boolean> | null): [string, boolean][] {
  const rank = (k: string) => (ITEM_ORDER.indexOf(k) === -1 ? 99 : ITEM_ORDER.indexOf(k));
  return Object.entries(items ?? {}).sort(([a], [b]) => rank(a) - rank(b));
}

function fmt(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Admin › Users › user: every consent the user gave — registration terms and
 * practice-video consent — with version, each checkbox answer, time, where it
 * was given, and whether it was withdrawn or superseded by a newer text.
 */
export function AdminConsentHistory({
  consents,
  currentVersions,
}: {
  consents: UserConsentRecord[];
  currentVersions?: Record<string, string>;
}) {
  const kinds = ['registration', 'practice_video'];
  return (
    <div className="bg-white shadow rounded-lg p-6">
      <h2 className="mb-1 text-xl font-semibold text-gray-900">Consent</h2>
      <p className="mb-4 text-sm text-gray-500">
        What this user agreed to, when, and how. The newest record of each kind is the one in force.
      </p>

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {kinds.map((kind) => {
          const latest = consents.find((c) => c.kind === kind);
          const current = latest && !latest.withdrawn_at && latest.version === currentVersions?.[kind];
          const label = !latest
            ? kind === 'registration'
              ? 'Not recorded (account created before 20 Dec 2026, by an admin, or by invitation)'
              : 'Not given — recording and uploading are disabled'
            : latest.withdrawn_at
              ? `Withdrawn ${fmt(latest.withdrawn_at)}`
              : current
                ? `Agreed ${fmt(latest.granted_at)}`
                : `Agreed to an older text (${latest.version}) — must agree again`;
          return (
            <div
              key={kind}
              className={`rounded-lg border p-3 ${
                current ? 'border-green-200 bg-green-50' : latest ? 'border-amber-200 bg-amber-50' : 'border-gray-200 bg-gray-50'
              }`}
            >
              <div className="text-sm font-semibold text-gray-900">{CONSENT_KIND_LABELS[kind]}</div>
              <div className="mt-0.5 text-sm text-gray-700">{label}</div>
            </div>
          );
        })}
      </div>

      {consents.length === 0 ? (
        <p className="text-sm text-gray-500">No consent records.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                {['Consent', 'Answers', 'Given', 'Status', 'Where / device'].map((h) => (
                  <th key={h} className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {consents.map((c, i) => {
                const newerSameKind = consents.slice(0, i).some((o) => o.kind === c.kind);
                const status = c.withdrawn_at
                  ? `Withdrawn ${fmt(c.withdrawn_at)}`
                  : newerSameKind
                    ? 'Superseded'
                    : c.version === currentVersions?.[c.kind]
                      ? 'In force'
                      : 'Older text';
                return (
                  <tr key={c.id} className="align-top">
                    <td className="min-w-[150px] px-3 py-2">
                      <div className="font-medium text-gray-900">{CONSENT_KIND_LABELS[c.kind] ?? c.kind}</div>
                      <div className="text-xs text-gray-500">{c.version}</div>
                    </td>
                    <td className="min-w-[300px] px-3 py-2">
                      <ul className="space-y-0.5">
                        {orderedItems(c.items).map(([key, value]) => (
                          <li key={key} className="flex items-start gap-1.5">
                            <span className={value ? 'text-green-700' : 'text-gray-400'}>{value ? '✓' : '✗'}</span>
                            <span className={value ? 'text-gray-800' : 'text-gray-500'}>{CONSENT_ITEM_LABELS[key] ?? key}</span>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-700">
                      {fmt(c.granted_at)}
                      {c.language && <div className="text-xs text-gray-500">Shown in {c.language === 'en' ? 'English' : 'Indonesian'}</div>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          status === 'In force'
                            ? 'bg-green-100 text-green-800'
                            : c.withdrawn_at
                              ? 'bg-red-100 text-red-800'
                              : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="min-w-[200px] px-3 py-2 text-xs text-gray-600">
                      <div>{CONSENT_SOURCE_LABELS[c.source ?? ''] ?? c.source ?? '—'}</div>
                      {c.ip_address && <div>IP {c.ip_address}</div>}
                      {c.user_agent && (
                        <div className="max-w-[260px] truncate" title={c.user_agent}>
                          {c.user_agent}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
