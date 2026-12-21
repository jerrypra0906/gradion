'use client';

import { GoogleLogin, CredentialResponse } from '@react-oauth/google';
import { useState } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/store/authStore';

interface GoogleAuthButtonProps {
  onAuthenticated?: () => void;
  requirePrivacyAgreement?: boolean;
  agreedToPrivacy?: boolean;
  onPrivacyAgreementChange?: (agreed: boolean) => void;
}

export function GoogleAuthButton({ 
  onAuthenticated, 
  requirePrivacyAgreement = false,
  agreedToPrivacy = false,
  onPrivacyAgreementChange
}: GoogleAuthButtonProps) {
  const [error, setError] = useState<string | null>(null);
  const [showPrivacyError, setShowPrivacyError] = useState(false);
  /** A new Google account from the login page: ask for the agreement, then reuse the credential. */
  const [pendingCredential, setPendingCredential] = useState<string | null>(null);
  const [lateAgreement, setLateAgreement] = useState(false);
  const [busy, setBusy] = useState(false);
  const loginWithGoogle = useAuthStore((state) => state.loginWithGoogle);
  const clientId =
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    '716619312677-upn6u3mi723ridd90qugdhhubc026jod.apps.googleusercontent.com';

  if (!clientId) {
    return null;
  }

  const handleSuccess = async (credentialResponse: CredentialResponse) => {
    if (!credentialResponse.credential) {
      setError('Unable to sign in with Google. Please try again.');
      return;
    }

    // Check privacy agreement if required
    if (requirePrivacyAgreement && !agreedToPrivacy) {
      setShowPrivacyError(true);
      setError('Anda harus menyetujui Kebijakan Privasi untuk masuk dengan Google.');
      return;
    }

    try {
      await loginWithGoogle(credentialResponse.credential, {
        acceptTerms: requirePrivacyAgreement && agreedToPrivacy,
        language: 'id',
      });
      setError(null);
      setShowPrivacyError(false);
      onAuthenticated?.();
    } catch (err: any) {
      if (err?.code === 'terms_required') {
        setPendingCredential(credentialResponse.credential);
        setLateAgreement(false);
        setError(null);
        return;
      }
      setError(/account has been closed/i.test(err?.message || '')
        ? 'Akun ini sudah ditutup. Hubungi support@gradion.id jika ingin membukanya kembali.'
        : err.message || 'Google sign-in failed.');
    }
  };

  const finishNewGoogleAccount = async () => {
    if (!pendingCredential || !lateAgreement) return;
    setBusy(true);
    try {
      await loginWithGoogle(pendingCredential, { acceptTerms: true, language: 'id' });
      setPendingCredential(null);
      setError(null);
      onAuthenticated?.();
    } catch (err: any) {
      setPendingCredential(null);
      setError(err.message || 'Google sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (pendingCredential) {
    return (
      <div className="space-y-3 rounded-xl border border-g-line bg-white p-4">
        <p className="text-sm font-semibold text-g-navy">Akun baru dengan Google</p>
        <p className="text-sm text-g-body">Sebelum akun dibuat, mohon setujui syarat berikut.</p>
        <label htmlFor="google-late-agreement" className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-g-body">
          <input
            id="google-late-agreement"
            type="checkbox"
            checked={lateAgreement}
            onChange={(e) => setLateAgreement(e.target.checked)}
            className="mt-0.5 h-[22px] w-[22px] shrink-0 accent-[#2BBFAB]"
          />
          <span>
            Saya telah membaca dan menyetujui{' '}
            <Link href="/cms/terms" target="_blank" rel="noopener noreferrer" className="font-bold text-g-teal-ink underline">
              Syarat Layanan
            </Link>{' '}
            dan{' '}
            <Link href="/cms/privacy" target="_blank" rel="noopener noreferrer" className="font-bold text-g-teal-ink underline">
              Kebijakan Privasi
            </Link>{' '}
            Gradion.
          </span>
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void finishNewGoogleAccount()}
            disabled={!lateAgreement || busy}
            className="min-h-[44px] flex-1 rounded-xl bg-g-navy px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Membuat akun…' : 'Buat akun'}
          </button>
          <button
            type="button"
            onClick={() => setPendingCredential(null)}
            disabled={busy}
            className="min-h-[44px] rounded-xl border border-g-line px-4 text-sm font-semibold text-g-navy"
          >
            Batal
          </button>
        </div>
        {error && (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  const handleError = () => {
    setError('Google sign-in was cancelled or failed. Please try again.');
  };

  return (
    <div className="space-y-3">
      {requirePrivacyAgreement && (
        <div className="flex items-start">
          <div className="flex items-center h-5">
            <input
              id="google-privacy-agreement"
              type="checkbox"
              checked={agreedToPrivacy}
              onChange={(e) => {
                onPrivacyAgreementChange?.(e.target.checked);
                setShowPrivacyError(false);
                setError(null);
              }}
              className="h-4 w-4 rounded border-gradion-grey text-gradion-teal-strong focus:ring-gradion-teal"
            />
          </div>
          <div className="ml-3 text-sm">
            <label htmlFor="google-privacy-agreement" className="text-gradion-navy/70 cursor-pointer text-sm">
              Saya telah membaca dan menyetujui{' '}
              <Link
                href="/cms/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-g-teal-ink hover:text-g-navy underline"
                onClick={(e) => e.stopPropagation()}
              >
                Syarat Layanan
              </Link>{' '}
              dan{' '}
              <Link
                href="/cms/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-g-teal-ink hover:text-g-navy underline"
                onClick={(e) => e.stopPropagation()}
              >
                Kebijakan Privasi
              </Link>
            </label>
          </div>
        </div>
      )}
      <div className={requirePrivacyAgreement && !agreedToPrivacy ? 'opacity-50 pointer-events-none' : ''}>
        <GoogleLogin 
          onSuccess={handleSuccess} 
          onError={handleError}
        />
      </div>
      {error && (
        <p className="text-sm text-red-600 text-center" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

