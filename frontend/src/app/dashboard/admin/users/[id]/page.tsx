'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { apiClient, ApiResponse, getApiErrorMessage, User, Subscription, AITokenWallet, UserConsentRecord } from '@/lib/api';
import { AdminConsentHistory } from '@/components/admin/AdminConsentHistory';
import { VerifyEmailButton } from '@/components/admin/VerifyEmailButton';
import { AdminAccountStatus } from '@/components/admin/AdminAccountStatus';
import { useAuthStore } from '@/store/authStore';
import { TokenLimitEditor } from '@/components/admin/TokenLimitEditor';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

interface UserWithSubscription extends User {
  subscription?: Subscription | null;
  aiTokenWallet?: AITokenWallet | null;
  phone_number?: string | null;
  referral_code?: string | null;
  referred_by_code?: string | null;
  points?: number;
  created_at?: string;
  is_email_verified?: boolean;
  has_password?: boolean;
  has_google?: boolean;
  biometric_devices?: number;
  consents?: UserConsentRecord[];
  closed_at?: string | null;
  closed_by?: number | null;
  current_consent_versions?: Record<string, string>;
  children?: Array<{ id: number; name: string; created_at: string }>;
  _count?: {
    children: number;
    parentLogs: number;
    sessions: number;
    webauthnCredentials: number;
  };
}

/** One label/value row in the profile card. */
function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className="text-sm text-gray-600">{label}</span>
      <span className="text-right text-sm font-medium text-gray-900">{children}</span>
    </div>
  );
}

