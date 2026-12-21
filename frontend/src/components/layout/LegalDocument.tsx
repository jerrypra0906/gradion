'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

type Section = { title: string; html: string };

/** Split sanitized HTML at each <h2> into collapsible sections. */
function splitSections(html: string): { intro: string; sections: Section[] } {
  if (typeof window === 'undefined' || !html) return { intro: html, sections: [] };
  const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, 'text/html');
  const root = doc.getElementById('root');
  if (!root) return { intro: html, sections: [] };
  const flat: Element[] = [];
  // Flatten one wrapper level (<section>) so headings inside it are found.
  Array.from(root.children).forEach((el) => {
    if (el.tagName === 'SECTION' || (el.tagName === 'DIV' && el.querySelector(':scope > h2'))) flat.push(...Array.from(el.children));
    else flat.push(el);
  });
  const sections: Section[] = [];
  let intro = '';
  for (const el of flat) {
    if (el.tagName === 'H2') sections.push({ title: el.textContent?.trim() || '', html: '' });
    else if (sections.length) sections[sections.length - 1].html += el.outerHTML;
    else intro += el.outerHTML;
  }
  return { intro, sections };
}

/**
 * Design P4: Privacy / Terms as one page with tabs, a plain-language summary,
 * and numbered sections that open one at a time. Content stays CMS-driven.
 */
export function LegalDocument({
  active,
  title,
  updated,
  html,
  loading,
  language,
}: {
  active: 'privacy' | 'terms';
  title: string;
  updated: string;
  html: string;
  loading: boolean;
  language: string;
}) {
  const id = language === 'id';
  const [parsed, setParsed] = useState<{ intro: string; sections: Section[] }>({ intro: '', sections: [] });
  const [open, setOpen] = useState<number | null>(0);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setParsed(splitSections(html));
    setOpen(0);
  }, [html]);

  const summary =
    active === 'privacy'
      ? id
        ? 'Data Ayah Bunda dan anak hanya dipakai untuk menjalankan layanan Gradion, termasuk analisis AI yang diperiksa tim klinis, tidak pernah dijual, dan bisa dihapus kapan saja. Video latihan bersifat opsional, butuh persetujuan Anda, dan terhapus otomatis paling lambat 30 hari.'
        : "Your and your child's data is only used to run Gradion, including AI analysis reviewed by our clinical team. It is never sold and can be deleted any time. Practice videos are optional, need your consent, and are deleted automatically within 30 days."
      : id
        ? 'Gradion mendampingi, bukan menggantikan, terapis atau dokter. Anda tetap memegang keputusan untuk anak Anda.'
        : 'Gradion supports, and does not replace, a therapist or doctor. Decisions about your child stay with you.';

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 md:py-12">
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-g-gray p-1" role="tablist">
        {([
          ['privacy', '/cms/privacy', id ? 'Kebijakan Privasi' : 'Privacy Policy'],
          ['terms', '/cms/terms', id ? 'Syarat Layanan' : 'Terms of Service'],
        ] as const).map(([key, href, label]) => (
          <Link
            key={key}
            href={href}
            role="tab"
            aria-selected={active === key}
            className={cn(
              'flex min-h-[44px] items-center justify-center rounded-xl text-sm',
              active === key ? 'bg-white font-bold text-g-navy shadow-sm' : 'text-g-mut',
            )}
          >
            {label}
          </Link>
        ))}
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-[20px] bg-white" />
      ) : (
        <>
          <h1 className="font-display text-[26px] font-extrabold text-g-navy md:text-4xl">{title}</h1>
          <p className="mt-1 text-sm text-g-mut">
            {id ? 'Terakhir diperbarui' : 'Last updated'}: {updated}
          </p>

          <div className="mt-5 rounded-[20px] bg-g-teal-bg p-4 md:p-5">
            <p className="font-display text-[15px] font-bold text-g-navy">{id ? 'Ringkasan singkat' : 'In short'}</p>
            <p className="mt-1 text-sm leading-relaxed text-g-body">{summary}</p>
          </div>

          {parsed.intro && (
            <div className="legal-prose mt-5" dangerouslySetInnerHTML={{ __html: parsed.intro }} />
          )}

          {parsed.sections.length > 0 ? (
            <>
              <div className="mt-5 divide-y divide-g-line rounded-[20px] border border-g-line bg-white px-4 md:px-6">
                {parsed.sections.map((sec, i) => {
                  const isOpen = showAll || open === i;
                  return (
                    <div key={`${sec.title}-${i}`}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen && !showAll ? null : i)}
                        className="flex min-h-[52px] w-full items-center justify-between gap-3 py-3 text-left text-[15px] font-bold text-g-navy"
                      >
                        {sec.title}
                        <span className="shrink-0 text-lg text-g-teal-ink" aria-hidden>
                          {isOpen ? '−' : '+'}
                        </span>
                      </button>
                      {isOpen && <div className="legal-prose pb-4" dangerouslySetInnerHTML={{ __html: sec.html }} />}
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="mt-3 min-h-[44px] text-sm font-bold text-g-teal-ink underline underline-offset-2"
              >
                {showAll ? (id ? 'Tutup semua bagian' : 'Collapse all sections') : id ? 'Buka semua bagian' : 'Expand all sections'}
              </button>
            </>
          ) : (
            !parsed.intro && <div className="legal-prose mt-5" dangerouslySetInnerHTML={{ __html: html }} />
          )}
        </>
      )}
    </div>
  );
}
