'use client';

import { CMSContent } from '@/lib/api';
import { parseLandingSection } from '@/lib/landingCms';
import { ParentChildIllustration } from '@/components/landing/ParentChildIllustration';
import { useTranslation } from '@/hooks/useTranslation';

interface MomentsCtaSectionProps {
  cmsContent: CMSContent | null;
  loading: boolean;
}

export function MomentsCtaSection({ cmsContent, loading }: MomentsCtaSectionProps) {
  const { language } = useTranslation();
  const content = parseLandingSection('moments-cta', cmsContent, language);

  return (
    <section className="bg-g-navy py-12 text-center text-white md:py-20">
      <div className="mx-auto max-w-2xl px-5 sm:px-6">
        <ParentChildIllustration className="mx-auto h-auto w-[220px] md:w-[280px]" />
        {loading ? (
          <div className="mx-auto mt-6 h-24 max-w-lg animate-pulse rounded bg-white/10" />
        ) : (
          <>
            <h2 className="mt-6 font-display text-[26px] font-extrabold leading-tight md:text-4xl">{content.title}</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-g-navy-soft md:text-lg">{content.body}</p>
          </>
        )}
      </div>
    </section>
  );
}
