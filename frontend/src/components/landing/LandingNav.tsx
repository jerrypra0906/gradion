'use client';

import Link from 'next/link';
import { CMSContent } from '@/lib/api';
import { parseLandingSection } from '@/lib/landingCms';
import { GradionLogo } from '@/components/landing/GradionLogo';
import { useTranslation } from '@/hooks/useTranslation';

interface LandingNavProps {
  cmsContent?: CMSContent | null;
  loading?: boolean;
}

export function LandingNav({ cmsContent, loading = false }: LandingNavProps) {
  const { language } = useTranslation();
  const content = parseLandingSection('landing-nav', cmsContent, language);

  if (loading) {
    return (
      <header className="absolute left-0 right-0 top-0 z-50">
        <div className="h-16 border-b border-g-line bg-white md:h-[4.5rem]" />
      </header>
    );
  }

  return (
    <header className="absolute left-0 right-0 top-0 z-50">
      <div className="border-b border-g-line bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 md:h-[4.5rem] lg:px-8">
          <Link href="/" className="-ml-1 flex items-center rounded-lg px-1 py-1 transition-opacity hover:opacity-85">
            <GradionLogo size="md" />
          </Link>
          <nav className="flex items-center gap-2 sm:gap-4" aria-label="Akun">
            <a href="#features" className="hidden px-2 text-sm font-bold text-g-navy hover:text-g-teal-ink md:inline">
              {language === 'id' ? 'Fitur' : 'Features'}
            </a>
            <a href="#pricing" className="hidden px-2 text-sm font-bold text-g-navy hover:text-g-teal-ink md:inline">
              {language === 'id' ? 'Harga' : 'Pricing'}
            </a>
            <Link href="/resources" className="hidden px-2 text-sm font-bold text-g-navy hover:text-g-teal-ink md:inline">
              {language === 'id' ? 'Pusat Pengetahuan' : 'Knowledge hub'}
            </Link>
            <Link href="/login" className="flex min-h-[44px] items-center px-2 text-sm font-bold text-g-teal-ink underline underline-offset-2">
              {content.loginLabel}
            </Link>
            <Link
              href="/register"
              className="flex min-h-[44px] items-center rounded-xl bg-g-navy px-4 text-sm font-bold text-white hover:bg-[#0b1433]"
            >
              <span className="md:hidden">{content.mobileRegisterLabel}</span>
              <span className="hidden md:inline">{content.registerLabel}</span>
            </Link>
          </nav>
        </div>
      </div>
    </header>
  );
}
