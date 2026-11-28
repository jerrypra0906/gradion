'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { BookOpen, Search } from 'lucide-react';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { apiClient, ApiResponse, CMSContent } from '@/lib/api';
import { LANDING_SECTION_SLUGS } from '@/lib/landingCms';
import { ResponsiveAd } from '@/components/ads';
import { siteUrl, siteName } from '@/lib/site';
import { useTranslation } from '@/hooks/useTranslation';

export default function ResourcesPage() {
  const { language } = useTranslation();
  const [resources, setResources] = useState<CMSContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('all');

  useEffect(() => {
    fetchResources();
  }, []);

  const fetchResources = async () => {
    try {
      setLoading(true);
      // Fetch all published CMS content, excluding landing page sections and legal pages
      const excludeSlugs = [
        ...LANDING_SECTION_SLUGS,
        'vision-mission',
        'contact',
        'privacy',
        'terms',
      ];
      const response = await apiClient.get<ApiResponse<CMSContent[]>>('/cms?limit=50');
      
      if (response.data.success && response.data.data) {
        // Filter out landing page sections and legal pages
        const filtered = response.data.data.filter(
          (item) => !excludeSlugs.includes(item.slug)
        );
        setResources(filtered);
      }
    } catch (err) {
      console.error('Failed to fetch resources:', err);
    } finally {
      setLoading(false);
    }
  };

  // Generate structured data for SEO
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `Knowledge Hub — ${siteName}`,
    description:
      'Articles and guides about autism, ABA-aligned practice, therapy, and supporting children with ASD.',
    url: `${siteUrl}/resources`,
    inLanguage: ['id-ID', 'en-US'],
    publisher: {
      '@type': 'Organization',
      name: siteName,
      logo: {
        '@type': 'ImageObject',
        url: `${siteUrl}/gradion-logo.svg`,
      },
    },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: resources.length,
      itemListElement: resources.map((resource, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'Article',
          name: resource.title,
          url: `${siteUrl}/cms/${resource.slug}`,
        },
      })),
    },
  };

  const id = language === 'id';
  const q = query.trim().toLowerCase();
  const visible = resources.filter((r) => {
    const text = `${r.title} ${r.content_html}`.toLowerCase();
    if (q && !text.includes(q)) return false;
    if (topic !== 'all' && !text.includes(topic.toLowerCase())) return false;
    return true;
  });
  const topics = id
    ? ['Dasar ABA', 'Reinforcer', 'Komunikasi', 'Perilaku']
    : ['ABA basics', 'Reinforcer', 'Communication', 'Behaviour'];
  const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  return (
    <div className="flex min-h-screen flex-col bg-g-bg font-sans">
      <Script
        id="resources-structured-data"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <PublicHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 md:py-12">
        <span className="text-xs font-bold uppercase tracking-[0.04em] text-g-teal-ink">
          {id ? 'Pusat Pengetahuan' : 'Knowledge hub'}
        </span>
        <h1 className="mt-2 max-w-2xl font-display text-[26px] font-extrabold leading-tight text-g-navy md:text-4xl">
          {id ? 'Artikel dan panduan untuk Ayah Bunda' : 'Articles and guides for parents'}
        </h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-g-body md:text-lg">
          {id ? 'Materi tentang ABA, terapi, dan mendampingi perkembangan anak.' : "On ABA, therapy, and supporting your child's development."}
        </p>

        <div className="relative mt-5 max-w-xl">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-g-mut" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={id ? 'Cari topik, misalnya reinforcer' : 'Search a topic, e.g. reinforcer'}
            aria-label={id ? 'Cari artikel' : 'Search articles'}
            className="min-h-[52px] w-full rounded-[14px] border-2 border-g-line bg-white pl-12 pr-4 text-base text-g-navy placeholder:text-g-mut focus:border-g-teal focus:outline-none focus:ring-2 focus:ring-g-teal/30"
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {['all', ...topics].map((tp) => (
            <button
              key={tp}
              type="button"
              aria-pressed={topic === tp}
              onClick={() => setTopic(tp)}
              className={`min-h-[44px] rounded-full border-2 px-4 text-sm ${
                topic === tp ? 'border-g-teal bg-g-teal-bg font-bold text-g-navy' : 'border-g-line bg-white text-g-navy'
              }`}
            >
              {tp === 'all' ? (id ? 'Semua' : 'All') : tp}
            </button>
          ))}
        </div>

        {process.env.NEXT_PUBLIC_ADSENSE_SLOT_RESOURCES && (
          <ResponsiveAd adSlot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_RESOURCES} placement="header" className="mt-6" />
        )}

        <div className="mt-6">
          {loading ? (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-44 animate-pulse rounded-[20px] bg-white" />
              ))}
            </div>
          ) : visible.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-5">
              {visible.map((resource, index) => {
                const text = plain(resource.content_html);
                const minutes = Math.max(1, Math.round(text.split(' ').length / 200));
                return (
                  <div key={resource.id} className="contents">
                    <Link
                      href={`/cms/${resource.slug}`}
                      className="group flex flex-col rounded-[20px] border border-g-line bg-white p-5 transition-colors hover:border-g-teal"
                    >
                      <span className="text-xs font-bold uppercase tracking-[0.04em] text-g-teal-ink">
                        {id ? `${minutes} menit baca` : `${minutes} min read`}
                      </span>
                      <h2 className="mt-1.5 font-display text-[17px] font-bold leading-snug text-g-navy">{resource.title}</h2>
                      <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-g-mut">{text.slice(0, 220)}</p>
                      <span className="mt-3 text-sm font-bold text-g-teal-ink underline underline-offset-2">
                        {id ? 'Baca artikel' : 'Read article'}
                      </span>
                      {resource.updated_at && (
                        <span className="mt-1 text-xs text-g-mut">
                          {id ? 'Diperbarui' : 'Updated'}{' '}
                          {new Date(resource.updated_at).toLocaleDateString(id ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                        </span>
                      )}
                    </Link>
                    {(index + 1) % 6 === 0 && process.env.NEXT_PUBLIC_ADSENSE_SLOT_RESOURCES && (
                      <div className="col-span-full">
                        <ResponsiveAd adSlot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_RESOURCES} placement="inline" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mx-auto max-w-md rounded-[20px] border border-g-line bg-white px-6 py-10 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-g-teal-bg">
                <BookOpen className="h-7 w-7 text-g-teal-ink" aria-hidden />
              </div>
              <h2 className="font-display text-lg font-bold text-g-navy">
                {resources.length === 0
                  ? id ? 'Artikel pertama segera hadir' : 'First articles coming soon'
                  : id ? 'Tidak ada artikel yang cocok' : 'No matching articles'}
              </h2>
              <p className="mt-2 text-sm text-g-mut">
                {resources.length === 0
                  ? id
                    ? 'Sementara itu, Ayah Bunda dapat membaca Panduan singkat di dalam setiap sesi.'
                    : 'Meanwhile, every session has a short Guide inside it.'
                  : id
                    ? 'Coba kata kunci lain atau pilih "Semua".'
                    : 'Try another keyword or choose "All".'}
              </p>
            </div>
          )}
        </div>

        {process.env.NEXT_PUBLIC_ADSENSE_SLOT_RESOURCES && (
          <ResponsiveAd adSlot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_RESOURCES} placement="footer" className="mt-12" />
        )}
      </main>

      <LandingFooter />
    </div>
  );
}
