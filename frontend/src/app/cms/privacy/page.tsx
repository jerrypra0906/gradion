'use client';

import { useEffect, useState } from 'react';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { LegalDocument } from '@/components/layout/LegalDocument';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { useTranslation } from '@/hooks/useTranslation';
import { apiClient, ApiResponse, CMSContent, optionalContent } from '@/lib/api';
import { PRIVACY_POLICY_HTML, PRIVACY_POLICY_UPDATED } from '@/content/privacyPolicy';

// Only import DOMPurify on client side
let DOMPurify: any;
if (typeof window !== 'undefined') {
  DOMPurify = require('isomorphic-dompurify');
}

/** Built-in policy (ID/EN), used when no "privacy" page is published in the CMS. */
function defaultHtml(language: string): string {
  return PRIVACY_POLICY_HTML[language === 'en' ? 'en' : 'id'];
}

export default function PrivacyPolicyPage() {
  const { language } = useTranslation();
  const [cmsContent, setCmsContent] = useState<CMSContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [sanitizedHtml, setSanitizedHtml] = useState('');

  useEffect(() => {
    fetchCMSContent();
    // Refetch so switching language re-reads the copy in that language.
  }, [language]);

  const fetchCMSContent = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get<ApiResponse<CMSContent>>(`/cms/privacy?lang=${language === 'id' ? 'id' : 'en'}`, optionalContent).catch(() => null);
      if (response?.data.success && response.data.data) {
        const rawHtml = response.data.data.content_html || '';
        const cleanHtml = DOMPurify ? DOMPurify.sanitize(rawHtml, { USE_PROFILES: { html: true } }) : rawHtml;
        setCmsContent(response.data.data);
        setSanitizedHtml(cleanHtml);
      } else {
        setCmsContent(null);
        // Use default content HTML
        const cleanHtml = DOMPurify ? DOMPurify.sanitize(defaultHtml(language), { USE_PROFILES: { html: true } }) : defaultHtml(language);
        setSanitizedHtml(cleanHtml);
      }
    } catch (err) {
      // CMS content not found or not published, use default
      console.log('Using default privacy policy content');
      const cleanHtml = DOMPurify ? DOMPurify.sanitize(defaultHtml(language), { USE_PROFILES: { html: true } }) : defaultHtml(language);
      setSanitizedHtml(cleanHtml);
    } finally {
      setLoading(false);
    }
  };

  const displayTitle = cmsContent?.title || (language === 'id' ? 'Kebijakan Privasi' : 'Privacy Policy');
  // The built-in policy carries its own date; never show "today".
  const displayDate = new Date(cmsContent?.updated_at || `${PRIVACY_POLICY_UPDATED}T00:00:00`).toLocaleDateString(
    language === 'id' ? 'id-ID' : 'en-GB',
    { day: 'numeric', month: 'long', year: 'numeric' },
  );

  return (
    <div className="flex min-h-screen flex-col bg-g-bg font-sans">
      <PublicHeader />
      <main className="flex-1">
        <LegalDocument
          active="privacy"
          title={displayTitle}
          updated={displayDate}
          html={sanitizedHtml}
          loading={loading}
          language={language}
        />
      </main>
      <LandingFooter />
    </div>
  );
}
