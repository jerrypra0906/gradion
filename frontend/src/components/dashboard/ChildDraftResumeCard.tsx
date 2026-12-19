'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ChildDraftSummary, readChildDraftSummary } from '@/lib/childDraft';

/** Reads the unfinished "Kenalkan anak" draft after mount (localStorage is client-only). */
export function useChildDraftSummary(userId: number | string | undefined | null) {
  const [draft, setDraft] = useState<ChildDraftSummary | null>(null);
  useEffect(() => {
    setDraft(readChildDraftSummary(userId));
  }, [userId]);
  return draft;
}

/** "Continue where you left off" card for an unfinished child + assessment. */
export function ChildDraftResumeCard({ draft, language }: { draft: ChildDraftSummary; language: string }) {
  const id = language === 'id';
  const name = draft.name || (id ? 'anak' : 'your child');
  const inAssessment = draft.step === 3;
  return (
    <section className="flex flex-col gap-3 rounded-[22px] border-2 border-g-amber bg-white p-5 lg:flex-row lg:items-center lg:justify-between lg:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-g-amber/20 text-g-navy">
          <ClipboardList className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h2 className="font-display text-[17px] font-bold leading-snug text-g-navy">
            {inAssessment
              ? id
                ? `Asesmen awal ${name} belum selesai`
                : `${name}'s first assessment isn't finished`
              : id
                ? `Data ${name} belum selesai diisi`
                : `${name}'s profile isn't finished`}
          </h2>
          <p className="mt-1 text-sm text-g-mut">
            {id
              ? 'Jawaban Anda sudah tersimpan. Lanjutkan dari tempat terakhir.'
              : 'Your answers are saved. Pick up where you left off.'}
          </p>
        </div>
      </div>
      <Link href="/dashboard/children/new" className="block shrink-0 lg:w-56">
        <Button variant="amber" className="w-full">
          {inAssessment ? (id ? 'Lanjutkan asesmen' : 'Continue assessment') : id ? 'Lanjutkan' : 'Continue'}
        </Button>
      </Link>
    </section>
  );
}
