'use client';

import { useEffect, useState } from 'react';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { LegalDocument } from '@/components/layout/LegalDocument';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { useTranslation } from '@/hooks/useTranslation';
import { apiClient, ApiResponse, CMSContent } from '@/lib/api';

// Only import DOMPurify on client side
let DOMPurify: any;
if (typeof window !== 'undefined') {
  DOMPurify = require('isomorphic-dompurify');
}

const DEFAULT_CONTENT_HTML = `
<section>
  <h2 class="text-2xl font-semibold text-gray-900 mt-8 mb-4">1. Introduction</h2>
  <p>
    Gradion ("we," "our," or "us") is committed to protecting your privacy.
    This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use
    our platform and services.
  </p>
</section>

<section>
  <h2 class="text-2xl font-semibold text-gray-900 mt-8 mb-4">2. Information We Collect</h2>
  <h3 class="text-xl font-semibold text-gray-900 mt-6 mb-3">2.1 Personal Information</h3>
  <p>We may collect the following personal information:</p>
  <ul class="list-disc pl-6 space-y-2">
    <li>Name, email address, and phone number</li>
    <li>Child's name, birthdate, and diagnosis information (for parents)</li>
    <li>Professional credentials and clinic information (for therapists)</li>
    <li>Payment and billing information</li>
  </ul>

  <h3 class="text-xl font-semibold text-gray-900 mt-6 mb-3">2.2 Usage Data</h3>
  <p>
    We automatically collect information about how you interact with our platform, including session logs,
    progress tracking data, and device information.
  </p>
</section>

<section>
  <h2 class="text-2xl font-semibold text-gray-900 mt-8 mb-4">3. How We Use Your Information</h2>
  <p>We use the information we collect to:</p>
  <ul class="list-disc pl-6 space-y-2">
    <li>Provide, maintain, and improve our services</li>
    <li>Process transactions and manage subscriptions</li>
    <li>Enable communication between parents and therapists</li>
    <li>Generate progress reports and analytics</li>
    <li>Send important updates and notifications</li>
    <li>Comply with legal obligations</li>
  </ul>
</section>

<section>
  <h2 class="text-2xl font-semibold text-gray-900 mt-8 mb-4">4. Data Security</h2>
  <p>
    We implement industry-standard security measures to protect your data, including encryption in transit
    and at rest, secure authentication, and regular security audits. However, no method of transmission over
    the internet is 100% secure.
  </p>
</section>

<section>
  <h2 class="text-2xl font-semibold text-gray-900 mt-8 mb-4">5. Data Sharing and Disclosure</h2>
  <p>We do not sell your personal information. We may share your information only in the following cases:</p>
  <ul class="list-disc pl-6 space-y-2">
    <li>With therapists linked to your child's account (with your consent)</li>
    <li>With service providers who assist in operating our platform (under strict confidentiality agreements)</li>
    <li>When required by law or to protect our rights and safety</li>
    <li>In connection with a business transfer (merger, acquisition, etc.)</li>
  </ul>
</section>

<section>
  <h2 class="text-2xl font-semibold text-gray-900 mt-8 mb-4">6. Your Rights</h2>
  <p>You have the right to:</p>
  <ul class="list-disc pl-6 space-y-2">
    <li>Access and review your personal information</li>
    <li>Request corrections to inaccurate data</li>
    <li>Request deletion of your account and data</li>
    <li>Opt-out of certain communications</li>
    <li>Export your data in a portable format</li>
  </ul>
  <p class="mt-4">
    To exercise these rights, please contact us at
    <a href="mailto:support@gradion.org" class="text-blue-600 hover:text-blue-500 font-medium">
      support@gradion.org
    </a>.
  </p>
</section>

<section>
  <h2 class="text-2xl font-semibold text-gray-900 mt-8 mb-4">7. Children's Privacy</h2>
  <p>
    Our platform is designed to help parents track their children's progress. All child-related data is
    collected and managed by parents or legal guardians. We do not knowingly collect information directly
    from children without parental consent.
  </p>
</section>

<section>
  <h2 class="text-2xl font-semibold text-gray-900 mt-8 mb-4">8. Changes to This Policy</h2>
  <p>
    We may update this Privacy Policy from time to time. We will notify you of any material changes by
    posting the new policy on this page and updating the "Last updated" date.
  </p>
</section>

<section>
  <h2 class="text-2xl font-semibold text-gray-900 mt-8 mb-4">9. Contact Us</h2>
  <p>
    If you have questions about this Privacy Policy, please contact us at
    <a href="mailto:support@gradion.org" class="text-blue-600 hover:text-blue-500 font-medium">
      support@gradion.org
    </a>.
  </p>
</section>
`;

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
      const response = await apiClient.get<ApiResponse<CMSContent>>(`/cms/privacy?lang=${language === 'id' ? 'id' : 'en'}`).catch(() => null);
      if (response?.data.success && response.data.data) {
        const rawHtml = response.data.data.content_html || '';
        const cleanHtml = DOMPurify ? DOMPurify.sanitize(rawHtml, { USE_PROFILES: { html: true } }) : rawHtml;
        setCmsContent(response.data.data);
        setSanitizedHtml(cleanHtml);
      } else {
        // Use default content HTML
        const cleanHtml = DOMPurify ? DOMPurify.sanitize(DEFAULT_CONTENT_HTML, { USE_PROFILES: { html: true } }) : DEFAULT_CONTENT_HTML;
        setSanitizedHtml(cleanHtml);
      }
    } catch (err) {
      // CMS content not found or not published, use default
      console.log('Using default privacy policy content');
      const cleanHtml = DOMPurify ? DOMPurify.sanitize(DEFAULT_CONTENT_HTML, { USE_PROFILES: { html: true } }) : DEFAULT_CONTENT_HTML;
      setSanitizedHtml(cleanHtml);
    } finally {
      setLoading(false);
    }
  };

  const displayTitle = cmsContent?.title || (language === 'id' ? 'Kebijakan Privasi' : 'Privacy Policy');
  const displayDate = new Date(cmsContent?.updated_at || Date.now()).toLocaleDateString(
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
