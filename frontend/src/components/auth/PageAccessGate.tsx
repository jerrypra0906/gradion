'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Lock } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useTranslation } from '@/hooks/useTranslation';
import { canOpenPath } from '@/lib/pageAccess';
import { useAuthStore } from '@/store/authStore';

const REFRESH_MS = 60 * 1000;

/**
 * Loads which pages the signed-in role may open (Admin › Role access) and shows
 * a "no access" page for the rest. The API enforces the same rules.
 */
export function PageAccessGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { language } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const loadPageAccess = useAuthStore((s) => s.loadPageAccess);
  const [failed, setFailed] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let lastLoad = 0;
    const load = () => {
      if (Date.now() - lastLoad < REFRESH_MS) return;
      lastLoad = Date.now();
      loadPageAccess().then(
        () => setFailed(false),
        () => {
          lastLoad = 0;
          setFailed(true);
        },
      );
    };
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [userId, loadPageAccess]);

  // Signed out (DashboardLayout redirects) or allowed.
  if (!user || canOpenPath(user, pathname)) return <>{children}</>;

  const id = language === 'id';
  const loading = !user.page_access && !failed;

  return (
    <DashboardLayout>
      {loading ? (
        <p className="py-16 text-center text-g-mut">{id ? 'Memuat…' : 'Loading…'}</p>
      ) : (
        <div className="mx-auto max-w-md py-16 text-center">
          <Lock className="mx-auto h-8 w-8 text-g-mut" aria-hidden />
          <h1 className="mt-4 text-xl font-bold text-g-navy">
            {failed && !user.page_access
              ? id
                ? 'Akses halaman belum bisa diperiksa'
                : 'Could not check page access'
              : id
                ? 'Halaman ini tidak tersedia untuk akun Anda'
                : 'This page is not available for your account'}
          </h1>
          <p className="mt-2 text-g-mut">
            {failed && !user.page_access
              ? id
                ? 'Periksa koneksi Anda, lalu muat ulang halaman.'
                : 'Check your connection, then reload the page.'
              : id
                ? 'Hubungi admin Gradion jika Anda memerlukan akses.'
                : 'Contact a Gradion admin if you need access.'}
          </p>
          <Link href="/dashboard" className="mt-6 inline-block font-bold text-g-teal-ink underline underline-offset-2">
            {id ? 'Kembali ke Beranda' : 'Back to Home'}
          </Link>
        </div>
      )}
    </DashboardLayout>
  );
}
