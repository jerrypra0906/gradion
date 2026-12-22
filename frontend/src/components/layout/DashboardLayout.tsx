'use client';

import { ReactNode, useEffect, useState } from 'react';
import { BugReportButton } from '@/components/feedback/BugReportButton';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/authStore';
import {
  BarChart3,
  BookOpen,
  Home,
  LogOut,
  Menu,
  PenLine,
  Target,
  User,
  UserCircle,
  X,
  type LucideIcon,
} from 'lucide-react';
import { BannerStrip } from '@/components/BannerStrip';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { GradionLogo } from '@/components/landing/GradionLogo';
import { useTranslation } from '@/hooks/useTranslation';
import { getAuthToken, type BannerAudience } from '@/lib/api';
import { canOpenPath } from '@/lib/pageAccess';
import { cn } from '@/lib/utils';
import type { TranslationKey } from '@/lib/translations';

interface DashboardLayoutProps {
  children: ReactNode;
}

type NavItem = { href: string; label: string; icon: LucideIcon };

type AdminMenuItem = {
  href: string;
  label: string;
};

type AdminMenuGroup = {
  title: string;
  items: AdminMenuItem[];
};

function buildAdminMenuGroups(t: (key: TranslationKey) => string): AdminMenuGroup[] {
  return [
    {
      title: t('adminMenuUsersBilling'),
      items: [
        { href: '/dashboard/admin/analytics', label: t('analytics') },
        { href: '/dashboard/admin/users', label: t('users') },
        { href: '/dashboard/admin/role-access', label: t('roleAccess') },
        { href: '/dashboard/admin/quota', label: t('quota') },
        { href: '/dashboard/admin/subscriptions/plans', label: t('plans') },
        { href: '/dashboard/admin/promotion-codes', label: t('promoCodes') },
        { href: '/dashboard/sessions', label: t('sessions') },
      ],
    },
    {
      title: t('adminMenuContent'),
      items: [
        { href: '/dashboard/cms', label: t('cms') },
        { href: '/dashboard/landing-page', label: t('landingPage') },
        { href: '/dashboard/banners', label: t('banners') },
        { href: '/dashboard/goals', label: t('goals') },
        { href: '/dashboard/modules', label: t('modules') },
      ],
    },
    {
      title: t('adminMenuAba'),
      items: [
        { href: '/dashboard/admin/initial-observation-template', label: t('adminMenuInitialObservation') },
        { href: '/dashboard/admin/learning-modules', label: t('adminMenuModulesCms') },
        { href: '/dashboard/admin/master-programs', label: t('adminMenuMasterPrograms') },
        { href: '/dashboard/admin/autism-cases', label: t('adminMenuAutismCases') },
      ],
    },
    {
      title: t('adminMenuTools'),
      items: [
        { href: '/dashboard/admin/ai-content-review', label: t('adminMenuAiReview') },
        { href: '/dashboard/admin/video-validation', label: t('videoValidation') },
        { href: '/dashboard/admin/send-email', label: t('adminMenuSendEmail') },
      ],
    },
  ];
}

