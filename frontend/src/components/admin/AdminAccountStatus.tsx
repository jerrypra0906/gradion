'use client';

import { useState } from 'react';
import { apiClient, ApiResponse, getApiErrorMessage } from '@/lib/api';

function fmt(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/**
 * Admin › Users › user: open/closed status with Close and Reopen. Closing blocks
 * sign-in and deletes every practice video of the account and its children;
 * reopening restores sign-in only (deleted videos are gone).
 */
export function AdminAccountStatus({
  userId,
  closedAt,
  closedBy,
  isSelf,
  onChanged,
}: {
  userId: number;
  closedAt?: string | null;
  closedBy?: number | null;
  isSelf: boolean;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const close = async () => {
    if (
      !window.confirm(
        'Close this account? The user can no longer sign in, and ALL practice videos of this account and its children are deleted now. This cannot be undone for the videos.',
      )
    )
      return;
    setBusy(true);
    setNote(null);
    try {
      const res = await apiClient.post<ApiResponse<{ videos_deleted: number; videos_failed: number }>>(
        `/admin/users/${userId}/close`,
        {},
      );
      const d = res.data.data;
      setNote({
        ok: true,
        text: `Account closed. ${d?.videos_deleted ?? 0} video(s) deleted${d?.videos_failed ? `, ${d.videos_failed} failed (retried nightly)` : ''}.`,
      });
      onChanged();
    } catch (e) {
      setNote({ ok: false, text: getApiErrorMessage(e, 'Could not close the account.') });
    } finally {
      setBusy(false);
    }
  };

  const reopen = async () => {
    if (!window.confirm('Reopen this account? The user can sign in again. Deleted videos do not come back.')) return;
    setBusy(true);
    setNote(null);
    try {
      await apiClient.post(`/admin/users/${userId}/reopen`, {});
      setNote({ ok: true, text: 'Account reopened.' });
      onChanged();
    } catch (e) {
      setNote({ ok: false, text: getApiErrorMessage(e, 'Could not reopen the account.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white shadow rounded-lg p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Account status</h2>
          {closedAt ? (
            <p className="mt-1 text-sm text-red-700">
              Closed {fmt(closedAt)}
              {closedBy === userId ? ' by the user' : closedBy ? ` by admin #${closedBy}` : ''}. Sign-in is blocked and all
              practice videos have been deleted.
            </p>
          ) : (
            <p className="mt-1 text-sm text-gray-600">
              Open. Closing blocks sign-in and deletes every practice video of this account and its children right away.
            </p>
          )}
        </div>
        {!isSelf &&
          (closedAt ? (
            <button
              type="button"
              onClick={() => void reopen()}
              disabled={busy}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50"
            >
              {busy ? '…' : 'Reopen account'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void close()}
              disabled={busy}
              className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              {busy ? '…' : 'Close account'}
            </button>
          ))}
      </div>
      {note && <p className={`mt-3 text-sm ${note.ok ? 'text-green-700' : 'text-red-700'}`}>{note.text}</p>}
    </div>
  );
}
