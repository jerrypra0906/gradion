'use client';

import Link from 'next/link';
import { GradionLogo } from '@/components/landing/GradionLogo';
import { useAuthStore } from '@/store/authStore';
import { useTranslation } from '@/hooks/useTranslation';

/** White top bar for public pages (design P2–P4): logo, "Masuk" link, navy "Daftar". */
export function PublicHeader() {
  const { isAuthenticated } = useAuthStore();
  const { language } = useTranslation();
  const id = language === 'id';
  return (
    <header className="sticky top-0 z-40 border-b border-g-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="-ml-1 rounded-lg px-1 py-1" aria-label="Gradion">
          <GradionLogo size="sm" />
        </Link>
        <nav className="flex items-center gap-3" aria-label={id ? 'Akun' : 'Account'}>
          <Link href="/resources" className="hidden px-2 text-sm font-bold text-g-navy hover:text-g-teal-ink md:inline">
            {id ? 'Pusat Pengetahuan' : 'Knowledge hub'}
          </Link>
          {isAuthenticated ? (
            <Link href="/dashboard" className="flex min-h-[44px] items-center rounded-xl bg-g-navy px-4 text-sm font-bold text-white">
              {id ? 'Dasbor' : 'Dashboard'}
            </Link>
          ) : (
            <>
              <Link href="/login" className="flex min-h-[44px] items-center px-1 text-sm font-bold text-g-teal-ink underline underline-offset-2">
                {id ? 'Masuk' : 'Sign in'}
              </Link>
              <Link href="/register" className="flex min-h-[44px] items-center rounded-xl bg-g-navy px-4 text-sm font-bold text-white hover:bg-[#0b1433]">
                {id ? 'Daftar' : 'Sign up'}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
