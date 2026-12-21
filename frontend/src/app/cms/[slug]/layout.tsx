import type { Metadata } from 'next';
import { siteUrl, siteName } from '@/lib/site';

const baseMetadata: Metadata = {
  title: 'Article',
  description: `${siteName} article — resources about autism, ABA, therapy, and supporting children with ASD.`,
  openGraph: {
    title: `Content | ${siteName}`,
    description: `Articles and resources on ${siteName}.`,
    url: siteUrl,
    siteName,
    images: [
      {
        url: `${siteUrl}/gradion-logo.svg`,
        width: 1200,
        height: 630,
        alt: `${siteName} article`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Content | ${siteName}`,
    description: `Articles and resources on ${siteName}.`,
  },
  robots: {
    index: true,
    follow: true,
  },
};

/** Each article is its own page: point canonical/og:url at the article URL. */
export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const url = `${siteUrl}/cms/${encodeURIComponent(params.slug)}`;
  return {
    ...baseMetadata,
    openGraph: { ...baseMetadata.openGraph, url },
    alternates: { canonical: url },
  };
}

export default function CMSArticleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
