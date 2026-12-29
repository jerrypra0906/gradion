'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Check,
  ChevronRight,
  Compass,
  Copy,
  Fingerprint,
  Globe,
  KeyRound,
  LogOut,
  Shield,
  Sparkles,
} from 'lucide-react';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import {
  BiometricCredential,
  biometricIsAvailable,
  listBiometricCredentials,
  registerBiometric,
  removeBiometricCredential,
} from '@/lib/biometric';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { DashboardPageHeader } from '@/components/dashboard/DashboardPageHeader';
import { DashboardSectionCard } from '@/components/dashboard/DashboardSectionCard';
import { PrivacyConsentSection } from '@/components/dashboard/PrivacyConsentSection';
import { getRoleBadgeClass } from '@/components/dashboard/dashboardBadges';
import { Input } from '@/components/ui/Input';

interface Subscription {
  id: number;
  plan_type: 'free' | 'pro' | 'premium' | 'therapist';
  status: 'active' | 'cancelled' | 'expired' | 'trial';
  start_date: string;
  end_date: string | null;
  created_at: string;
  updated_at: string;
}

interface AITokenWallet {
  id: number;
  plan_type: 'free' | 'pro' | 'premium' | 'therapist';
  monthly_token_limit: number;
  current_token_usage: number;
  renewal_date: string;
}

interface PlanConfig {
  planType?: string;
  name?: string;
  description?: string | null;
  weeks: number;
  aiAccess: boolean;
  monthlyTokenLimit: number;
  price: number;
  isTrial?: boolean;
}

interface AvailablePlan {
  name?: string;
  description?: string | null;
  weeks: number;
  aiAccess: boolean;
  monthlyTokenLimit: number;
  price: number;
}

interface AvailablePlans {
  free: AvailablePlan;
  pro: AvailablePlan;
  premium: AvailablePlan;
  therapist?: AvailablePlan;
}

interface SubscriptionData {
  subscription: Subscription;
  aiWallet: AITokenWallet | null;
  planConfig: PlanConfig;
}

interface UserProfile {
  id: number;
  name: string;
  email: string;
  phone_number: string | null;
  referral_code: string | null;
  points: number;
  referral_signups?: number;
  role: string;
  created_at: string;
  is_email_verified: boolean;
  has_password: boolean;
}

import { Button } from '@/components/ui/Button';
import { PasswordField } from '@/components/auth/PasswordField';
import { apiClient, ApiResponse } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { isClinicalOrAdmin } from '@/lib/roles';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/lib/utils';

