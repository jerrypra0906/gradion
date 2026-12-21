'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck, Trash2, Video } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import {
  apiClient,
  ApiResponse,
  MyPracticeVideo,
  ProgramVideoSettings,
  UserConsentRecord,
} from '@/lib/api';
import { DashboardSectionCard } from '@/components/dashboard/DashboardSectionCard';
import { PracticeVideoConsentSheet } from '@/components/aba/PracticeVideoConsentSheet';
import { Button } from '@/components/ui/Button';
import { ConsentLang } from '@/lib/consents';

function fmtDate(iso: string | null | undefined, lang: ConsentLang): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Profile › Privacy: the parent's registration consent, their practice-video
 * consent (review, change the optional item, or withdraw), and their stored
 * videos with a delete button each. The consent text points parents here.
 */
export function PrivacyConsentSection({ language }: { language: ConsentLang }) {
  const isId = language === 'id';
  const [settings, setSettings] = useState<ProgramVideoSettings | null>(null);
  const [registration, setRegistration] = useState<UserConsentRecord | null | undefined>(undefined);
  const [videos, setVideos] = useState<MyPracticeVideo[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeText, setCloseText] = useState('');
  const [closing, setClosing] = useState(false);
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);
  const closeWord = isId ? 'TUTUP' : 'CLOSE';

  const closeAccount = async () => {
    if (closeText.trim().toUpperCase() !== closeWord) return;
    setClosing(true);
    setMessage(null);
    try {
      await apiClient.post('/auth/close-account', { confirm: true });
      logout();
      router.push('/login?closed=1');
    } catch {
      setMessage({ type: 'error', text: isId ? 'Akun gagal ditutup. Coba lagi.' : 'Could not close the account. Try again.' });
      setClosing(false);
    }
  };

  const load = useCallback(async () => {
    try {
      const [me, consents, mine] = await Promise.all([
        apiClient.get<ApiResponse<ProgramVideoSettings>>('/program-videos/me'),
        apiClient.get<ApiResponse<{ consents: UserConsentRecord[] }>>('/auth/consents'),
        apiClient.get<ApiResponse<{ videos: MyPracticeVideo[] }>>('/program-videos/mine'),
      ]);
      if (me.data.success && me.data.data) setSettings(me.data.data);
      const reg = consents.data.data?.consents.find((c) => c.kind === 'registration' && !c.withdrawn_at);
      setRegistration(reg ?? null);
      setVideos(mine.data.data?.videos ?? []);
    } catch {
      setRegistration(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const withdraw = async () => {
    const ok = window.confirm(
      isId
        ? 'Cabut persetujuan video? Semua video Anda yang masih tersimpan akan dihapus dan Anda tidak bisa merekam atau mengunggah video sampai memberi persetujuan lagi. Hasil analisis yang sudah ada tetap tersimpan.'
        : 'Withdraw video consent? All of your stored videos will be deleted and you cannot record or upload videos until you agree again. Existing analysis results are kept.',
    );
    if (!ok) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await apiClient.post<ApiResponse<{ videos_deleted: number; videos_failed: number }>>(
        '/program-videos/consent/withdraw',
        {},
      );
      const n = res.data.data?.videos_deleted ?? 0;
      setMessage({
        type: 'success',
        text: isId
          ? `Persetujuan dicabut. ${n} video dihapus.`
          : `Consent withdrawn. ${n} video${n === 1 ? '' : 's'} deleted.`,
      });
      await load();
    } catch {
      setMessage({ type: 'error', text: isId ? 'Gagal mencabut persetujuan. Coba lagi.' : 'Could not withdraw consent. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const deleteVideo = async (video: MyPracticeVideo) => {
    const ok = window.confirm(
      isId ? `Hapus video "${video.program_name}" sekarang? Ini tidak bisa dibatalkan.` : `Delete the "${video.program_name}" video now? This cannot be undone.`,
    );
    if (!ok) return;
    setDeletingId(video.id);
    setMessage(null);
    try {
      await apiClient.delete(`/program-videos/${video.id}/file`);
      setVideos((prev) => prev.filter((v) => v.id !== video.id));
      setMessage({ type: 'success', text: isId ? 'Video dihapus.' : 'Video deleted.' });
    } catch {
      setMessage({ type: 'error', text: isId ? 'Video gagal dihapus. Coba lagi.' : 'Could not delete the video. Try again.' });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div id="privasi" className="scroll-mt-24">
      <DashboardSectionCard
        title={isId ? 'Privasi' : 'Privacy'}
        subtitle={isId ? 'Persetujuan Anda dan video latihan yang tersimpan' : 'Your consents and stored practice videos'}
      >
        {message && (
          <div
            className={
              message.type === 'success'
                ? 'mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800'
                : 'mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700'
            }
            role="status"
          >
            {message.text}
          </div>
        )}

        <div className="space-y-4">
          {/* Registration */}
          <div className="flex items-start gap-3 rounded-xl border border-[#E5E8EB] p-4">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0E6B62]" aria-hidden />
            <div className="text-sm">
              <div className="font-semibold text-[#152354]">
                {isId ? 'Syarat Layanan & Kebijakan Privasi' : 'Terms of Service & Privacy Policy'}
              </div>
              <div className="mt-0.5 text-[#5B6478]">
                {registration === undefined
                  ? '…'
                  : registration
                    ? isId
                      ? `Disetujui saat mendaftar, ${fmtDate(registration.granted_at, language)}`
                      : `Agreed at sign-up, ${fmtDate(registration.granted_at, language)}`
                    : isId
                      ? 'Akun dibuat sebelum persetujuan dicatat.'
                      : 'Account created before consents were recorded.'}
              </div>
            </div>
          </div>

          {/* Practice video consent */}
          <div className="rounded-xl border border-[#E5E8EB] p-4">
            <div className="flex items-start gap-3">
              <ShieldCheck
                className={settings?.consented ? 'mt-0.5 h-5 w-5 shrink-0 text-[#0E6B62]' : 'mt-0.5 h-5 w-5 shrink-0 text-[#5B6478]'}
                aria-hidden
              />
              <div className="min-w-0 flex-1 text-sm">
                <div className="font-semibold text-[#152354]">{isId ? 'Persetujuan video latihan' : 'Practice video consent'}</div>
                <div className="mt-0.5 text-[#5B6478]">
                  {!settings
                    ? '…'
                    : settings.consented
                      ? isId
                        ? `Aktif sejak ${fmtDate(settings.consented_at, language)}. Penggunaan untuk peningkatan AI: ${settings.consent_items?.ai_improvement ? 'diizinkan' : 'tidak diizinkan'}.`
                        : `Active since ${fmtDate(settings.consented_at, language)}. Use to improve AI: ${settings.consent_items?.ai_improvement ? 'allowed' : 'not allowed'}.`
                      : settings.needs_reconsent
                        ? isId
                          ? 'Teks persetujuan telah diperbarui — belum disetujui kembali. Rekam dan unggah video dinonaktifkan.'
                          : 'The consent text was updated and not yet agreed again. Recording and uploading are turned off.'
                        : isId
                          ? 'Belum diberikan. Rekam dan unggah video dinonaktifkan.'
                          : 'Not given. Recording and uploading videos are turned off.'}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant={settings?.consented ? 'outline' : 'brand'} onClick={() => setSheetOpen(true)} disabled={!settings || busy}>
                    {settings?.consented
                      ? isId
                        ? 'Tinjau / ubah persetujuan'
                        : 'Review / change consent'
                      : isId
                        ? 'Beri persetujuan'
                        : 'Give consent'}
                  </Button>
                  {settings?.consented && (
                    <Button size="sm" variant="outline" onClick={() => void withdraw()} disabled={busy} className="text-red-700">
                      {busy ? '…' : isId ? 'Cabut persetujuan' : 'Withdraw consent'}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Stored videos */}
          <div>
            <h3 className="text-sm font-semibold text-[#152354]">{isId ? 'Video yang tersimpan' : 'Stored videos'}</h3>
            {videos.length === 0 ? (
              <p className="mt-1 text-sm text-[#5B6478]">
                {isId ? 'Tidak ada video yang tersimpan.' : 'No videos are stored.'}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-[#E5E8EB] overflow-hidden rounded-xl border border-[#E5E8EB]">
                {videos.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-start gap-2">
                      <Video className="mt-0.5 h-4 w-4 shrink-0 text-[#0E6B62]" aria-hidden />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[#152354]">
                          {v.program_name} · {v.child_name}
                        </div>
                        <div className="text-xs text-[#5B6478]">
                          {isId
                            ? `Diunggah ${fmtDate(v.created_at, language)} · terhapus otomatis paling lambat ${fmtDate(v.delete_by, language)}`
                            : `Uploaded ${fmtDate(v.created_at, language)} · deleted automatically by ${fmtDate(v.delete_by, language)}`}
                        </div>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1"
                      disabled={deletingId === v.id}
                      onClick={() => void deleteVideo(v)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      {deletingId === v.id ? (isId ? 'Menghapus…' : 'Deleting…') : isId ? 'Hapus' : 'Delete'}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Close account */}
          <div className="rounded-xl border border-red-200 bg-red-50/40 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden />
              <div className="min-w-0 flex-1 text-sm">
                <div className="font-semibold text-[#152354]">{isId ? 'Tutup akun' : 'Close account'}</div>
                <p className="mt-0.5 text-[#5B6478]">
                  {isId
                    ? 'Anda tidak bisa masuk lagi, dan semua video latihan Anda serta anak Anda langsung dihapus. Untuk menghapus data lain (data anak, catatan aktivitas), hubungi support@gradion.id.'
                    : "You can no longer sign in, and all practice videos of you and your children are deleted right away. To delete other data (child data, activity logs), contact support@gradion.id."}
                </p>
                {!closeOpen ? (
                  <Button size="sm" variant="outline" className="mt-3 text-red-700" onClick={() => setCloseOpen(true)}>
                    {isId ? 'Tutup akun saya' : 'Close my account'}
                  </Button>
                ) : (
                  <div className="mt-3 space-y-2">
                    <label htmlFor="close-account-confirm" className="block text-[#152354]">
                      {isId ? `Ketik ${closeWord} untuk mengonfirmasi:` : `Type ${closeWord} to confirm:`}
                    </label>
                    <input
                      id="close-account-confirm"
                      value={closeText}
                      onChange={(e) => setCloseText(e.target.value)}
                      autoComplete="off"
                      className="h-11 w-full max-w-xs rounded-xl border border-[#DDE2E8] px-3 text-[#152354]"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        className="bg-red-700 text-white hover:bg-red-800"
                        disabled={closing || closeText.trim().toUpperCase() !== closeWord}
                        onClick={() => void closeAccount()}
                      >
                        {closing ? '…' : isId ? 'Tutup akun sekarang' : 'Close account now'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={closing}
                        onClick={() => {
                          setCloseOpen(false);
                          setCloseText('');
                        }}
                      >
                        {isId ? 'Batal' : 'Cancel'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </DashboardSectionCard>

      <PracticeVideoConsentSheet
        open={sheetOpen}
        language={language}
        initialItems={settings?.consented ? settings.consent_items ?? null : null}
        needsReconsent={settings?.needs_reconsent}
        source="profile"
        onClose={() => setSheetOpen(false)}
        onSaved={(consent) => {
          setSettings((prev) => (prev ? { ...prev, ...consent, needs_reconsent: false } : prev));
          setSheetOpen(false);
          setMessage({ type: 'success', text: isId ? 'Persetujuan disimpan.' : 'Consent saved.' });
        }}
      />
    </div>
  );
}
