'use client';

import { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { MailCheck } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { AuthAlert } from '@/components/auth/AuthAlert';

type Status = 'idle' | 'verifying' | 'success' | 'error';

/** The auth API answers in English; parents only ever see Indonesian here. */
function verifyErrorText(raw: string): string {
  const msg = raw.toLowerCase();
  if (msg.includes('already been used')) {
    return 'Tautan ini sudah pernah dipakai. Jika email sudah terkonfirmasi, silakan langsung masuk.';
  }
  if (msg.includes('expired')) {
    return 'Tautan konfirmasi sudah kedaluwarsa. Masukkan email Anda di bawah untuk menerima tautan baru.';
  }
  return 'Tautan konfirmasi tidak valid. Masukkan email Anda di bawah untuk menerima tautan baru.';
}

function resendResultText(raw: string): string {
  if (raw.toLowerCase().includes('already verified')) {
    return 'Email ini sudah terkonfirmasi. Silakan masuk.';
  }
  return 'Jika email ini terdaftar, tautan konfirmasi baru sudah dikirim. Periksa kotak masuk dan folder Spam/Promosi.';
}

function resendErrorText(raw: string): string {
  const wait = raw.match(/wait (\d+) minute/i);
  if (wait) {
    return `Tunggu ${wait[1]} menit lagi sebelum meminta email konfirmasi baru.`;
  }
  return 'Gagal mengirim ulang email konfirmasi. Coba lagi sebentar lagi.';
}

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const verifyEmail = useAuthStore((state) => state.verifyEmail);
  const resendVerification = useAuthStore((state) => state.resendVerification);

  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [resendEmail, setResendEmail] = useState('');
  const [resendLoading, setResendLoading] = useState(false);
  const [resendInfo, setResendInfo] = useState('');
  const [resendError, setResendError] = useState('');
  const token = searchParams.get('token');
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;

    const run = async () => {
      setStatus('verifying');
      try {
        await verifyEmail(token);
        setStatus('success');
        setTimeout(() => router.push('/login'), 2500);
      } catch (err: unknown) {
        setStatus('error');
        setError(verifyErrorText(err instanceof Error ? err.message : ''));
      }
    };

    run();
  }, [token, verifyEmail, router]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    setResendLoading(true);
    setResendInfo('');
    setResendError('');
    try {
      const result = await resendVerification(resendEmail.trim());
      setResendInfo(resendResultText(result));
    } catch (err: unknown) {
      setResendError(resendErrorText(err instanceof Error ? err.message : ''));
    } finally {
      setResendLoading(false);
    }
  };

  const checkingLink = Boolean(token) && status !== 'error';
  const title = !token
    ? 'Cek email Anda'
    : status === 'success'
      ? 'Email terkonfirmasi'
      : status === 'error'
        ? 'Tautan tidak berhasil'
        : 'Mengonfirmasi email…';

  return (
    <AuthPageLayout
      active="register"
      mobileHero={false}
      backHref="/login"
      sideTitle="Satu langkah lagi,"
      sideHighlight="cek email Anda"
      sideDescription="Konfirmasi email supaya akun Anda aman dan bisa dipakai masuk."
      title={title}
      subtitle={
        !token ? (
          <>
            Kami sudah mengirim email berjudul <strong>Konfirmasi akun Gradion Anda</strong>.
            Buka email itu, lalu ketuk tombol <strong>Konfirmasi email saya</strong>.
          </>
        ) : undefined
      }
    >
      <div className="space-y-5">
        {!token && (
          <div className="flex gap-3 rounded-2xl bg-g-teal-bg p-4 text-sm leading-relaxed text-g-teal-ink">
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            <p>
              Email belum masuk? Tunggu 2–3 menit, lalu periksa folder <strong>Spam</strong> atau{' '}
              <strong>Promosi</strong>. Masih tidak ada? Kirim ulang di bawah ini.
            </p>
          </div>
        )}

        {checkingLink && status !== 'success' && (
          <AuthAlert variant="info">Sedang mengonfirmasi email Anda…</AuthAlert>
        )}

        {status === 'success' && (
          <AuthAlert variant="success">
            Email berhasil dikonfirmasi. Sekarang Anda bisa masuk.
            <p className="mt-2 text-sm opacity-90">Mengalihkan ke halaman masuk…</p>
          </AuthAlert>
        )}

        {status === 'error' && <AuthAlert variant="error">{error}</AuthAlert>}

        {(!token || status === 'error') && (
          <form onSubmit={handleResend} className="space-y-4">
            {resendInfo && <AuthAlert variant="success">{resendInfo}</AuthAlert>}
            {resendError && <AuthAlert variant="error">{resendError}</AuthAlert>}
            <Input
              variant="brand"
              label="Alamat email"
              type="email"
              required
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              placeholder="anda@email.com"
              autoComplete="email"
            />
            <Button type="submit" variant="brand" className="w-full" disabled={resendLoading}>
              {resendLoading ? 'Mengirim…' : 'Kirim ulang email konfirmasi'}
            </Button>
          </form>
        )}

        <p className="text-center text-sm text-gradion-navy/55">
          {status === 'success' ? 'Tidak dialihkan otomatis?' : 'Sudah mengonfirmasi email?'}{' '}
          <Link href="/login" className="font-medium text-g-teal-ink hover:text-g-navy">
            Masuk
          </Link>
        </p>
      </div>
    </AuthPageLayout>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FBF7F2] px-4 text-g-navy">
          Memuat…
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