export function ProfilePageContent() {
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { t, language } = useTranslation();
  const [subscriptionData, setSubscriptionData] = useState<SubscriptionData | null>(null);
  const [availablePlans, setAvailablePlans] = useState<AvailablePlans | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [requestingPlan, setRequestingPlan] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    email: '',
    phone_number: '',
  });
  const [saving, setSaving] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordErrors, setPasswordErrors] = useState<{
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  // Biometric sign-in (passkeys)
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricDevices, setBiometricDevices] = useState<BiometricCredential[]>([]);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [biometricRemovingId, setBiometricRemovingId] = useState<number | null>(null);
  const [biometricMessage, setBiometricMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Biometric sign-in is only offered on devices that actually have it.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      const supported = await biometricIsAvailable();
      if (cancelled) return;
      setBiometricSupported(supported);
      try {
        const devices = await listBiometricCredentials();
        if (!cancelled) setBiometricDevices(devices);
      } catch {
        // Non-fatal: the section simply shows no devices.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleEnableBiometric = async () => {
    if (biometricBusy) return;
    setBiometricBusy(true);
    setBiometricMessage(null);
    try {
      await registerBiometric();
      setBiometricDevices(await listBiometricCredentials());
      setBiometricMessage({
        type: 'success',
        text: 'Login biometrik aktif di perangkat ini. Lain kali cukup pindai wajah/sidik jari saat masuk.',
      });
    } catch (err) {
      setBiometricMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengaktifkan biometrik',
      });
    } finally {
      setBiometricBusy(false);
    }
  };

  const handleRemoveBiometric = async (id: number) => {
    if (biometricRemovingId) return;
    setBiometricRemovingId(id);
    setBiometricMessage(null);
    try {
      await removeBiometricCredential(id);
      setBiometricDevices((prev) => prev.filter((d) => d.id !== id));
      setBiometricMessage({ type: 'success', text: 'Perangkat biometrik dihapus.' });
    } catch (err) {
      setBiometricMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus perangkat',
      });
    } finally {
      setBiometricRemovingId(null);
    }
  };

  useEffect(() => {
    if (user) {
      // Only fetch subscription data for parents (not clinical staff/admin)
      if (!isClinicalOrAdmin(user.role)) {
        fetchSubscription();
        fetchAvailablePlans();
        fetchProfile();
      } else {
        // For admin/therapists/consultants, just fetch profile and set loading to false when done
        fetchProfile().finally(() => {
          setLoading(false);
        });
      }
    }

    // Check for payment status in URL params (only for parents)
    if (user && !isClinicalOrAdmin(user.role)) {
      const urlParams = new URLSearchParams(window.location.search);
      const paymentStatus = urlParams.get('payment');
      if (paymentStatus) {
        if (paymentStatus === 'success') {
          alert('Payment successful! Your subscription is being activated.');
          fetchSubscription();
        } else if (paymentStatus === 'error') {
          alert('Payment failed. Please try again or contact support.');
        } else if (paymentStatus === 'pending') {
          alert('Payment is pending. Your subscription will be activated once payment is confirmed.');
        }
        // Clean up URL
        window.history.replaceState({}, '', '/dashboard/profile');
      }
    }
  }, [user]);

  const fetchSubscription = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get<ApiResponse<SubscriptionData>>('/subscriptions/me');
      if (response.data.success && response.data.data) {
        setSubscriptionData(response.data.data);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to fetch subscription');
    } finally {
      setLoading(false);
    }
  };

  const fetchAvailablePlans = async () => {
    try {
      const response = await apiClient.get<ApiResponse<AvailablePlans>>('/subscriptions/plans');
      if (response.data.success && response.data.data) {
        setAvailablePlans(response.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch available plans:', err);
    }
  };

  const fetchProfile = async () => {
    try {
      const response = await apiClient.get<ApiResponse<UserProfile>>('/profile/me');
      if (response.data.success && response.data.data) {
        setUserProfile(response.data.data);
        setEditForm({
          email: response.data.data.email,
          phone_number: response.data.data.phone_number || '',
        });
      }
    } catch (err: any) {
      console.error('Failed to fetch profile:', err);
      setError(err.response?.data?.error || 'Failed to fetch profile');
    }
  };

  const handleSaveProfile = async () => {
    try {
      setSaving(true);
      const response = await apiClient.put<ApiResponse<UserProfile>>('/profile/me', {
        email: editForm.email,
        phone_number: editForm.phone_number || null,
      });

      if (response.data.success && response.data.data) {
        setUserProfile(response.data.data);
        setIsEditing(false);
        alert('Profile updated successfully!');
      }
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const validateNewPassword = (pwd: string): string | undefined => {
    if (pwd.length < 6) return 'Password must be at least 6 characters';
    return undefined;
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMessage(null);

    const newPasswordError = validateNewPassword(passwordForm.newPassword);
    if (newPasswordError) {
      setPasswordErrors({ newPassword: newPasswordError });
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordErrors({ confirmPassword: 'Passwords do not match' });
      return;
    }

    setPasswordErrors({});
    setChangingPassword(true);

    try {
      const response = await apiClient.post<ApiResponse<{ message: string }>>(
        '/profile/change-password',
        {
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        },
      );

      if (response.data.success) {
        setPasswordMessage({
          type: 'success',
          text: response.data.data?.message || 'Password changed successfully',
        });
        setPasswordForm({
          currentPassword: '',
          newPassword: '',
          confirmPassword: '',
        });
      }
    } catch (err: any) {
      setPasswordMessage({
        type: 'error',
        text: err.response?.data?.error || 'Failed to change password',
      });
    } finally {
      setChangingPassword(false);
    }
  };

  const copyReferralCode = () => {
    if (userProfile?.referral_code) {
      navigator.clipboard.writeText(userProfile.referral_code);
      alert('Referral code copied to clipboard!');
    }
  };

  const handleRequestSubscription = async (planType: string) => {
    // Redirect to checkout page instead of directly processing
    router.push(`/dashboard/checkout?plan=${planType}`);
  };

  const formatPrice = (price: number) => {
    if (price === 0) return 'Free';
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(price);
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'Not set';
    return new Date(dateString).toLocaleDateString('id-ID', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const isSubscriptionActive = () => {
    if (!subscriptionData) return false;
    const status = subscriptionData.subscription.status;
    if (status !== 'active' && status !== 'trial') return false;
    if (!subscriptionData.subscription.end_date) return true;
    return new Date(subscriptionData.subscription.end_date) > new Date();
  };

  const isOnTrial = () => subscriptionData?.subscription.status === 'trial';

  const getSubscriptionPeriodWeeks = () => {
    if (!subscriptionData) return 0;
    if (
      isOnTrial() &&
      subscriptionData.subscription.start_date &&
      subscriptionData.subscription.end_date
    ) {
      const start = new Date(subscriptionData.subscription.start_date).getTime();
      const end = new Date(subscriptionData.subscription.end_date).getTime();
      return Math.max(1, Math.ceil((end - start) / (1000 * 60 * 60 * 24 * 7)));
    }
    return subscriptionData.planConfig.weeks;
  };

  const getPlanDisplayName = () => {
    if (!subscriptionData) return '';
    const name =
      subscriptionData.planConfig.name ||
      subscriptionData.subscription.plan_type;
    return isOnTrial() ? `${name} (Free Trial)` : name;
  };

  const getDaysRemaining = () => {
    if (!subscriptionData?.subscription?.end_date) return null;
    const endDate = new Date(subscriptionData.subscription.end_date);
    const now = new Date();
    const diffTime = endDate.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  if (!user) return null;

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-8">
          <div className="h-32 animate-pulse rounded-2xl bg-[#152354]/10" />
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-2xl border border-[#E5E8EB] bg-white" />
          ))}
        </div>
      </DashboardLayout>
    );
  }

  if (isClinicalOrAdmin(user.role)) {
    if (error || !userProfile) {
      return (
        <DashboardLayout>
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-8 text-center text-red-700">
            {error || 'Failed to load profile'}
          </div>
        </DashboardLayout>
      );
    }
  } else if (error || !subscriptionData) {
    return (
      <DashboardLayout>
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-8 text-center text-red-700">
          {error || 'Failed to load profile'}
        </div>
      </DashboardLayout>
    );
  }

  const active = subscriptionData ? isSubscriptionActive() : false;
  const daysRemaining = subscriptionData ? getDaysRemaining() : null;

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl space-y-4 lg:space-y-6">
        <DashboardPageHeader title={language === 'id' ? 'Profil' : 'Profile'} />

        {/* Design C9: avatar + name + role chip */}
        <div className="flex items-center gap-3.5">
          <span
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-g-teal font-display text-xl font-extrabold text-g-navy"
            aria-hidden
          >
            {(user.name || '?').charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-[19px] font-bold text-g-navy">{user.name}</p>
            <span
              className={cn(
                'mt-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold capitalize',
                user.role === 'parent' ? 'bg-g-teal-bg text-g-teal-ink' : getRoleBadgeClass(user.role),
              )}
            >
              {user.role === 'parent' ? (language === 'id' ? 'Orang tua' : 'Parent') : user.role}
            </span>
          </div>
        </div>

        <DashboardSectionCard
          title="Account Information"
          action={
            !isEditing ? (
              <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
                Edit Profile
              </Button>
            ) : undefined
          }
        >
          {isEditing ? (
            <div className="space-y-4">
              <Input variant="brand" label="Name" type="text" value={user.name} disabled />
              <p className="-mt-2 text-xs text-[#152354]/50">Name cannot be changed</p>
              <Input
                variant="brand"
                label="Email"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              />
              <Input
                variant="brand"
                label="Phone Number"
                type="tel"
                value={editForm.phone_number}
                onChange={(e) => setEditForm({ ...editForm, phone_number: e.target.value })}
                placeholder="+62 812 3456 7890"
              />
              <div className="flex gap-2 pt-2">
                <Button variant="brand" onClick={handleSaveProfile} disabled={saving}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsEditing(false);
                    if (userProfile) {
                      setEditForm({
                        email: userProfile.email,
                        phone_number: userProfile.phone_number || '',
                      });
                    }
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
              <div>
                <dt className="text-sm font-medium text-[#152354]/55">Name</dt>
                <dd className="mt-1 text-sm font-semibold text-[#152354]">{user.name}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-[#152354]/55">Email</dt>
                <dd className="mt-1 text-sm font-semibold text-[#152354]">
                  {userProfile?.email || user.email}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-[#152354]/55">Phone Number</dt>
                <dd className="mt-1 text-sm font-semibold text-[#152354]">
                  {userProfile?.phone_number || 'Not set'}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-[#152354]/55">Role</dt>
                <dd className="mt-1 text-sm font-semibold capitalize text-[#152354]">
                  {user.role}
                </dd>
              </div>
            </dl>
          )}
        </DashboardSectionCard>

        <DashboardSectionCard
          title="Change Password"
          subtitle={
            userProfile?.has_password
              ? 'Update your account password'
              : 'Your account uses Google Sign-In'
          }
        >
          {userProfile?.has_password ? (
            <form className="max-w-md space-y-4" onSubmit={handleChangePassword}>
              {passwordMessage && (
                <div
                  className={cn(
                    'rounded-lg border px-4 py-3 text-sm',
                    passwordMessage.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-red-200 bg-red-50 text-red-700',
                  )}
                >
                  {passwordMessage.text}
                </div>
              )}

              <PasswordField
                label="Current password"
                value={passwordForm.currentPassword}
                onChange={(value) =>
                  setPasswordForm((prev) => ({ ...prev, currentPassword: value }))
                }
                required
                autoComplete="current-password"
                id="profile-current-password"
              />

              <PasswordField
                label="New password"
                value={passwordForm.newPassword}
                onChange={(value) => {
                  setPasswordForm((prev) => ({ ...prev, newPassword: value }));
                  setPasswordErrors((prev) => ({
                    ...prev,
                    newPassword: validateNewPassword(value),
                    confirmPassword:
                      passwordForm.confirmPassword && value !== passwordForm.confirmPassword
                        ? 'Passwords do not match'
                        : undefined,
                  }));
                }}
                error={passwordErrors.newPassword}
                required
                autoComplete="new-password"
                id="profile-new-password"
              />

              <PasswordField
                label="Confirm new password"
                value={passwordForm.confirmPassword}
                onChange={(value) => {
                  setPasswordForm((prev) => ({ ...prev, confirmPassword: value }));
                  setPasswordErrors((prev) => ({
                    ...prev,
                    confirmPassword:
                      value !== passwordForm.newPassword ? 'Passwords do not match' : undefined,
                  }));
                }}
                error={passwordErrors.confirmPassword}
                required
                autoComplete="new-password"
                id="profile-confirm-password"
              />

              <Button type="submit" variant="brand" disabled={changingPassword}>
                {changingPassword ? 'Saving...' : 'Update password'}
              </Button>
            </form>
          ) : (
            <div className="flex gap-3 rounded-xl border border-[#E5E8EB] bg-[#FDF8F1] p-4 text-sm text-[#152354]/70">
              <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-[#152354]/45" aria-hidden />
              <p>
                This account uses Google Sign-In and does not have a password to change here.
                Continue signing in with Google on the login page.
              </p>
            </div>
          )}
        </DashboardSectionCard>

        {user.role === 'parent' && <PrivacyConsentSection language={language === 'en' ? 'en' : 'id'} />}

        <DashboardSectionCard
          title="Login Biometrik"
          subtitle="Masuk cepat dengan Face ID, Touch ID, sidik jari, atau Windows Hello"
        >
          {biometricMessage && (
            <div
              className={cn(
                'mb-4 rounded-lg border px-4 py-3 text-sm',
                biometricMessage.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700',
              )}
            >
              {biometricMessage.text}
            </div>
          )}

          {!biometricSupported ? (
            <div className="flex gap-3 rounded-xl border border-[#E5E8EB] bg-[#FDF8F1] p-4 text-sm text-[#152354]/70">
              <Fingerprint className="mt-0.5 h-5 w-5 shrink-0 text-[#152354]/45" aria-hidden />
              <p>
                Perangkat atau browser ini belum mendukung login biometrik. Coba buka Gradion di
                HP Anda (Face ID / sidik jari) atau laptop dengan Windows Hello / Touch ID.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="max-w-2xl text-sm text-[#152354]/70">
                Aktifkan di perangkat yang sering Anda pakai. Data biometrik Anda tetap tersimpan
                di perangkat — Gradion hanya menyimpan kunci verifikasi, bukan sidik jari atau
                wajah Anda. Kata sandi tetap bisa dipakai kapan saja.
              </p>

              <Button variant="brand" onClick={handleEnableBiometric} disabled={biometricBusy} className="gap-2">
                <Fingerprint className="h-4 w-4" aria-hidden />
                {biometricBusy ? 'Mendaftarkan…' : 'Aktifkan di perangkat ini'}
              </Button>

              {biometricDevices.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-[#152354]">Perangkat terdaftar</h3>
                  <ul className="divide-y divide-[#E5E8EB] overflow-hidden rounded-xl border border-[#E5E8EB]">
                    {biometricDevices.map((device) => (
                      <li key={device.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#152354]">
                            {device.device_label || 'Perangkat'}
                          </div>
                          <div className="text-xs text-[#152354]/55">
                            Didaftarkan {new Date(device.created_at).toLocaleDateString('id-ID')}
                            {device.last_used_at
                              ? ` · terakhir dipakai ${new Date(device.last_used_at).toLocaleDateString('id-ID')}`
                              : ' · belum pernah dipakai'}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={biometricRemovingId === device.id}
                          onClick={() => handleRemoveBiometric(device.id)}
                        >
                          {biometricRemovingId === device.id ? 'Menghapus…' : 'Hapus'}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </DashboardSectionCard>

        <DashboardSectionCard title={t('referralRewards')}>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-medium text-[#152354]/55">{t('referralCode')}</dt>
              <dd className="mt-1 flex items-center gap-2">
                <span className="font-mono text-lg font-bold text-[#0E6B62]">
                  {userProfile?.referral_code ?? '—'}
                </span>
                {userProfile?.referral_code && (
                  <button
                    type="button"
                    onClick={copyReferralCode}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded px-2 text-sm font-semibold text-[#0E6B62] hover:text-[#005E58] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2BBFAB]/40"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden />
                    Copy
                  </button>
                )}
              </dd>
              <p className="mt-2 text-xs text-[#152354]/50">{t('shareReferralCode')}</p>
              {(userProfile?.referral_signups ?? 0) > 0 && (
                <p className="mt-1 text-xs font-medium text-[#0E6B62]">
                  {userProfile?.referral_signups} friend
                  {userProfile?.referral_signups === 1 ? '' : 's'} registered with your code
                </p>
              )}
            </div>
            <div>
              <dt className="text-sm font-medium text-[#152354]/55">{t('pointsBalance')}</dt>
              <dd className="mt-1 flex items-baseline gap-2">
                <span className="font-montserrat text-3xl font-bold text-[#8A6100]">
                  {(userProfile?.points ?? 0).toLocaleString('id-ID')}
                </span>
                <span className="text-sm text-[#152354]/55">points</span>
              </dd>
              <p className="mt-2 text-xs text-[#152354]/50">
                1 point = 1 Rupiah (≈ Rp {(userProfile?.points ?? 0).toLocaleString('id-ID')} discount
                value). Points can be used at checkout.
              </p>
            </div>
          </dl>
        </DashboardSectionCard>

        {!isClinicalOrAdmin(user.role) && subscriptionData && (
          <DashboardSectionCard
            title="Subscription"
            action={
              <span
                className={cn(
                  'rounded-full px-3 py-1 text-sm font-semibold',
                  active
                    ? isOnTrial()
                      ? 'bg-[#FFB900]/15 text-[#152354] border border-[#FFB900]/40'
                      : 'bg-[#2BBFAB]/10 text-[#0E6B62] border border-[#2BBFAB]/25'
                    : 'bg-red-50 text-red-700 border border-red-200',
                )}
              >
                {active ? (isOnTrial() ? 'Free Trial' : 'Active') : 'Expired'}
              </span>
            }
          >
            {subscriptionData.planConfig.description && (
              <p className="mb-6 text-sm text-[#152354]/65">
                {subscriptionData.planConfig.description}
              </p>
            )}
            <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
              <div>
                <dt className="text-sm font-medium text-[#152354]/55">Plan</dt>
                <dd className="mt-1 text-sm font-semibold text-[#152354]">
                  {getPlanDisplayName()}
                </dd>
                <p className="mt-1 text-xs capitalize text-[#152354]/45">
                  {subscriptionData.subscription.plan_type} plan
                </p>
              </div>
              <div>
                <dt className="text-sm font-medium text-[#152354]/55">Price</dt>
                <dd className="mt-1 text-sm font-semibold text-[#152354]">
                  {isOnTrial() ? (
                    <>
                      Free trial
                      {subscriptionData.planConfig.price > 0 && (
                        <span className="ml-2 text-xs font-normal text-[#152354]/50">
                          (then {formatPrice(subscriptionData.planConfig.price)})
                        </span>
                      )}
                    </>
                  ) : (
                    formatPrice(subscriptionData.planConfig.price)
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-[#152354]/55">Subscription Period</dt>
                <dd className="mt-1 text-sm font-semibold text-[#152354]">
                  {getSubscriptionPeriodWeeks()}{' '}
                  {getSubscriptionPeriodWeeks() === 1 ? 'Week' : 'Weeks'}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-[#152354]/55">AI Features</dt>
                <dd className="mt-1 text-sm font-semibold text-[#152354]">
                  {subscriptionData.planConfig.aiAccess || isOnTrial() ? (
                    <>
                      Included
                      <span className="ml-2 text-xs font-normal text-[#152354]/55">
                        ({subscriptionData.planConfig.monthlyTokenLimit.toLocaleString('id-ID')}{' '}
                        tokens
                        {isOnTrial() ? ' for trial' : '/month'})
                      </span>
                    </>
                  ) : (
                    'Not included'
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-[#152354]/55">Start Date</dt>
                <dd className="mt-1 text-sm font-semibold text-[#152354]">
                  {formatDate(subscriptionData.subscription.start_date)}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-[#152354]/55">End Date</dt>
                <dd className="mt-1 text-sm font-semibold text-[#152354]">
                  {formatDate(subscriptionData.subscription.end_date)}
                </dd>
              </div>
              {daysRemaining !== null && (
                <div>
                  <dt className="text-sm font-medium text-[#152354]/55">Days Remaining</dt>
                  <dd
                    className={cn(
                      'mt-1 text-sm font-semibold',
                      daysRemaining <= 7
                        ? 'text-red-600'
                        : daysRemaining <= 30
                          ? 'text-[#8A6100]'
                          : 'text-[#0E6B62]',
                    )}
                  >
                    {daysRemaining > 0 ? `${daysRemaining} days` : 'Expired'}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-sm font-medium text-[#152354]/55">Status</dt>
                <dd className="mt-1 text-sm font-semibold capitalize text-[#152354]">
                  {subscriptionData.subscription.status}
                </dd>
              </div>
            </dl>

            {isOnTrial() && active && (
              <div className="mt-6 rounded-xl border border-[#2BBFAB]/25 bg-[#2BBFAB]/5 p-4">
                <h4 className="text-sm font-semibold text-[#152354]">Free trial — AI included</h4>
                <p className="mt-2 text-sm text-[#152354]/70">
                  You can use AI to generate Initial Observation reports and Weekly Home Programs
                  (ABA) during your {getSubscriptionPeriodWeeks()}-week trial on the{' '}
                  {subscriptionData.planConfig.name || subscriptionData.subscription.plan_type} plan
                  ({subscriptionData.planConfig.monthlyTokenLimit.toLocaleString('id-ID')} tokens).
                  {daysRemaining !== null && daysRemaining > 0
                    ? ` ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} remaining.`
                    : ''}
                </p>
              </div>
            )}

            {!active && (
              <div className="mt-6 rounded-xl border border-[#FFB900]/30 bg-[#FFB900]/10 p-4">
                <h4 className="text-sm font-semibold text-[#152354]">Subscription Expired</h4>
                <p className="mt-2 text-sm text-[#152354]/70">
                  Your subscription has expired. You can still view your data, but you cannot create
                  or edit logs, children, or goals. Please contact an administrator to renew your
                  subscription.
                </p>
              </div>
            )}
          </DashboardSectionCard>
        )}

        {!isClinicalOrAdmin(user.role) &&
          subscriptionData &&
          subscriptionData.aiWallet &&
          (subscriptionData.planConfig.aiAccess || isOnTrial()) && (
            <DashboardSectionCard
              title="AI Token Wallet"
              subtitle={
                isOnTrial()
                  ? `Trial token pool (from ${subscriptionData.subscription.plan_type} plan settings)`
                  : 'Monthly AI token usage for your plan'
              }
            >
              {(() => {
                // The wallet holds the limit in force, including one set just for this user.
                const tokenLimit = subscriptionData.aiWallet.monthly_token_limit;
                const tokenUsed = subscriptionData.aiWallet.current_token_usage;
                const tokenRemaining = Math.max(0, tokenLimit - tokenUsed);
                return (
                  <>
                    <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
                      <div>
                        <dt className="text-sm font-medium text-[#152354]/55">Monthly Limit</dt>
                        <dd className="mt-1 text-sm font-semibold text-[#152354]">
                          {tokenLimit.toLocaleString('id-ID')} tokens
                        </dd>
                      </div>
                      <div>
                        <dt className="text-sm font-medium text-[#152354]/55">Current Usage</dt>
                        <dd className="mt-1 text-sm font-semibold text-[#152354]">
                          {tokenUsed.toLocaleString('id-ID')} tokens
                        </dd>
                      </div>
                      <div>
                        <dt className="text-sm font-medium text-[#152354]/55">Tokens Remaining</dt>
                        <dd className="mt-1 text-sm font-semibold text-[#0E6B62]">
                          {tokenRemaining.toLocaleString('id-ID')} tokens
                        </dd>
                      </div>
                      <div>
                        <dt className="text-sm font-medium text-[#152354]/55">Renewal Date</dt>
                        <dd className="mt-1 text-sm font-semibold text-[#152354]">
                          {formatDate(subscriptionData.aiWallet.renewal_date)}
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-[#E5E8EB]">
                      <div
                        className="h-full rounded-full bg-[#2BBFAB] transition-all"
                        style={{
                          width: `${Math.min(
                            tokenLimit > 0 ? (tokenUsed / tokenLimit) * 100 : 0,
                            100,
                          )}%`,
                        }}
                      />
                    </div>
                  </>
                );
              })()}
            </DashboardSectionCard>
          )}

        {!isClinicalOrAdmin(user.role) && subscriptionData && (
          <DashboardSectionCard
            title="Available Plans"
            subtitle="Choose a subscription plan that fits your needs. You can apply promotion codes during checkout."
          >
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {availablePlans &&
                (['free', 'pro', 'premium'] as const).map((planType) => {
                  const plan = availablePlans[planType];
                  if (!plan) return null;
                  const isCurrent = subscriptionData.subscription.plan_type === planType;
                  const isUpgrade =
                    planType === 'pro' || planType === 'premium';
                  const canUpgrade = !isCurrent && isUpgrade;

                  const headerBg =
                    planType === 'premium'
                      ? 'bg-[#152354]'
                      : planType === 'pro'
                        ? 'bg-[#0E6B62]'
                        : 'bg-[#152354]/80';

                  return (
                    <div
                      key={planType}
                      className={cn(
                        'overflow-hidden rounded-2xl border-2',
                        isCurrent
                          ? 'border-[#2BBFAB] bg-[#2BBFAB]/5 shadow-md shadow-[#2BBFAB]/10'
                          : 'border-[#E5E8EB] bg-white',
                      )}
                    >
                      <div className={cn('px-4 py-4 text-white', headerBg)}>
                        <div className="flex items-center justify-between">
                          <h4 className="font-montserrat text-lg font-bold">
                            {plan.name || planType}
                          </h4>
                          {isCurrent && (
                            <span className="rounded-full bg-white/20 px-2 py-1 text-xs font-semibold">
                              Current Plan
                            </span>
                          )}
                        </div>
                        <div className="mt-2">
                          <div className="text-2xl font-bold">
                            {formatPrice(plan.price)}
                          </div>
                          {plan.price > 0 && (
                            <div className="text-xs opacity-90">per subscription</div>
                          )}
                        </div>
                      </div>

                      <div className="px-4 py-4">
                        <div className="space-y-3">
                          <div>
                            <div className="text-sm font-medium text-[#152354]/70">
                              Subscription Period
                            </div>
                            <div className="font-montserrat text-lg font-bold text-[#152354]">
                              {plan.weeks} {plan.weeks === 1 ? 'Week' : 'Weeks'}
                            </div>
                          </div>

                          <div className="border-t border-[#E5E8EB] pt-3">
                            <div className="mb-2 text-sm font-medium text-[#152354]/70">Features</div>
                            <ul className="space-y-2 text-sm text-[#152354]/70">
                              <li className="flex items-start gap-2">
                                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2BBFAB]" aria-hidden />
                                <span>Full access to create and edit logs</span>
                              </li>
                              <li className="flex items-start gap-2">
                                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2BBFAB]" aria-hidden />
                                <span>Manage children and goals</span>
                              </li>
                              <li className="flex items-start gap-2">
                                {plan.aiAccess ? (
                                  <>
                                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2BBFAB]" aria-hidden />
                                    <span>
                                      AI Features ({plan.monthlyTokenLimit.toLocaleString()} tokens/month)
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-[#152354]/45">No AI Features</span>
                                )}
                              </li>
                            </ul>
                          </div>

                          <div className="pt-3">
                            {isCurrent ? (
                              <Button variant="outline" className="w-full" disabled>
                                Current Plan
                              </Button>
                            ) : (
                              <Button
                                variant={canUpgrade ? 'brand' : 'outline'}
                                className="w-full"
                                onClick={() => handleRequestSubscription(planType)}
                                disabled={requestingPlan === planType}
                              >
                                {requestingPlan === planType
                                  ? 'Requesting...'
                                  : canUpgrade
                                    ? 'Request Upgrade'
                                    : 'Request Plan'}
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>

            <div className="mt-6 flex gap-3 rounded-xl border border-[#2BBFAB]/20 bg-[#2BBFAB]/5 p-4">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#2BBFAB]" aria-hidden />
              <div>
                <h4 className="text-sm font-semibold text-[#152354]">How to Subscribe</h4>
                <p className="mt-2 text-sm text-[#152354]/70">
                  Click &quot;Request Upgrade&quot; or &quot;Request Plan&quot; to submit your subscription
                  request. An administrator will review and activate your subscription. For immediate
                  activation, please contact support directly.
                </p>
              </div>
            </div>
          </DashboardSectionCard>
        )}
        {/* Settings list — design C9. Logout lives here on mobile (no menu bar for parents). */}
        <section className="rounded-[20px] border border-g-line bg-white px-4 py-2 sm:px-6">
          <div className="flex min-h-[56px] items-center justify-between gap-3 border-b border-g-line">
            <span className="flex items-center gap-3 font-bold text-g-navy">
              <Globe className="h-5 w-5" aria-hidden />
              {language === 'id' ? 'Bahasa' : 'Language'}
            </span>
            <LanguageSwitcher />
          </div>
          <Link
            href="/dashboard?tour=1"
            className="flex min-h-[56px] items-center justify-between gap-3 border-b border-g-line font-bold text-g-navy"
          >
            <span className="flex items-center gap-3">
              <Compass className="h-5 w-5" aria-hidden />
              {language === 'id' ? 'Lihat tur aplikasi lagi' : 'Replay the app tour'}
            </span>
            <ChevronRight className="h-5 w-5 text-g-mut" aria-hidden />
          </Link>
          <Link
            href="/cms/privacy"
            className="flex min-h-[56px] items-center justify-between gap-3 border-b border-g-line font-bold text-g-navy"
          >
            <span className="flex items-center gap-3">
              <Shield className="h-5 w-5" aria-hidden />
              {language === 'id' ? 'Privasi & syarat' : 'Privacy & terms'}
            </span>
            <ChevronRight className="h-5 w-5 text-g-mut" aria-hidden />
          </Link>
          <button
            type="button"
            onClick={() => {
              logout();
              router.push('/');
            }}
            className="flex min-h-[56px] w-full items-center gap-3 font-bold text-g-danger"
          >
            <LogOut className="h-5 w-5" aria-hidden />
            {language === 'id' ? 'Keluar' : 'Log out'}
          </button>
        </section>
      </div>
    </DashboardLayout>
  );
}

