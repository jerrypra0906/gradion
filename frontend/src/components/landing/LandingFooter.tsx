'use client';

import Link from 'next/link';
import { CMSContent } from '@/lib/api';
import { parseLandingSection } from '@/lib/landingCms';
import { GradionLogo } from '@/components/landing/GradionLogo';
import { useTranslation } from '@/hooks/useTranslation';

interface LandingFooterProps {
  cmsContent?: CMSContent | null;
  loading?: boolean;
}

export function LandingFooter({ cmsContent = null, loading = false }: LandingFooterProps) {
  const { language } = useTranslation();
  const content = parseLandingSection('footer', cmsContent, language);

  return (
    <footer className="mt-auto">
      <div className="bg-g-navy px-5 py-12 text-center text-white md:py-16">
        {loading ? (
          <div className="mx-auto h-24 max-w-xl animate-pulse rounded bg-white/5" />
        ) : (
          <div className="mx-auto max-w-2xl">
            <h2 className="font-display text-[26px] font-extrabold leading-tight md:text-4xl">{content.ctaTitle}</h2>
            <Link
              href={content.cta.href}
              className="mx-auto mt-6 flex min-h-[52px] max-w-sm items-center justify-center rounded-2xl bg-g-teal px-8 font-bold text-g-navy hover:bg-[#4FD0BE]"
            >
              {content.cta.label}
            </Link>
          </div>
        )}
      </div>

      <div className="bg-[#0b1433] px-5 py-10 text-[#C9D2EA]">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-8 md:grid-cols-4">
            <div>
              <GradionLogo onDark size="sm" />
              <p className="mt-3 text-sm leading-relaxed">{content.tagline}</p>
            </div>
            <div className="grid grid-cols-3 gap-4 md:col-span-3">
              {content.linkGroups.map((group) => (
                <div key={group.title}>
                  <h4 className="mb-2 text-sm font-bold text-white">{group.title}</h4>
                  <ul className="space-y-1">
                    {group.links.map((link) => (
                      <li key={`${group.title}-${link.href}`}>
                        <Link href={link.href} className="inline-flex min-h-[36px] items-center text-sm underline underline-offset-2 hover:text-white">
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-8 border-t border-white/10 pt-6 text-center text-sm">{content.copyright}</p>
        </div>
      </div>
    </footer>
  );
}
