'use client';

import { useEffect, useState } from 'react';
import { Clock, Mail, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { useTranslation } from '@/hooks/useTranslation';
import { apiClient, ApiResponse, CMSContent, optionalContent } from '@/lib/api';

// Only import DOMPurify on client side
let DOMPurify: any;
if (typeof window !== 'undefined') {
  DOMPurify = require('isomorphic-dompurify');
}

export default function ContactPage() {
  const { language } = useTranslation();
  const [cmsContent, setCmsContent] = useState<CMSContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [sanitizedHtml, setSanitizedHtml] = useState('');
  
  // Contact form state
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState(false);
  const [formLoading, setFormLoading] = useState(false);

  useEffect(() => {
    fetchCMSContent();
    // Refetch so switching language re-reads the copy in that language.
  }, [language]);

  const fetchCMSContent = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get<ApiResponse<CMSContent>>(`/cms/contact?lang=${language === 'id' ? 'id' : 'en'}`, optionalContent).catch(() => null);
      if (response?.data.success && response.data.data) {
        const rawHtml = response.data.data.content_html || '';
        const cleanHtml = DOMPurify ? DOMPurify.sanitize(rawHtml, { USE_PROFILES: { html: true } }) : rawHtml;
        setCmsContent(response.data.data);
        setSanitizedHtml(cleanHtml);
      }
    } catch (err) {
      // CMS content not found or not published, use default
      console.log('Using default contact content');
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess(false);
    setFormLoading(true);

    try {
      const response = await apiClient.post('/contact', formData);
      if (response.data.success) {
        setFormSuccess(true);
        setFormData({
          name: '',
          email: '',
          subject: '',
          message: '',
        });
      } else {
        setFormError(response.data.error || 'Failed to send message');
      }
    } catch (err: any) {
      setFormError(err.response?.data?.error || 'Failed to send message. Please try again later.');
    } finally {
      setFormLoading(false);
    }
  };

  const id = language === 'id';
  const infoCards = [
    {
      icon: Mail,
      title: 'Email',
      body: (
        <a href="mailto:support@gradion.id" className="font-bold text-g-teal-ink underline underline-offset-2">
          support@gradion.id
        </a>
      ),
    },
    {
      icon: Clock,
      title: id ? 'Jam layanan' : 'Support hours',
      body: id
        ? 'Senin–Jumat, 09.00–17.00 WIB. Kami membalas dalam 1–2 hari kerja.'
        : 'Monday–Friday, 09:00–17:00 WIB. We reply within 1–2 working days.',
    },
    {
      icon: UserRound,
      title: id ? 'Untuk terapis & klinik' : 'For therapists & clinics',
      body: id
        ? 'Sebutkan nama klinik dan jumlah keluarga yang ingin didampingi.'
        : 'Mention your clinic name and how many families you would like to onboard.',
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-g-bg font-sans">
      <PublicHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 md:py-12">
        {loading ? (
          <div className="h-64 animate-pulse rounded-[20px] bg-white" />
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.04em] text-g-teal-ink">
                {id ? 'Hubungi kami' : 'Contact us'}
              </span>
              <h1 className="mt-2 font-display text-[26px] font-extrabold leading-tight text-g-navy md:text-4xl">
                {cmsContent?.title || (id ? 'Ada pertanyaan? Kami siap membantu' : 'Questions? We are here to help')}
              </h1>
              {cmsContent ? (
                <div className="legal-prose mt-4" dangerouslySetInnerHTML={{ __html: sanitizedHtml || cmsContent.content_html }} />
              ) : (
                <>
                  <p className="mt-3 text-[15px] leading-relaxed text-g-body">
                    {id
                      ? 'Untuk pertanyaan tentang Gradion, bantuan akun, atau masukan.'
                      : 'For questions about Gradion, account help, or feedback.'}
                  </p>
                  <div className="mt-5 space-y-3">
                    {infoCards.map((c) => (
                      <div key={c.title} className="flex gap-3 rounded-[20px] border border-g-line bg-white p-4">
                        <c.icon className="mt-0.5 h-5 w-5 shrink-0 text-g-teal-ink" aria-hidden />
                        <div>
                          <p className="font-bold text-g-navy">{c.title}</p>
                          <div className="text-sm text-g-mut">{c.body}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="lg:rounded-[24px] lg:border lg:border-g-line lg:bg-white lg:p-8">
              <h2 className="font-display text-[19px] font-bold text-g-navy">{id ? 'Kirim pesan' : 'Send a message'}</h2>
              <form onSubmit={handleFormSubmit} className="mt-4 space-y-4">
                {formError && (
                  <div role="alert" className="rounded-2xl bg-g-amber-bg px-4 py-3 text-sm font-bold text-g-danger">
                    {formError}
                  </div>
                )}
                {formSuccess && (
                  <div role="status" className="rounded-2xl bg-g-teal-bg px-4 py-3 text-sm text-g-navy">
                    <p className="font-bold">{id ? 'Pesan terkirim!' : 'Message sent!'}</p>
                    <p className="mt-1">
                      {id
                        ? 'Kami akan membalas dalam 1–2 hari kerja. Email konfirmasi juga dikirim ke Anda.'
                        : 'We will reply within 1–2 working days. A confirmation email is on its way.'}
                    </p>
                  </div>
                )}
                <Input
                  label={<>{id ? 'Nama Anda' : 'Your name'} <span className="text-g-danger">*</span></>}
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  maxLength={200}
                  autoComplete="name"
                />
                <Input
                  label={<>{id ? 'Email Anda' : 'Your email'} <span className="text-g-danger">*</span></>}
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  autoComplete="email"
                />
                <Input
                  label={<>{id ? 'Subjek' : 'Subject'} <span className="text-g-danger">*</span></>}
                  type="text"
                  required
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  placeholder={id ? 'Apa yang bisa kami bantu?' : 'How can we help?'}
                  maxLength={200}
                />
                <div>
                  <Textarea
                    label={<>{id ? 'Pesan' : 'Message'} <span className="text-g-danger">*</span></>}
                    required
                    className="min-h-[140px]"
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    placeholder={id ? 'Ceritakan pertanyaan atau kendala Anda' : 'Tell us your question or issue'}
                    minLength={10}
                    maxLength={5000}
                  />
                  <p className="mt-1.5 text-[13px] text-g-mut">
                    {id ? 'Minimal 10 karakter' : 'At least 10 characters'} · {formData.message.length} / 5000
                  </p>
                </div>
                <Button type="submit" className="w-full" disabled={formLoading}>
                  {formLoading ? (id ? 'Mengirim…' : 'Sending…') : id ? 'Kirim pesan' : 'Send message'}
                </Button>
              </form>
            </div>
          </div>
        )}
      </main>
      <LandingFooter />
    </div>
  );
}