export default function UserDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuthStore();
  const userId = parseInt(params.id as string);
  const [userData, setUserData] = useState<UserWithSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [planType, setPlanType] = useState<string>('free');
  const [status, setStatus] = useState<string>('active');
  const [monthlyLogQuota, setMonthlyLogQuota] = useState<number>(30);
  const [endDate, setEndDate] = useState<string>('');
  const [planConfigs, setPlanConfigs] = useState<Record<string, { weeks: number; tokenLimit: number }>>({});
  const [selectedRole, setSelectedRole] = useState<User['role']>('parent');
  const [savingRole, setSavingRole] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [resettingTokens, setResettingTokens] = useState(false);
  const [resetTokensMsg, setResetTokensMsg] = useState('');

  useEffect(() => {
    if (user && user.role === 'admin' && userId) {
      fetchPlanConfigs();
      fetchUser();
    }
  }, [user, userId]);

  const fetchPlanConfigs = async () => {
    try {
      const response = await apiClient.get<ApiResponse<Record<string, { weeks: number; aiAccess: boolean; monthlyTokenLimit: number; price: number }>>>('/subscriptions/plans');
      if (response.data.success && response.data.data) {
        const configs: Record<string, { weeks: number; tokenLimit: number }> = {};
        const data = response.data.data;
        Object.keys(data).forEach((key) => {
          configs[key] = { weeks: data[key].weeks, tokenLimit: data[key].monthlyTokenLimit };
        });
        setPlanConfigs(configs);
      }
    } catch (error) {
      console.error('Failed to fetch plan configs:', error);
    }
  };

  // Calculate end date based on plan type and current date
  const calculateEndDate = (plan: string, startDate: Date = new Date()): string => {
    const config = planConfigs[plan];
    if (!config) {
      // Default to 4 weeks if config not loaded yet
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + 4 * 7);
      return endDate.toISOString().split('T')[0];
    }
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + config.weeks * 7);
    return endDate.toISOString().split('T')[0];
  };

  // Update end date when plan type changes (only if we have plan configs loaded)
  useEffect(() => {
    if (Object.keys(planConfigs).length > 0 && !userData?.subscription) {
      // Only auto-calculate for new subscriptions
      // For existing subscriptions, end date is set from fetchUser
      const calculatedEndDate = calculateEndDate(planType);
      setEndDate(calculatedEndDate);
    }
  }, [planType, planConfigs]);

  // Recalculate end date when plan type changes for existing subscriptions
  const handlePlanTypeChange = (newPlanType: string) => {
    setPlanType(newPlanType);
    if (Object.keys(planConfigs).length > 0) {
      // Always recalculate from current date when plan type changes
      const calculatedEndDate = calculateEndDate(newPlanType);
      setEndDate(calculatedEndDate);
    }
  };

  const fetchSubscription = async () => {
    try {
      const subResponse = await apiClient.get<ApiResponse<{
        subscription: Subscription | null;
        aiWallet: AITokenWallet | null;
        planConfig: unknown;
      }>>(`/subscriptions/user/${userId}`);

      if (subResponse.data.success && subResponse.data.data) {
        const sub = subResponse.data.data.subscription;
        const aiWallet = subResponse.data.data.aiWallet;

        setUserData((prev) =>
          prev
            ? {
                ...prev,
                subscription: sub,
                aiTokenWallet: aiWallet,
              }
            : prev
        );

        if (sub) {
          setPlanType(sub.plan_type);
          setStatus(sub.status);
          setMonthlyLogQuota(sub.monthly_log_quota || 30);
          if (Object.keys(planConfigs).length > 0) {
            setEndDate(calculateEndDate(sub.plan_type));
          } else if (sub.end_date) {
            setEndDate(sub.end_date.split('T')[0]);
          }
        }
      }
    } catch {
      // Subscription not found is okay - user might not have one
    }
  };

  const handleResetTokenUsage = async () => {
    if (resettingTokens) return;
    try {
      setResettingTokens(true);
      setResetTokensMsg('');
      const response = await apiClient.post<ApiResponse<AITokenWallet>>(
        `/admin/users/${userId}/reset-token-usage`,
        {}
      );
      if (response.data.success && response.data.data) {
        const updatedWallet = response.data.data;
        setUserData((prev) => (prev ? { ...prev, aiTokenWallet: updatedWallet } : prev));
        setResetTokensMsg('Token usage reset to 0.');
      } else {
        setResetTokensMsg(response.data.error || 'Failed to reset token usage.');
      }
    } catch (err: unknown) {
      setResetTokensMsg(getApiErrorMessage(err, 'Failed to reset token usage.'));
    } finally {
      setResettingTokens(false);
      setResetConfirm(false);
    }
  };

  const fetchUser = async () => {
    try {
      setLoading(true);

      const userResponse = await apiClient.get<ApiResponse<UserWithSubscription>>(
        `/admin/users/${userId}`
      );

      if (userResponse.data.success && userResponse.data.data) {
        const loadedUser = userResponse.data.data;

        setUserData((prev) => ({
          ...loadedUser,
          subscription: prev?.subscription ?? loadedUser.subscription ?? null,
          aiTokenWallet: prev?.aiTokenWallet ?? loadedUser.aiTokenWallet ?? null,
        }));
        setSelectedRole(loadedUser.role);

        const subscription = loadedUser.subscription;
        if (subscription) {
          setPlanType(subscription.plan_type);
          setStatus(subscription.status);
          setMonthlyLogQuota(subscription.monthly_log_quota || 30);
          if (Object.keys(planConfigs).length > 0) {
            setEndDate(calculateEndDate(subscription.plan_type));
          } else if (subscription.end_date) {
            setEndDate(subscription.end_date.split('T')[0]);
          }
        } else if (Object.keys(planConfigs).length > 0) {
          setEndDate(calculateEndDate(planType));
        }
      }

      await fetchSubscription();
    } catch (error) {
      console.error('Failed to fetch user:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveRole = async () => {
    if (!userData || selectedRole === userData.role) return;

    try {
      setSavingRole(true);
      const response = await apiClient.put<ApiResponse<User>>(`/admin/users/${userId}`, {
        role: selectedRole,
      });
      if (response.data.success && response.data.data) {
        const updatedRole = response.data.data.role;
        setUserData((prev) => (prev ? { ...prev, role: updatedRole } : prev));
        setSelectedRole(updatedRole);
        alert('User role updated successfully!');
      } else {
        alert(response.data.error || 'Failed to update role');
      }
    } catch (error: unknown) {
      alert(getApiErrorMessage(error, 'Failed to update role'));
    } finally {
      setSavingRole(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      
      // Ensure end date is calculated
      let finalEndDate = endDate;
      if (!finalEndDate) {
        finalEndDate = calculateEndDate(planType);
        setEndDate(finalEndDate);
      }

      // Convert date string (YYYY-MM-DD) to datetime string (ISO 8601)
      // Add time component to make it a valid datetime
      const endDateDatetime = finalEndDate 
        ? new Date(finalEndDate + 'T23:59:59.999Z').toISOString()
        : null;

      if (!endDateDatetime) {
        alert('End date is required');
        setSaving(false);
        return;
      }

      if (userData?.subscription) {
        // Update existing subscription
        // Note: monthly_log_quota is not stored in DB, it's computed from plan config
        await apiClient.put(`/subscriptions/${userData.subscription.id}`, {
          plan_type: planType,
          status: status,
          end_date: endDateDatetime, // Always send end date (mandatory) as datetime string
        });
      } else {
        // Create new subscription
        await apiClient.post('/subscriptions', {
          user_id: userId,
          plan_type: planType,
          status: status,
          end_date: endDateDatetime, // Always send end date (mandatory) as datetime string
        });
      }
      await fetchSubscription();
      alert('Subscription updated successfully!');
    } catch (error: any) {
      console.error('Failed to update subscription:', error);
      alert(error.response?.data?.error || 'Failed to update subscription');
    } finally {
      setSaving(false);
    }
  };

  if (!user || user.role !== 'admin') {
    return null;
  }

  if (loading) {
    return (
      <DashboardLayout>
        <div className="px-4 py-6 sm:px-0">
          <div className="text-center py-12">Loading user details...</div>
        </div>
      </DashboardLayout>
    );
  }

  if (!userData) {
    return (
      <DashboardLayout>
        <div className="px-4 py-6 sm:px-0">
          <div className="text-center py-12 text-red-600">User not found</div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="px-4 py-6 sm:px-0">
        <div className="mb-8">
          <Button variant="outline" onClick={() => router.push('/dashboard/admin/users')}>
            ← Back to Users
          </Button>
          <h1 className="text-3xl font-bold text-gray-900 mt-4">Manage User: {userData.name}</h1>
          <p className="mt-2 text-gray-600">{userData.email}</p>
          <p className="mt-1 text-sm text-gray-500">
            Saved role:{' '}
            <span className="font-medium capitalize text-gray-800">{userData.role}</span>
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="sm:w-56">
              <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as User['role'])}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="parent">Parent</option>
                <option value="therapist">Therapist</option>
                <option value="consultant">Consultant</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <Button
              onClick={handleSaveRole}
              disabled={savingRole || selectedRole === userData.role}
              variant="outline"
            >
              {savingRole ? 'Saving role...' : 'Save Role'}
            </Button>
          </div>
        </div>

        {/* Profile information (read-only reference for the admin) */}
        <div className="bg-white shadow rounded-lg p-6 mb-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Profile Information</h2>
          <div className="grid grid-cols-1 gap-x-10 md:grid-cols-2">
            <div className="divide-y divide-gray-100">
              <InfoRow label="Full name">{userData.name}</InfoRow>
              <InfoRow label="Email">
                <span className="break-all">{userData.email}</span>{' '}
                <span
                  className={`ml-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                    userData.is_email_verified
                      ? 'bg-green-100 text-green-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {userData.is_email_verified ? 'verified' : 'unverified'}
                </span>
                {!userData.is_email_verified && (
                  <span className="mt-2 block">
                    <VerifyEmailButton
                      userId={userData.id}
                      email={userData.email}
                      onVerified={() => setUserData((prev) => (prev ? { ...prev, is_email_verified: true } : prev))}
                    />
                  </span>
                )}
              </InfoRow>
              <InfoRow label="Phone number">{userData.phone_number || '—'}</InfoRow>
              <InfoRow label="Role">
                <span className="capitalize">{userData.role}</span>
              </InfoRow>
              <InfoRow label="Member since">
                {userData.created_at ? new Date(userData.created_at).toLocaleDateString() : '—'}
              </InfoRow>
              <InfoRow label="User ID">#{userData.id}</InfoRow>
            </div>

            <div className="divide-y divide-gray-100">
              <InfoRow label="Sign-in methods">
                <span className="flex flex-wrap justify-end gap-1">
                  {userData.has_password && (
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs">Password</span>
                  )}
                  {userData.has_google && (
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-800">
                      Google
                    </span>
                  )}
                  {(userData.biometric_devices ?? 0) > 0 && (
                    <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-800">
                      Biometric ({userData.biometric_devices})
                    </span>
                  )}
                  {!userData.has_password &&
                    !userData.has_google &&
                    !(userData.biometric_devices ?? 0) && <span>—</span>}
                </span>
              </InfoRow>
              <InfoRow label="Referral code">
                <span className="font-mono">{userData.referral_code || '—'}</span>
              </InfoRow>
              <InfoRow label="Referred by">
                <span className="font-mono">{userData.referred_by_code || '—'}</span>
              </InfoRow>
              <InfoRow label="Points balance">
                {(userData.points ?? 0).toLocaleString('id-ID')}
              </InfoRow>
              <InfoRow label="Children">{userData._count?.children ?? 0}</InfoRow>
              <InfoRow label="Activity logs / sessions">
                {userData._count?.parentLogs ?? 0} / {userData._count?.sessions ?? 0}
              </InfoRow>
            </div>
          </div>

          {userData.children && userData.children.length > 0 && (
            <div className="mt-5 border-t border-gray-100 pt-4">
              <h3 className="mb-2 text-sm font-semibold text-gray-900">
                Active children ({userData.children.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                {userData.children.map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => router.push(`/dashboard/children/${child.id}`)}
                    className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-800 transition-colors hover:border-[#2BBFAB] hover:text-[#0E6B62]"
                    title="Open child page"
                  >
                    {child.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mb-6">
          <AdminAccountStatus
            userId={userData.id}
            closedAt={userData.closed_at}
            closedBy={userData.closed_by}
            isSelf={user?.id === userData.id}
            onChanged={() => void fetchUser()}
          />
        </div>

        <div className="mb-6">
          <AdminConsentHistory
            consents={userData.consents ?? []}
            currentVersions={userData.current_consent_versions}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Subscription Management */}
          <div className="bg-white shadow rounded-lg p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Subscription Management</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Plan Type</label>
                <select
                  value={planType}
                  onChange={(e) => handlePlanTypeChange(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="free">Free</option>
                  <option value="pro">Pro</option>
                  <option value="premium">Premium</option>
                  <option value="therapist">Therapist</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="active">Active</option>
                  <option value="trial">Trial</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="expired">Expired</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Monthly Log Quota
                </label>
                <Input
                  type="number"
                  value={monthlyLogQuota}
                  onChange={(e) => setMonthlyLogQuota(parseInt(e.target.value) || 0)}
                  min="1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  End Date <span className="text-red-600">*</span>
                </label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                  className="bg-gray-50"
                  readOnly
                />
                <p className="mt-1 text-xs text-gray-500">
                  Automatically calculated based on plan type ({planConfigs[planType]?.weeks || 'N/A'} weeks from today)
                </p>
              </div>
              <Button onClick={handleSave} disabled={saving} className="w-full">
                {saving ? 'Saving...' : 'Save Subscription'}
              </Button>
            </div>
          </div>

          {/* Current Status */}
          <div className="bg-white shadow rounded-lg p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Current Status</h2>
            <div className="space-y-4">
              {userData.subscription && (
                <div>
                  <h3 className="text-sm font-medium text-gray-700 mb-2">Subscription</h3>
                  <div className="bg-gray-50 p-4 rounded-lg space-y-2">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Plan:</span>
                      <span className="font-semibold capitalize">{userData.subscription.plan_type}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Status:</span>
                      <span className="font-semibold capitalize">{userData.subscription.status}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Logs Used:</span>
                      <span className="font-semibold">
                        {userData.subscription.used_logs_this_month} /{' '}
                        {userData.subscription.monthly_log_quota}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Start Date:</span>
                      <span className="font-semibold">
                        {new Date(userData.subscription.start_date).toLocaleDateString()}
                      </span>
                    </div>
                    {userData.subscription.end_date && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">End Date:</span>
                        <span className="font-semibold">
                          {new Date(userData.subscription.end_date).toLocaleDateString()}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
              {userData.aiTokenWallet && (
                <div>
                  <h3 className="text-sm font-medium text-gray-700 mb-2">AI Token Wallet</h3>
                  <div className="bg-gray-50 p-4 rounded-lg space-y-2">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Tokens Used:</span>
                      <span className="font-semibold">
                        {userData.aiTokenWallet.current_token_usage.toLocaleString()} /{' '}
                        {userData.aiTokenWallet.monthly_token_limit.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Renewal Date:</span>
                      <span className="font-semibold">
                        {new Date(userData.aiTokenWallet.renewal_date).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                      <div
                        className={`h-2 rounded-full ${
                          userData.aiTokenWallet.current_token_usage >=
                          userData.aiTokenWallet.monthly_token_limit
                            ? 'bg-red-600'
                            : 'bg-blue-600'
                        }`}
                        style={{
                          width: `${
                            Math.min(
                              (userData.aiTokenWallet.current_token_usage /
                                userData.aiTokenWallet.monthly_token_limit) *
                                100,
                              100
                            ) || 0
                          }%`,
                        }}
                      />
                    </div>

                    <TokenLimitEditor
                      userId={userId}
                      wallet={userData.aiTokenWallet}
                      planLimit={
                        planConfigs[userData.subscription?.plan_type ?? userData.aiTokenWallet.plan_type]
                          ?.tokenLimit
                      }
                      onSaved={(wallet) =>
                        setUserData((prev) => (prev ? { ...prev, aiTokenWallet: wallet } : prev))
                      }
                    />

                    <div className="pt-3 border-t border-gray-200 mt-3">
                      {resetTokensMsg && (
                        <p
                          className={`mb-2 text-xs ${
                            resetTokensMsg.startsWith('Token usage reset')
                              ? 'text-green-700'
                              : 'text-red-600'
                          }`}
                        >
                          {resetTokensMsg}
                        </p>
                      )}
                      {!resetConfirm ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setResetTokensMsg('');
                            setResetConfirm(true);
                          }}
                        >
                          Reset token usage
                        </Button>
                      ) : (
                        <div className="space-y-2">
                          <p className="text-xs text-gray-600">
                            Set this user&apos;s token usage back to 0 for the current period?
                            The monthly limit and renewal date stay unchanged.
                          </p>
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              disabled={resettingTokens}
                              onClick={handleResetTokenUsage}
                            >
                              {resettingTokens ? 'Resetting…' : 'Yes, reset to 0'}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={resettingTokens}
                              onClick={() => setResetConfirm(false)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

