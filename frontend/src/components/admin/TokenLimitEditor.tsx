'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { AITokenWallet, ApiResponse, apiClient } from '@/lib/api';

const MAX_LIMIT = 10_000_000;

/** Lets an admin give one user their own monthly token limit, or go back to the plan's. */
export function TokenLimitEditor({
  userId,
  wallet,
  planLimit,
  onSaved,
}: {
  userId: number;
  wallet: AITokenWallet;
  planLimit?: number;
  onSaved: (wallet: AITokenWallet) => void;
}) {
  const custom = wallet.custom_token_limit ?? null;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  const parsed = /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN;
  const valid = Number.isInteger(parsed) && parsed <= MAX_LIMIT;

  const save = async (limit: number | null) => {
    try {
      setSaving(true);
      setError('');
      setSaved('');
      const res = await apiClient.put<ApiResponse<AITokenWallet>>(`/admin/users/${userId}/token-limit`, {
        custom_token_limit: limit,
      });
      if (!res.data.success || !res.data.data) {
        setError(res.data.error || 'Failed to save the token limit.');
        return;
      }
      onSaved(res.data.data);
      setEditing(false);
      setSaved(limit === null ? 'This user follows the plan limit again.' : 'Token limit saved.');
    } catch (e: any) {
      setError(e.response?.data?.error || 'Failed to save the token limit.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-3 space-y-2 border-t border-gray-200 pt-3">
      <p className="text-sm text-gray-700">
        {custom !== null ? (
          <>
            <strong>Own limit for this user.</strong>{' '}
            {planLimit !== undefined && <>Their plan gives {planLimit.toLocaleString()}. </>}
            It stays in place at renewal and if the plan changes.
          </>
        ) : (
          <>
            Follows the plan limit.{' '}
            <Link
              href="/dashboard/admin/subscriptions/plans"
              className="font-medium text-[#0E6B62] underline underline-offset-2"
            >
              Change it for everyone on a plan
            </Link>
          </>
        )}
      </p>

      {editing ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid && !saving) void save(parsed);
          }}
        >
          <label htmlFor="custom-token-limit" className="block text-sm font-medium text-gray-700">
            Monthly token limit
          </label>
          <input
            id="custom-token-limit"
            type="number"
            min={0}
            max={MAX_LIMIT}
            step={1}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            autoFocus
          />
          {valid && parsed <= wallet.current_token_usage && (
            <p className="text-xs text-amber-800">
              They have already used {wallet.current_token_usage.toLocaleString()}, so AI features would
              stop until renewal.
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!valid || saving}>
              {saving ? 'Saving…' : 'Save limit'}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setValue(String(wallet.monthly_token_limit));
              setError('');
              setSaved('');
              setEditing(true);
            }}
          >
            Change token limit
          </Button>
          {custom !== null && (
            <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => void save(null)}>
              Use plan limit
            </Button>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      {saved && <p role="status" className="text-xs text-green-700">{saved}</p>}
    </div>
  );
}
