/**
 * Consent texts shown to parents, in Indonesian and English.
 *
 * When any wording here changes, bump the matching version in
 * backend/src/lib/consents.ts (CONSENT_VERSIONS) and add the old labels to
 * CONSENT_ITEM_LABELS below, so parents are asked again and admins can still
 * read what earlier versions said.
 */

export type ConsentLang = 'id' | 'en';

/** Who reviews practice videos — named in the consent text. */
export const VIDEO_REVIEWER_NAME = 'Mr. Andrew';

export type PracticeVideoItemKey = 'parent_guardian' | 'own_image_voice' | 'child_health_share' | 'ai_improvement';

export type PracticeVideoItem = {
  key: PracticeVideoItemKey;
  badge: 'required' | 'required_if_appear' | 'optional';
  text: Record<ConsentLang, string>;
};

export const PRACTICE_VIDEO_ITEMS: PracticeVideoItem[] = [
  {
    key: 'parent_guardian',
    badge: 'required',
    text: {
      id: 'Saya adalah orang tua atau wali sah anak ini, dan menyetujui Gradion memproses video ini untuk memantau perkembangan belajar dan terapi anak saya.',
      en: "I confirm that I am this child's parent or legal guardian and authorize Gradion to process this video to monitor my child's learning and therapy progress.",
    },
  },
  {
    key: 'own_image_voice',
    badge: 'required_if_appear',
    text: {
      id: 'Saya menyetujui pemrosesan wajah dan suara saya dalam video ini, termasuk cara saya berinteraksi dengan anak saat kegiatan terapi.',
      en: 'I consent to the processing of my image and voice in this video, including how I interact with my child during therapy activities.',
    },
  },
  {
    key: 'child_health_share',
    badge: 'required',
    text: {
      id: `Saya memahami bahwa video ini memperlihatkan anak saya dan dapat memuat informasi terkait kesehatan, serta menyetujui Gradion memproses dan membagikannya kepada ${VIDEO_REVIEWER_NAME} untuk tujuan yang dijelaskan.`,
      en: `I understand that this video shows my child and may reveal health-related information, and I authorize Gradion to process and share it with ${VIDEO_REVIEWER_NAME} for the purposes described above.`,
    },
  },
  {
    key: 'ai_improvement',
    badge: 'optional',
    text: {
      id: 'Saya secara sukarela mengizinkan Gradion menggunakan video ini, setelah informasi yang dapat mengidentifikasi dihapus, untuk meningkatkan kualitas analisis AI-nya. Menolak persetujuan ini tidak akan memengaruhi akses saya ke fitur utama Gradion.',
      en: "I voluntarily allow Gradion to use this video, after removing identifying details, to improve its AI analysis capabilities. Declining this will not affect my access to Gradion's core features.",
    },
  },
];

export const PRACTICE_VIDEO_REQUIRED_KEYS: PracticeVideoItemKey[] = PRACTICE_VIDEO_ITEMS.filter(
  (i) => i.badge !== 'optional',
).map((i) => i.key);

