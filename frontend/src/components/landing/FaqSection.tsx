'use client';

import { useState } from 'react';
import { CMSContent } from '@/lib/api';
import { parseLandingSection } from '@/lib/landingCms';
import { useTranslation } from '@/hooks/useTranslation';
import { Eyebrow } from '@/components/landing/ParentChildIllustration';

interface FaqSectionProps {
  cmsContent: CMSContent | null;
  loading: boolean;
}

export function FaqSection({ cmsContent, loading }: FaqSectionProps) {
  const { language } = useTranslation();
  const content = parseLandingSection('faq', cmsContent, language);
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="bg-white py-12 md:py-20" id="faq">
      <div className="mx-auto max-w-3xl px-5 sm:px-6 lg:px-8">
        <Eyebrow>FAQ</Eyebrow>
        <h2 className="mb-6 mt-2 font-display text-[26px] font-extrabold leading-tight text-g-navy md:text-4xl">{content.title}</h2>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-[20px] bg-g-gray" />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {content.items.map((faq, index) => {
              const isOpen = openIndex === index;
              return (
                <div key={`${faq.question}-${index}`} className="overflow-hidden rounded-[20px] border border-g-line bg-white">
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? null : index)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-4 px-4 py-4 text-left md:px-6"
                    aria-expanded={isOpen}
                  >
                    <span className="font-bold text-g-navy">{faq.question}</span>
                    <span className="shrink-0 text-xl font-bold text-g-teal-ink" aria-hidden>
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>
                  {isOpen && <div className="px-4 pb-5 text-[15px] leading-relaxed text-g-body md:px-6">{faq.answer}</div>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
