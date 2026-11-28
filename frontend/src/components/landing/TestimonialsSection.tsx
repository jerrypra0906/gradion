'use client';

import { CMSContent } from '@/lib/api';
import { parseLandingSection } from '@/lib/landingCms';
import { Quote } from 'lucide-react';
import { useTranslation } from '@/hooks/useTranslation';

interface TestimonialsSectionProps {
  cmsContent: CMSContent | null;
  loading: boolean;
}

export function TestimonialsSection({ cmsContent, loading }: TestimonialsSectionProps) {
  const { language } = useTranslation();
  const content = parseLandingSection('success-stories', cmsContent, language);

  return (
    <section className="bg-[#FBF7F2] py-12 md:py-20">
      <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
        <h2 className="mb-8 font-display text-[26px] font-extrabold leading-tight text-g-navy md:text-4xl">
          {content.title}
        </h2>

        {loading ? (
          <div className="h-64 bg-gray-100 animate-pulse rounded-xl max-w-4xl mx-auto" />
        ) : (
          <div
            className={`grid gap-3 md:gap-5 ${
              content.testimonials.length === 1
                ? 'max-w-xl mx-auto'
                : content.testimonials.length === 2
                  ? 'md:grid-cols-2'
                  : 'md:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {content.testimonials.map((testimonial, index) => (
              <div
                key={`${testimonial.author}-${index}`}
                className="rounded-[20px] border border-g-line bg-white p-5 md:p-7"
              >
                <Quote className="mb-3 h-7 w-7 text-g-teal" aria-hidden />
                <p className="mb-4 text-[15px] leading-relaxed text-g-body">
                  &ldquo;{testimonial.quote}&rdquo;
                </p>
                <p className="text-sm font-bold text-g-navy">— {testimonial.author}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