export const PRACTICE_VIDEO_COPY = {
  id: {
    screenTitle: 'Unggah video terapi',
    heading: 'Video anak Anda kami jaga dengan penuh tanggung jawab',
    intro:
      'Video membantu AI dan Gradion memantau perkembangan belajar dan terapi. Mohon tinjau bagaimana video ini akan digunakan dan berikan persetujuan Anda di bawah ini.',
    accessTitle: 'Siapa yang dapat mengakses.',
    accessBody: `Anda dan personel Gradion yang berwenang (misalnya ${VIDEO_REVIEWER_NAME}) dapat mengakses video untuk tujuan yang dijelaskan. AI Gradion akan memproses video untuk menghasilkan insight perkembangan terapi.`,
    keepTitle: 'Berapa lama video disimpan.',
    keepBefore: 'Video akan otomatis terhapus setelah ',
    keepDays: '30 hari',
    keepAfter: ', atau setelah Anda menonaktifkan akun. Anda dapat meminta Gradion untuk menghapusnya lebih awal kapan saja.',
    controlTitle: 'Kendali ada pada Anda.',
    controlBody:
      'Anda dapat mencabut persetujuan atau menghapus video di Profil › Privasi. Pencabutan persetujuan akan menghentikan pemrosesan di masa depan dan menghapus video, namun hasil analisis yang sudah dibuat sebelumnya dapat tetap tersimpan di akun Anda.',
    consentHeading: 'Persetujuan Anda',
    badges: { required: 'Wajib', required_if_appear: 'Wajib (jika Anda tampil)', optional: 'Opsional' },
    othersNote:
      'Jika ada orang lain yang muncul dalam video (misalnya anggota keluarga lain atau pengasuh), mohon minta persetujuan mereka terlebih dahulu.',
    privacyLink: 'Baca Kebijakan Privasi',
    agree: 'Saya Setuju & Lanjutkan',
    save: 'Simpan persetujuan',
    saving: 'Menyimpan…',
    back: 'Kembali',
    newVersion: 'Teks persetujuan telah diperbarui. Mohon tinjau dan setujui kembali.',
    failed: 'Persetujuan gagal disimpan. Coba lagi.',
  },
  en: {
    screenTitle: 'Upload therapy video',
    heading: "Your child's video is handled with care",
    intro:
      'Videos help AI and Gradion monitor learning and therapy progress. Please review how your video will be used and give your consent below.',
    accessTitle: 'Who can access it.',
    accessBody: `You, and authorized Gradion personnel (e.g., ${VIDEO_REVIEWER_NAME}) can access the video for the purposes below. Gradion's AI will process it to generate therapy progress insights.`,
    keepTitle: 'How long we keep it.',
    keepBefore: 'The video is deleted automatically after ',
    keepDays: '30 days',
    keepAfter: ', or when you deactivate your account. You can ask Gradion to delete it earlier at any time.',
    controlTitle: 'You stay in control.',
    controlBody:
      'You can withdraw consent or delete the video in Profile › Privacy. Withdrawing consent stops future processing and deletes the video, but previously generated progress results may be kept in your account.',
    consentHeading: 'Your consent',
    badges: { required: 'Required', required_if_appear: 'Required (if you appear)', optional: 'Optional' },
    othersNote:
      'If anyone else appears, such as another family member or caregiver, please ask for their agreement first.',
    privacyLink: 'Read the Privacy Policy',
    agree: 'I Agree & Continue',
    save: 'Save consent',
    saving: 'Saving…',
    back: 'Back',
    newVersion: 'The consent text has been updated. Please review and agree again.',
    failed: 'Could not save your consent. Please try again.',
  },
} as const;

/** Registration checkbox (email and Google sign-up). */
export const REGISTRATION_ITEMS: Record<string, Record<ConsentLang, string>> = {
  terms_of_service: { id: 'Syarat Layanan', en: 'Terms of Service' },
  privacy_policy: { id: 'Kebijakan Privasi', en: 'Privacy Policy' },
};

/** Short English labels for the admin view, per item key (all versions). */
export const CONSENT_ITEM_LABELS: Record<string, string> = {
  parent_guardian: 'Parent/legal guardian; process video to monitor progress',
  own_image_voice: "Processing of the parent's own image and voice",
  child_health_share: `Child + health information; share with ${VIDEO_REVIEWER_NAME}`,
  ai_improvement: 'Optional: use de-identified video to improve AI',
  terms_of_service: 'Terms of Service',
  privacy_policy: 'Privacy Policy',
  agree: 'Single "I agree" (first version, 22 Oct 2026)',
};

export const CONSENT_KIND_LABELS: Record<string, string> = {
  registration: 'Registration (Terms + Privacy)',
  practice_video: 'Practice video',
};

export const CONSENT_SOURCE_LABELS: Record<string, string> = {
  email_signup: 'Email sign-up form',
  google_signup: 'Google sign-up',
  video_capture: 'Practice video screen',
  profile: 'Profile › Privacy',
  migrated: 'Recorded before consent history (migrated)',
};
