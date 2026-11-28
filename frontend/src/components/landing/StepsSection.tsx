'use client';

import Link from 'next/link';
import { CMSContent } from '@/lib/api';
import { parseLandingSection } from '@/lib/landingCms';
import { useTranslation } from '@/hooks/useTranslation';
import { Eyebrow } from '@/components/landing/ParentChildIllustration';

interface StepsSectionProps {
  cmsContent: CMSContent | null;
  loading: boolean;
}

export function StepsSection({ cmsContent, loading }: StepsSectionProps) {
  const { language } = useTranslation();
  const content = parseLandingSection('steps', cmsContent, language);

  const dots = ['bg-g-navy text-white', 'bg-g-teal text-g-navy', 'bg-g-amber text-g-navy'];
  return (
    <section className="bg-white py-12 md:py-20">
      <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
        <div className="mb-8 max-w-2xl">
          <Eyebrow>{language === 'id' ? 'Cara kerja' : 'How it works'}</Eyebrow>
          <h2 className="mt-2 font-display text-[26px] font-extrabold leading-tight text-g-navy md:text-4xl">{content.title}</h2>
          {loading ? (
            <div className="mt-3 h-8 max-w-xl animate-pulse rounded bg-g-gray" />
          ) : (
            <p className="mt-3 text-[15px] leading-relaxed text-g-body md:text-lg">{content.subtitle}</p>
          )}
        </div>

        <ol className="grid gap-5 md:grid-cols-3 md:gap-8">
          {content.steps.map((item, index) => (
            <li key={`${item.title}-${index}`} className="flex gap-4 md:flex-col">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display font-extrabold ${dots[index % dots.length]}`}>
                {index + 1}
              </span>
              <div>
                <h3 className="font-display text-[17px] font-bold text-g-navy">{item.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-g-mut">{item.description}</p>
              </div>
            </li>
          ))}
        </ol>

        <Link
          href={content.cta.href}
          className="mt-8 flex min-h-[52px] items-center justify-center rounded-2xl bg-g-navy px-8 font-bold text-white hover:bg-[#0b1433] md:inline-flex"
        >
          {content.cta.label}
        </Link>
      </div>
    </section>
  );
}
