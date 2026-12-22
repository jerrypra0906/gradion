'use client';

import { useState } from 'react';
import { apiClient, getApiErrorMessage } from '@/lib/api';

/** Admin › Users: mark an email as verified when the confirmation email never arrived. */
export function VerifyEmailButton({
  userId,
  email,
  onVerified,
}: {
  userId: number;
  email: string;
  onVerified: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const verify = async () => {
    if (
      !window.confirm(
        `Mark ${email} as verified? The user can then sign in without the confirmation email. Only do this if you have checked that the address is theirs.`,
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      await apiClient.put(`/admin/users/${userId}`, { is_email_verified: true });
      onVerified();
    } catch (e) {
      setError(getApiErrorMessage(e, 'Could not verify this email.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void verify()}
        disabled={busy}
        className="text-xs font-semibold text-blue-600 underline underline-offset-2 hover:text-blue-900 disabled:opacity-50"
      >
        {busy ? 'Verifying…' : 'Verify email'}
      </button>
      {error && <span className="ml-2 text-xs text-red-700">{error}</span>}
    </>
  );
}
