'use client';

import { CMSContent } from '@/lib/api';
import { parseLandingSection } from '@/lib/landingCms';
import { Heart, Sparkles, Users } from 'lucide-react';
import { useTranslation } from '@/hooks/useTranslation';
import { Eyebrow } from '@/components/landing/ParentChildIllustration';

interface FamilyValueSectionProps {
  cmsContent: CMSContent | null;
  loading: boolean;
}

const icons = [Heart, Sparkles, Users];
const tints = ['bg-g-teal-bg text-g-teal-ink', 'bg-g-amber-bg text-g-amber-ink', 'bg-g-gray text-g-navy'];

export function FamilyValueSection({ cmsContent, loading }: FamilyValueSectionProps) {
  const { language } = useTranslation();
  const content = parseLandingSection('why-different', cmsContent, language);

  return (
    <section className="bg-[#FBF7F2] py-12 md:py-20">
      <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
        <div className="mb-8 max-w-2xl">
          <Eyebrow>{language === 'id' ? 'Mengapa Gradion' : 'Why Gradion'}</Eyebrow>
          <h2 className="mt-2 font-display text-[26px] font-extrabold leading-tight text-g-navy md:text-4xl">{content.title}</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-g-body md:text-lg">{content.subtitle}</p>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-[20px] bg-white/60" />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-3 md:gap-5">
            {content.cards.map((card, index) => {
              const Icon = icons[index % icons.length];
              return (
                <div key={`${card.title}-${index}`} className="rounded-[20px] border border-g-line bg-white p-5 md:p-7">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tints[index % tints.length]}`}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-display text-[18px] font-bold leading-snug text-g-navy">{card.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-g-mut">{card.description}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
