'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Fingerprint } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { AuthAlert } from '@/components/auth/AuthAlert';
import { PasswordField } from '@/components/auth/PasswordField';
import {
  biometricIsAvailable,
  getRememberedBiometricEmail,
  loginWithBiometric,
  rememberBiometricEmail,
} from '@/lib/biometric';

export function LoginPageContent() {
  const router = useRouter();
  const { login, setSession } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [closedNotice, setClosedNotice] = useState(false);
  const [loading, setLoading] = useState(false);
  const [biometricReady, setBiometricReady] = useState(false);
  const [biometricLoading, setBiometricLoading] = useState(false);

  // Only offer biometrics when the device actually has it (Face ID / Touch ID /
  // fingerprint / Windows Hello) — otherwise the button would always fail.
  // Arriving right after closing an account from Profil › Privasi.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('closed') === '1') setClosedNotice(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const available = await biometricIsAvailable();
      if (!cancelled) setBiometricReady(available);
    })();
    const remembered = getRememberedBiometricEmail();
    if (remembered) setEmail(remembered);
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email, password);
      rememberBiometricEmail(email);
      router.push('/dashboard');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Login failed';
      setError(closedAccountText(message));
    } finally {
      setLoading(false);
    }
  };

  const handleBiometricLogin = async () => {
    if (biometricLoading) return;
    setError('');
    setBiometricLoading(true);
    try {
      const result = await loginWithBiometric(email || undefined);
      setSession(result.token, result.user as never);
      rememberBiometricEmail(result.user.email);
      router.push('/dashboard');
    } catch (err: unknown) {
      setError(closedAccountText(err instanceof Error ? err.message : 'Login biometrik gagal'));
    } finally {
      setBiometricLoading(false);
    }
  };

  return (
    <AuthPageLayout
      active="login"
      title="Masuk ke Gradion"
      subtitle={
        <>
          Belum punya akun?{' '}
          <Link href="/register" className="font-bold text-g-teal-ink underline underline-offset-2 hover:text-g-navy">
            Daftar gratis
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        {closedNotice && !error && (
          <AuthAlert variant="info">
            Akun Anda sudah ditutup dan semua video latihan telah dihapus. Terima kasih telah menggunakan Gradion.
          </AuthAlert>
        )}
        {error && <AuthAlert variant="error">{error}</AuthAlert>}

        {/* Design A1: Google first — most parents sign in with it. */}
        <GoogleAuthButton onAuthenticated={() => router.push('/dashboard')} />

        <div className="relative py-1">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-g-line" />
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="bg-[#FBF7F2] px-3 text-g-mut lg:bg-white">atau dengan email</span>
          </div>
        </div>

        <Input
          variant="brand"
          label="Alamat email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="anda@email.com"
          autoComplete="email"
        />

        <div className="space-y-2">
          <PasswordField
            label="Kata sandi"
            value={password}
            onChange={setPassword}
            required
            autoComplete="current-password"
          />
          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-sm font-bold text-g-teal-ink underline underline-offset-2 hover:text-g-navy"
            >
              Lupa kata sandi?
            </Link>
          </div>
        </div>

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Sedang masuk...' : 'Masuk'}
        </Button>

        {biometricReady && (
          <Button
            type="button"
            variant="outline"
            className="w-full gap-2"
            onClick={handleBiometricLogin}
            disabled={biometricLoading || loading}
          >
            <Fingerprint className="h-5 w-5" aria-hidden />
            {biometricLoading ? 'Memindai…' : 'Masuk dengan sidik jari / wajah'}
          </Button>
        )}

        <p className="pt-2 text-center text-sm text-g-mut">
          Belum menerima email verifikasi?{' '}
          <Link href="/verify-email" className="font-bold text-g-teal-ink underline underline-offset-2 hover:text-g-navy">
            Kirim ulang
          </Link>
        </p>
      </form>
    </AuthPageLayout>
  );
}

/** Closed accounts get a clear Indonesian message; other errors pass through. */
export function closedAccountText(message: string): string {
  return /account has been closed/i.test(message)
    ? 'Akun ini sudah ditutup. Hubungi support@gradion.id jika ingin membukanya kembali.'
    : message;
}