/** Already in the staff menu, so not repeated under the admin headings. */
const STAFF_NAV = new Set(['/dashboard/goals', '/dashboard/modules', '/dashboard/sessions']);

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, logout, fetchCurrentUser } = useAuthStore();
  const { t, language } = useTranslation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isAdmin = user?.role === 'admin';
  // Everyone else sees only the pages an admin opened to their role.
  const adminMenuGroups = buildAdminMenuGroups(t)
    .map((group) => ({ ...group, items: group.items.filter((item) => canOpenPath(user, item.href)) }))
    .map((group) =>
      isAdmin ? group : { ...group, items: group.items.filter((item) => !STAFF_NAV.has(item.href)) },
    )
    .filter((group) => group.items.length > 0);

  const isAdminPathActive = (href: string) => {
    if (href === '/dashboard/admin/subscriptions/plans') {
      return pathname.startsWith('/dashboard/admin/subscriptions');
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  useEffect(() => {
    if (!isAuthenticated) {
      const token = getAuthToken();
      if (token) {
        fetchCurrentUser();
      } else {
        router.push('/');
      }
    }
  }, [isAuthenticated, router, fetchCurrentUser]);

  if (!isAuthenticated || !user) {
    return null;
  }

  const handleLogout = () => {
    logout();
    router.push('/');
  };

  const bannerAudience: BannerAudience =
    user.role === 'parent'
      ? 'parents'
      : user.role === 'therapist' || user.role === 'consultant'
        ? 'therapists'
        : 'all';

  const isParent = user.role === 'parent';
  const isStaff = !isParent && !isAdmin;
  const id = language === 'id';

  const isActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  /** The five destinations from the design's bottom tab bar. */
  const primaryNavAll: NavItem[] = [
    { href: '/dashboard', label: id ? 'Beranda' : 'Home', icon: Home },
    { href: '/dashboard/children', label: id ? 'Anak' : 'Children', icon: User },
    {
      href: '/dashboard/logs',
      label: isParent ? (id ? 'Catatan' : 'Notes') : t('activityLogs'),
      icon: PenLine,
    },
    { href: '/dashboard/reports', label: id ? 'Laporan' : 'Reports', icon: BarChart3 },
    { href: '/dashboard/profile', label: id ? 'Profil' : 'Profile', icon: UserCircle },
  ];
  const profileNav = primaryNavAll[4];
  const primaryNav = primaryNavAll.filter((item) => canOpenPath(user, item.href));

  const secondaryNav: NavItem[] = [
    { href: '/dashboard/modules', label: id ? 'Modul belajar' : 'Learning modules', icon: BookOpen },
    ...(isStaff ? [{ href: '/dashboard/goals', label: t('goals'), icon: Target }] : []),
  ].filter((item) => canOpenPath(user, item.href));

  // Bottom tabs: parents get the design's five. Staff and admin swap "Profil"
  // for "Menu", which opens a sheet holding everything else.
  const bottomNav = isParent ? primaryNav : primaryNav.filter((item) => item !== profileNav);

  // The guided session runs full-screen with its own sticky footer; a tab bar
  // under a one-tap trial button invites mis-taps.
  // Same for add-child + assessment: a focused flow with its own footer (design B2/B3).
  const focusMode = pathname.includes('/aba-program') || pathname === '/dashboard/children/new';

  const initials = (user.name || '?').trim().charAt(0).toUpperCase();
  const roleLabel =
    user.role === 'parent' ? (id ? 'Orang tua' : 'Parent') : user.role.charAt(0).toUpperCase() + user.role.slice(1);

  const sideLink = (item: NavItem) => {
    const Icon = item.icon;
    const active = isActive(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-[15px] transition-colors',
          active
            ? 'bg-g-teal-bg font-bold text-g-navy'
            : 'font-medium text-g-mut hover:bg-g-bg hover:text-g-navy',
        )}
      >
        <Icon className={cn('h-5 w-5 shrink-0', active ? 'text-g-teal-ink' : '')} aria-hidden />
        {item.label}
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-g-bg font-sans text-g-navy lg:flex">
      {/* ---------- Desktop sidebar ---------- */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[264px] lg:shrink-0 lg:flex-col lg:border-r lg:border-g-line lg:bg-white">
        <div className="px-5 pb-4 pt-6">
          <Link href="/dashboard" className="inline-flex rounded-lg transition-opacity hover:opacity-85">
            <GradionLogo size="sm" />
          </Link>
        </div>
        <nav aria-label={id ? 'Navigasi utama' : 'Main navigation'} className="flex-1 overflow-y-auto px-3 pb-4">
          <div className="space-y-1">{primaryNav.map(sideLink)}</div>
          <p className="mb-2 mt-6 px-3 text-xs font-bold uppercase tracking-[0.04em] text-g-mut">
            {id ? 'Belajar' : 'Learn'}
          </p>
          <div className="space-y-1">{secondaryNav.map(sideLink)}</div>
          {!isParent &&
            adminMenuGroups.map((group) => (
              <div key={group.title}>
                <p className="mb-2 mt-6 px-3 text-xs font-bold uppercase tracking-[0.04em] text-g-mut">
                  {group.title}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'block rounded-lg px-3 py-2 text-sm transition-colors',
                        isAdminPathActive(item.href)
                          ? 'bg-g-teal-bg font-bold text-g-navy'
                          : 'text-g-mut hover:bg-g-bg hover:text-g-navy',
                      )}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
        </nav>
        <div className="border-t border-g-line p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-g-teal font-display text-base font-extrabold text-g-navy">
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-g-navy" title={user.name}>
                {user.name}
              </p>
              <p className="text-xs text-g-mut">{roleLabel}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-[0.04em] text-g-mut">{id ? 'Bahasa' : 'Language'}</span>
            <LanguageSwitcher />
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-sm font-bold text-g-danger hover:bg-g-amber-bg"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            {t('logout')}
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {/* ---------- Mobile top bar ---------- */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-g-line bg-white/95 px-4 backdrop-blur lg:hidden">
          <Link href="/dashboard" className="inline-flex rounded-lg">
            <GradionLogo size="sm" />
          </Link>
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
          </div>
        </header>

        <BannerStrip audience={bannerAudience} />

        <main
          className={cn(
            'mx-auto w-full max-w-[1120px] flex-1 px-4 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8',
            pathname === '/dashboard/children/new' ? 'pb-6' : focusMode ? 'pb-28' : 'pb-28 lg:pb-12',
          )}
        >
          {children}
        </main>
      </div>

      {/* Parents can report a problem from any page (draggable). */}
      {isParent && <BugReportButton language={id ? 'id' : 'en'} />}

      {/* ---------- Mobile bottom tab bar ---------- */}
      {!focusMode && (
        <nav
          aria-label={id ? 'Navigasi utama' : 'Main navigation'}
          className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col border-t border-g-line bg-white pb-[max(8px,env(safe-area-inset-bottom))] lg:hidden"
        >
          {bottomNav.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px]',
                  active ? 'font-bold text-g-navy' : 'text-g-mut',
                )}
              >
                <Icon className="h-[22px] w-[22px]" strokeWidth={2} aria-hidden />
                {item.label}
              </Link>
            );
          })}
          {!isParent && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-menu"
              className={cn(
                'flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px]',
                mobileMenuOpen ? 'font-bold text-g-navy' : 'text-g-mut',
              )}
            >
              <Menu className="h-[22px] w-[22px]" aria-hidden />
              Menu
            </button>
          )}
        </nav>
      )}

      {/* ---------- Mobile "Menu" sheet (staff/admin) ---------- */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" id="mobile-menu" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label={id ? 'Tutup menu' : 'Close menu'}
            className="absolute inset-0 bg-g-navy/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-white p-5 pb-8">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-g-teal font-display font-extrabold text-g-navy">
                  {initials}
                </span>
                <div>
                  <p className="font-bold text-g-navy">{user.name}</p>
                  <p className="text-xs text-g-mut">{roleLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-g-line"
                aria-label={id ? 'Tutup menu' : 'Close menu'}
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="space-y-1" onClick={() => setMobileMenuOpen(false)}>
              {sideLink(profileNav)}
              {secondaryNav.map(sideLink)}
            </div>
            {!isParent &&
              adminMenuGroups.map((group) => (
                <div key={group.title} onClick={() => setMobileMenuOpen(false)}>
                  <p className="mb-1 mt-5 px-3 text-xs font-bold uppercase tracking-[0.04em] text-g-mut">
                    {group.title}
                  </p>
                  {group.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex min-h-[44px] items-center rounded-xl px-3 text-sm',
                        isAdminPathActive(item.href) ? 'bg-g-teal-bg font-bold text-g-navy' : 'text-g-mut',
                      )}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                handleLogout();
              }}
              className="mt-5 flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 font-bold text-g-danger"
            >
              <LogOut className="h-5 w-5" aria-hidden />
              {t('logout')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
