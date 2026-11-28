'use client';

import { CMSContent } from '@/lib/api';
import { parseLandingSection } from '@/lib/landingCms';
import {
  BarChart3,
  BookOpen,
  Calendar,
  ClipboardList,
  Shield,
  Users,
} from 'lucide-react';
import { useTranslation } from '@/hooks/useTranslation';
import { Eyebrow } from '@/components/landing/ParentChildIllustration';

interface FeatureGridSectionProps {
  cmsContent: CMSContent | null;
  loading: boolean;
}

const featureIcons = [ClipboardList, Users, BarChart3, BookOpen, Shield, Calendar];
const featureTints = ['bg-g-teal-bg text-g-teal-ink', 'bg-g-gray text-g-navy', 'bg-g-amber-bg text-g-amber-ink'];

export function FeatureGridSection({ cmsContent, loading }: FeatureGridSectionProps) {
  const { language } = useTranslation();
  const content = parseLandingSection('features', cmsContent, language);

  return (
    <section className="bg-white py-12 md:py-20" id="features">
      <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
        <div className="mb-8 max-w-2xl">
          <Eyebrow>{language === 'id' ? 'Fitur' : 'Features'}</Eyebrow>
          <h2 className="mt-2 font-display text-[26px] font-extrabold leading-tight text-g-navy md:text-4xl">{content.title}</h2>
          {loading ? (
            <div className="mt-3 h-8 max-w-xl animate-pulse rounded bg-g-gray" />
          ) : (
            <p className="mt-3 text-[15px] leading-relaxed text-g-body md:text-lg">{content.subtitle}</p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {content.features.map((feature, index) => {
            const Icon = featureIcons[index % featureIcons.length];
            return (
              <div key={`${feature.title}-${index}`} className="flex gap-4 rounded-[20px] border border-g-line bg-white p-4 md:p-6">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${featureTints[index % featureTints.length]}`}>
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <h3 className="font-display text-[16px] font-bold text-g-navy">{feature.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-g-mut">{feature.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
