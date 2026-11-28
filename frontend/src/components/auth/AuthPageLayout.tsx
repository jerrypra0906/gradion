import { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { AuthNav } from '@/components/auth/AuthNav';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { GradionLogo } from '@/components/landing/GradionLogo';

interface AuthPageLayoutProps {
  active: 'login' | 'register';
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  /** Hero line, e.g. "Selamat datang kembali," */
  sideTitle?: string;
  /** Teal second line of the hero, e.g. "Ayah Bunda" */
  sideHighlight?: string;
  sideDescription?: string;
  /** false: phones get a plain back + logo bar instead of the navy hero (multi-step forms). */
  mobileHero?: boolean;
  /** Where the mobile back arrow goes when mobileHero is false. */
  backHref?: string;
  /** Overrides backHref, e.g. to step back inside a multi-step form. */
  onBack?: () => void;
}

/**
 * Design A1/A2: on a phone the page opens with a navy hero (white logo,
 * greeting, one line) and the form sits directly on cream — no card, no
 * marketing nav. On desktop the same hero becomes the left panel.
 */
export function AuthPageLayout({
  active,
  title,
  subtitle,
  children,
  sideTitle = 'Selamat datang kembali,',
  sideHighlight = 'Ayah Bunda',
  sideDescription = 'Lanjutkan pendampingan anak hari ini.',
  mobileHero = true,
  backHref = '/',
  onBack,
}: AuthPageLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#FBF7F2] font-sans text-g-navy">
      <div className="hidden lg:block">
        <AuthNav active={active} />
      </div>

      <div className="flex flex-1 flex-col lg:flex-row">
        {/* Hero — top of the page on mobile, left panel on desktop */}
        {!mobileHero && (
          <div className="flex h-14 items-center justify-between px-3 lg:hidden">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="flex h-11 w-11 items-center justify-center rounded-full text-g-navy"
                aria-label="Kembali"
              >
                <ChevronLeft className="h-6 w-6" aria-hidden />
              </button>
            ) : (
              <Link
                href={backHref}
                className="flex h-11 w-11 items-center justify-center rounded-full text-g-navy"
                aria-label="Kembali"
              >
                <ChevronLeft className="h-6 w-6" aria-hidden />
              </Link>
            )}
            <GradionLogo size="sm" />
          </div>
        )}
        <aside className={`relative overflow-hidden rounded-b-[28px] bg-g-navy ${mobileHero ? '' : 'hidden'} px-5 pb-7 pt-5 text-white lg:flex lg:w-[44%] lg:items-center lg:rounded-none lg:px-14 lg:py-16 xl:w-[42%]`}>
          <div className="pointer-events-none absolute -right-20 -top-24 hidden h-96 w-96 rounded-full bg-g-teal/10 blur-3xl lg:block" />
          <div className="relative">
            <Link href="/" className="inline-flex lg:hidden" aria-label="Gradion">
              <GradionLogo onDark size="sm" />
            </Link>
            <h1 className="mt-5 font-display text-[28px] font-extrabold leading-[1.2] lg:mt-0 lg:text-[44px]">
              {sideTitle}
              <br />
              <span className="text-g-teal">{sideHighlight}</span>
            </h1>
            <p className="mt-3 text-[15px] text-g-navy-soft lg:mt-5 lg:max-w-md lg:text-lg">{sideDescription}</p>
          </div>
        </aside>

        {/* Form */}
        <main className="flex flex-1 justify-center px-5 py-6 lg:items-center lg:px-10 lg:py-14">
          <div className="w-full max-w-md">
            <div className="lg:rounded-[24px] lg:border lg:border-g-line lg:bg-white lg:p-8">
              {/* With the navy hero, phones get the title from the hero; without it, here. */}
              {title && (
                <div className={mobileHero ? 'mb-6 hidden lg:block' : 'mb-6'}>
                  <h2 className="font-display text-2xl font-extrabold text-g-navy lg:text-[26px]">{title}</h2>
                  {subtitle && <div className="mt-2 text-[15px] text-g-mut lg:text-sm">{subtitle}</div>}
                </div>
              )}
              {children}
              {subtitle && mobileHero && (
                <div className="mt-6 text-center text-sm text-g-mut lg:hidden">{subtitle}</div>
              )}
            </div>
          </div>
        </main>
      </div>

      <div className="hidden lg:block">
        <LandingFooter />
      </div>
    </div>
  );
}
