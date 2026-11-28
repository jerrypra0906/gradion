'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { CMSContent } from '@/lib/api';
import {
  applyTemplate,
  parseLandingSection,
  PricingPlanContent,
} from '@/lib/landingCms';
import { useTranslation } from '@/hooks/useTranslation';
import { Eyebrow } from '@/components/landing/ParentChildIllustration';

interface AvailablePlan {
  weeks: number;
  aiAccess: boolean;
  monthlyTokenLimit: number;
  price: number;
}

interface AvailablePlans {
  free: AvailablePlan;
  pro: AvailablePlan;
  premium: AvailablePlan;
  therapist?: AvailablePlan;
}

interface PricingSectionProps {
  plans: AvailablePlans | null;
  loading: boolean;
  isAuthenticated: boolean;
  cmsContent: CMSContent | null;
}

function formatPrice(price: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(price);
}

function formatWeeks(weeks: number) {
  if (weeks === 1) return '1 minggu';
  if (weeks === 4) return '1 bulan';
  if (weeks === 12) return '3 bulan';
  if (weeks === 52) return '1 tahun';
  return `${weeks} minggu`;
}

function gridClassForPlanCount(count: number) {
  if (count <= 1) return 'md:grid-cols-1';
  if (count === 2) return 'md:grid-cols-2';
  if (count === 4) return 'md:grid-cols-2 lg:grid-cols-4';
  return 'md:grid-cols-3';
}

function resolvePlanDisplay(
  plan: PricingPlanContent,
  apiPlans: AvailablePlans | null
): { price: number; period: string; tokenLimit?: number } {
  const subscriptionKey = plan.subscriptionKey;
  const linkedPlan =
    subscriptionKey && apiPlans && subscriptionKey in apiPlans
      ? apiPlans[subscriptionKey as keyof AvailablePlans]
      : null;

  const price =
    plan.price !== null && plan.price !== undefined
      ? plan.price
      : linkedPlan && subscriptionKey !== 'free'
        ? linkedPlan.price
        : 0;

  const period = plan.periodLabel || (linkedPlan ? formatWeeks(linkedPlan.weeks) : '');

  return {
    price,
    period,
    tokenLimit: linkedPlan?.monthlyTokenLimit,
  };
}

export function PricingSection({
  plans,
  loading,
  isAuthenticated,
  cmsContent,
}: PricingSectionProps) {
  const { language } = useTranslation();
  const content = parseLandingSection('pricing', cmsContent, language);

  const renderFeatures = (plan: PricingPlanContent, tokenLimit?: number) =>
    plan.features.map((feature) => {
      const label = tokenLimit
        ? applyTemplate(feature, { monthlyTokenLimit: tokenLimit.toLocaleString('id-ID') })
        : feature;
      return (
        <li key={`${plan.id}-${label}`} className="flex items-start gap-2 text-sm">
          <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-g-teal" aria-hidden />
          {label}
        </li>
      );
    });

  return (
    <section className="bg-[#FBF7F2] py-12 md:py-20" id="pricing">
      <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
        <div className="mb-8 max-w-2xl">
          <Eyebrow>{language === 'id' ? 'Harga' : 'Pricing'}</Eyebrow>
          <h2 className="mt-2 font-display text-[26px] font-extrabold leading-tight text-g-navy md:text-4xl">{content.title}</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-g-body md:text-lg">{content.subtitle}</p>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-96 animate-pulse rounded-[20px] bg-white/70" />
            ))}
          </div>
        ) : content.plans.length > 0 ? (
          <div className={`grid items-stretch gap-3 md:gap-5 ${gridClassForPlanCount(content.plans.length)}`}>
            {content.plans.map((plan) => {
              const display = resolvePlanDisplay(plan, plans);
              const dark = !!plan.highlighted;
              const checkoutHref = plan.checkoutPlan ? `/dashboard/checkout?plan=${plan.checkoutPlan}` : '/register';
              const href = !isAuthenticated ? '/register' : plan.checkoutPlan ? checkoutHref : null;
              const label = !isAuthenticated ? plan.ctaLabel : plan.ctaLabelAuthenticated || plan.ctaLabel;

              return (
                <div
                  key={plan.id}
                  className={`flex flex-col rounded-[22px] p-5 md:p-7 ${
                    dark ? 'bg-g-navy text-white' : 'border border-g-line bg-white text-g-navy'
                  }`}
                >
                  {plan.badge ? (
                    <span className="mb-3 w-fit rounded-full bg-g-amber px-2.5 py-1 text-xs font-bold text-g-navy">{plan.badge}</span>
                  ) : null}
                  <h3 className="font-display text-xl font-bold">{plan.name}</h3>
                  <div className="mt-2">
                    <span className="font-display text-[30px] font-extrabold">{formatPrice(display.price)}</span>
                    {display.period ? (
                      <span className={`text-sm font-bold ${dark ? 'text-g-navy-soft' : 'text-g-mut'}`}> / {display.period}</span>
                    ) : null}
                  </div>
                  <p className={`mt-1 text-sm ${dark ? 'text-g-navy-soft' : 'text-g-mut'}`}>{plan.tagline}</p>
                  <ul className={`mb-6 mt-4 flex-1 space-y-2 ${dark ? 'text-white' : 'text-g-navy'}`}>
                    {renderFeatures(plan, display.tokenLimit)}
                  </ul>
                  {href ? (
                    <Link
                      href={href}
                      className={`flex min-h-[52px] items-center justify-center rounded-2xl font-bold transition-colors ${
                        dark ? 'bg-g-teal text-g-navy hover:bg-[#4FD0BE]' : 'border-2 border-g-line bg-white text-g-navy hover:border-g-navy/40'
                      }`}
                    >
                      {label}
                    </Link>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </section>
  );
}
