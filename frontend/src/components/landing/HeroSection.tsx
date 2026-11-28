'use client';

import Link from 'next/link';
import { CMSContent } from '@/lib/api';
import { LandingNav } from '@/components/landing/LandingNav';
import { ParentChildIllustration } from '@/components/landing/ParentChildIllustration';
import { parseLandingSection } from '@/lib/landingCms';
import { useTranslation } from '@/hooks/useTranslation';

interface HeroSectionProps {
  cmsContent: CMSContent | null;
  navCmsContent: CMSContent | null;
  loading: boolean;
}

export function HeroSection({ cmsContent, navCmsContent, loading }: HeroSectionProps) {
  const { language } = useTranslation();
  const content = parseLandingSection('hero', cmsContent, language);

  if (loading) {
    return (
      <section className="relative bg-[#152354] text-white overflow-hidden min-h-[520px]">
        <LandingNav cmsContent={navCmsContent} loading />
      </section>
    );
  }

  return (
    <section className="relative overflow-hidden bg-g-navy text-white">
      <LandingNav cmsContent={navCmsContent} loading={false} />

      <div className="relative mx-auto max-w-6xl px-5 pb-12 pt-24 sm:px-6 md:pb-20 md:pt-32 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
          <div>
            <span className="inline-flex rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-[#BFE9E2]">
              {content.badge}
            </span>
            <h1 className="mt-5 font-display text-[34px] font-extrabold leading-[1.15] md:text-5xl lg:text-[3.4rem]">
              {content.headline}
              <br />
              <span className="text-g-teal">{content.headlineHighlight}</span>
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-g-navy-soft md:text-lg">{content.subtitle}</p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link
                href={content.primaryCta.href}
                className="flex min-h-[52px] items-center justify-center rounded-2xl bg-g-teal px-7 font-bold text-g-navy hover:bg-[#4FD0BE]"
              >
                {content.primaryCta.label}
              </Link>
              <Link
                href={content.secondaryCta.href}
                className="flex min-h-[52px] items-center justify-center rounded-2xl border-2 border-white/25 px-7 font-bold text-white hover:bg-white/10"
              >
                {content.secondaryCta.label}
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-3 gap-3 border-t border-white/15 pt-5">
              {content.trustBadges.map((item) => (
                <div key={item.label}>
                  <div className="text-sm font-bold text-white">{item.label}</div>
                  <div className="mt-0.5 text-xs text-g-navy-soft">{item.sub}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="hidden justify-center lg:flex">
            <div className="w-full max-w-md rounded-[28px] bg-g-teal-bg p-10">
              <ParentChildIllustration className="h-auto w-full" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
