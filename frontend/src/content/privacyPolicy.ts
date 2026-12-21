/**
 * Built-in Privacy Policy, shown when no "privacy" page is published in the
 * CMS. Keep the Indonesian and English versions saying the same thing, and
 * keep the practice-video part in line with the consent text in
 * src/lib/consents.ts. Change PRIVACY_POLICY_UPDATED whenever the text changes.
 */

export const PRIVACY_POLICY_UPDATED = '2026-12-21';

const H2 = 'class="text-2xl font-semibold text-gray-900 mt-8 mb-4"';
const H3 = 'class="text-xl font-semibold text-gray-900 mt-6 mb-3"';
const UL = 'class="list-disc pl-6 space-y-2"';
const A = 'class="text-blue-600 hover:text-blue-500 font-medium"';
const CONTACT = 'support@gradion.id';

export const PRIVACY_POLICY_HTML: Record<'id' | 'en', string> = {
  id: `
<section>
  <h2 ${H2}>1. Pendahuluan</h2>
  <p>
    Gradion ("kami") berkomitmen melindungi privasi Ayah Bunda dan anak. Kebijakan Privasi ini menjelaskan
    data apa yang kami kumpulkan, bagaimana kami menggunakannya (termasuk dengan bantuan kecerdasan buatan/AI),
    kepada siapa data dibagikan, berapa lama disimpan, dan hak-hak Anda, sesuai Undang-Undang Nomor 27 Tahun 2022
    tentang Pelindungan Data Pribadi.
  </p>
</section>

<section>
  <h2 ${H2}>2. Data yang Kami Kumpulkan</h2>
  <h3 ${H3}>2.1 Data akun</h3>
  <ul ${UL}>
    <li>Nama, alamat email, dan nomor HP</li>
    <li>Kredensial dan informasi klinik (untuk terapis)</li>
    <li>Informasi langganan dan pembayaran (diproses oleh penyedia pembayaran; kami tidak menyimpan nomor kartu)</li>
  </ul>
  <h3 ${H3}>2.2 Data anak</h3>
  <ul ${UL}>
    <li>Nama atau nama panggilan, tanggal lahir, dan diagnosis yang Anda isi</li>
    <li>Jawaban asesmen awal, catatan aktivitas, hasil trial latihan, dan catatan sesi</li>
  </ul>
  <p>Data anak termasuk data pribadi yang bersifat spesifik (data anak dan data kesehatan), sehingga kami
  memprosesnya hanya dengan persetujuan Anda sebagai orang tua atau wali sah.</p>
  <h3 ${H3}>2.3 Video latihan (opsional)</h3>
  <p>Jika Anda memilih merekam atau mengunggah video latihan, kami menyimpan video tersebut. Video dapat
  menampilkan wajah dan suara Anda serta anak Anda, dan dapat memuat informasi terkait kesehatan anak.
  Lihat bagian 5.</p>
  <h3 ${H3}>2.4 Data penggunaan</h3>
  <p>Kami mencatat cara aplikasi digunakan, misalnya halaman yang dibuka, error yang terjadi, dan informasi
  perangkat, untuk menjaga keamanan dan memperbaiki layanan.</p>
  <h3 ${H3}>2.5 Laporan masalah</h3>
  <p>Jika Anda mengirim laporan lewat tombol "Laporkan masalah", kami menerima penjelasan Anda, tangkapan layar
  halaman saat itu (Anda bisa menghapusnya sebelum mengirim), info halaman dan perangkat, serta daftar halaman dan
  error terakhir sebelum laporan. Tangkapan layar bisa memperlihatkan data anak yang sedang tampil di layar, jadi
  hanya tim Gradion yang dapat melihatnya.</p>
</section>

<section>
  <h2 ${H2}>3. Cara Kami Menggunakan Data</h2>
  <ul ${UL}>
    <li>Menyusun program latihan ABA mingguan dan memantau perkembangan anak</li>
    <li>Memberi umpan balik atas latihan dan video latihan Anda</li>
    <li>Menghubungkan orang tua dengan terapis yang Anda undang</li>
    <li>Mengelola akun, langganan, dan pembayaran</li>
    <li>Mengirim pemberitahuan penting tentang layanan</li>
    <li>Menjaga keamanan layanan dan memenuhi kewajiban hukum</li>
  </ul>
  <p class="mt-4">Kami tidak menjual data Anda dan tidak memakainya untuk iklan.</p>
</section>

<section>
  <h2 ${H2}>4. Penggunaan Kecerdasan Buatan (AI)</h2>
  <p>Gradion memakai AI untuk membantu tim klinis kami. AI digunakan untuk:</p>
  <ul ${UL}>
    <li>Menyusun draf program latihan dari jawaban asesmen dan catatan aktivitas anak</li>
    <li>Membuat ringkasan dan laporan perkembangan</li>
    <li>Menganalisis video latihan untuk menilai seberapa sesuai latihan dijalankan dengan panduan program</li>
  </ul>
  <p class="mt-4">Untuk itu, kami mengirim data yang diperlukan untuk tugas tersebut, seperti nama atau nama
  panggilan anak, diagnosis yang Anda isi, jawaban asesmen, catatan aktivitas, dan video latihan, kepada
  penyedia AI berikut:</p>
  <ul ${UL}>
    <li><strong>Anthropic (Claude)</strong>: untuk teks, misalnya menyusun program dan laporan</li>
    <li><strong>Google (Gemini)</strong>: untuk analisis video latihan dan sebagian ringkasan</li>
  </ul>
  <p class="mt-4">Kami mengirim data melalui layanan API bisnis penyedia tersebut, hanya untuk menjalankan
  tugas di atas. Hasil AI adalah bahan bantu: program latihan dan umpan balik video diperiksa tim klinis
  Gradion sebelum Anda terima, dan AI tidak membuat diagnosis atau keputusan medis.</p>
  <p class="mt-4">Kami tidak menggunakan video Anda untuk melatih atau meningkatkan AI, kecuali Anda memberi
  izin opsional untuk itu. Jika Anda mengizinkannya, video hanya dipakai setelah informasi yang dapat
  mengidentifikasi dihapus, dan Anda dapat mengubah pilihan ini kapan saja di Profil › Privasi.</p>
</section>

<section>
  <h2 ${H2}>5. Video Latihan</h2>
  <ul ${UL}>
    <li><strong>Opsional dan dengan persetujuan.</strong> Tombol rekam dan unggah video hanya aktif setelah
    Anda memberi persetujuan khusus video. Kami mencatat persetujuan Anda (waktu, versi teks, dan pilihan Anda).</li>
    <li><strong>Siapa yang dapat mengakses.</strong> Anda dan personel Gradion yang berwenang (misalnya
    Mr. Andrew) untuk memberi umpan balik, serta layanan AI pada bagian 4 untuk analisis.</li>
    <li><strong>Penyimpanan.</strong> Video disimpan secara privat dan terenkripsi, tanpa tautan publik.</li>
    <li><strong>Berapa lama.</strong> File video terhapus otomatis paling lambat 30 hari setelah diunggah,
    atau saat akun Anda ditutup. Skor, hasil analisis, dan umpan balik tetap tersimpan di akun Anda.</li>
    <li><strong>Kendali ada pada Anda.</strong> Di Profil › Privasi Anda dapat menghapus video kapan saja atau
    mencabut persetujuan. Pencabutan menghentikan pemrosesan berikutnya dan menghapus semua video yang
    tersimpan.</li>
    <li><strong>Orang lain dalam video.</strong> Jika anggota keluarga lain atau pengasuh ikut terekam,
    mohon minta persetujuan mereka terlebih dahulu.</li>
  </ul>
</section>

<section>
  <h2 ${H2}>6. Lokasi Penyimpanan dan Transfer ke Luar Negeri</h2>
  <p>Data akun, data anak, dan video latihan disimpan di server Amazon Web Services di Sydney, Australia.
  Penyedia AI pada bagian 4 dapat memproses data di Amerika Serikat atau negara lain. Kami hanya bekerja
  dengan penyedia yang menerapkan pelindungan data yang memadai, dan dengan memberi persetujuan Anda
  menyetujui transfer ini.</p>
</section>

<section>
  <h2 ${H2}>7. Keamanan Data</h2>
  <p>Kami menggunakan langkah keamanan standar industri, termasuk enkripsi saat data dikirim, penyimpanan
  video yang privat, dan akses yang dibatasi hanya untuk personel yang berwenang. Namun, tidak ada metode
  pengiriman lewat internet yang 100% aman.</p>
</section>

<section>
  <h2 ${H2}>8. Berbagi Data</h2>
  <p>Kami tidak menjual data pribadi Anda. Kami hanya membagikan data:</p>
  <ul ${UL}>
    <li>Dengan terapis yang terhubung ke akun anak Anda atas undangan Anda</li>
    <li>Dengan penyedia layanan yang membantu kami menjalankan Gradion: hosting dan penyimpanan (Amazon Web
    Services), jaringan (Cloudflare), AI (Anthropic, Google), email, dan pembayaran, dengan kewajiban menjaga
    kerahasiaan</li>
    <li>Jika diwajibkan hukum, atau untuk melindungi hak dan keselamatan</li>
    <li>Dalam hal pengalihan usaha (penggabungan, akuisisi, dan sejenisnya)</li>
  </ul>
</section>

<section>
  <h2 ${H2}>9. Berapa Lama Data Disimpan</h2>
  <ul ${UL}>
    <li>Video latihan: paling lama 30 hari setelah diunggah (lihat bagian 5)</li>
    <li>Saat akun ditutup (oleh Anda di Profil › Privasi, atau oleh kami atas permintaan Anda): Anda tidak
    bisa masuk lagi dan semua video latihan Anda serta anak Anda langsung dihapus otomatis</li>
    <li>Data akun dan data anak lainnya: selama akun Anda aktif. Jika Anda meminta penghapusan, kami menghapus
    data Anda, kecuali yang wajib kami simpan menurut hukum (misalnya catatan transaksi)</li>
    <li>Tangkapan layar laporan masalah: paling lama 90 hari, atau langsung saat akun ditutup</li>
    <li>Catatan persetujuan: disimpan sebagai bukti persetujuan selama diperlukan secara hukum</li>
  </ul>
</section>

<section>
  <h2 ${H2}>10. Hak Anda</h2>
  <p>Anda berhak untuk:</p>
  <ul ${UL}>
    <li>Mengakses dan mendapatkan salinan data pribadi Anda dan anak Anda</li>
    <li>Memperbaiki data yang tidak akurat</li>
    <li>Mencabut persetujuan, termasuk persetujuan video di Profil › Privasi</li>
    <li>Menutup akun Anda sendiri di Profil › Privasi, dan meminta penghapusan data</li>
    <li>Membatasi atau menolak pemrosesan tertentu, serta berhenti menerima komunikasi tertentu</li>
  </ul>
  <p class="mt-4">Untuk menggunakan hak ini, hubungi kami di
    <a href="mailto:${CONTACT}" ${A}>${CONTACT}</a>.</p>
</section>

<section>
  <h2 ${H2}>11. Privasi Anak</h2>
  <p>Gradion dirancang untuk orang tua dan wali. Semua data anak dimasukkan dan dikelola oleh orang tua atau
  wali sah, dan kami tidak mengumpulkan data langsung dari anak.</p>
</section>

<section>
  <h2 ${H2}>12. Perubahan Kebijakan</h2>
  <p>Kami dapat memperbarui Kebijakan Privasi ini. Perubahan penting akan kami umumkan di halaman ini
  dengan tanggal "Terakhir diperbarui" yang baru. Jika perubahan menyangkut persetujuan video, kami akan
  meminta persetujuan Anda kembali sebelum Anda merekam atau mengunggah video berikutnya.</p>
</section>

<section>
  <h2 ${H2}>13. Hubungi Kami</h2>
  <p>Pertanyaan tentang Kebijakan Privasi ini dapat dikirim ke
    <a href="mailto:${CONTACT}" ${A}>${CONTACT}</a>.</p>
</section>
`,
  en: `
<section>
  <h2 ${H2}>1. Introduction</h2>
  <p>
    Gradion ("we") is committed to protecting the privacy of parents and children. This Privacy Policy explains
    what data we collect, how we use it (including with the help of artificial intelligence, AI), who we share it
    with, how long we keep it, and your rights, in line with Indonesia's Personal Data Protection Law
    (Law No. 27 of 2022).
  </p>
</section>

<section>
  <h2 ${H2}>2. Information We Collect</h2>
  <h3 ${H3}>2.1 Account information</h3>
  <ul ${UL}>
    <li>Name, email address, and phone number</li>
    <li>Professional credentials and clinic information (for therapists)</li>
    <li>Subscription and payment information (processed by our payment provider; we do not store card numbers)</li>
  </ul>
  <h3 ${H3}>2.2 Information about your child</h3>
  <ul ${UL}>
    <li>Name or nickname, date of birth, and the diagnosis you enter</li>
    <li>Initial assessment answers, activity logs, practice trial results, and session notes</li>
  </ul>
  <p>Children's data and health data are specific personal data, so we process them only with your consent as
  the parent or legal guardian.</p>
  <h3 ${H3}>2.3 Practice videos (optional)</h3>
  <p>If you choose to record or upload a practice video, we store that video. It may show your and your
  child's face and voice and may reveal health-related information about your child. See section 5.</p>
  <h3 ${H3}>2.4 Usage data</h3>
  <p>We record how the app is used, such as pages opened, errors, and device information, to keep the service
  secure and improve it.</p>
  <h3 ${H3}>2.5 Problem reports</h3>
  <p>If you send a report with the "Report a problem" button, we receive your description, a screenshot of the
  page at that moment (you can remove it before sending), page and device details, and the last pages and errors
  before the report. A screenshot may show child data that was on screen, so only the Gradion team can see it.</p>
</section>

<section>
  <h2 ${H2}>3. How We Use Your Information</h2>
  <ul ${UL}>
    <li>Build weekly ABA practice programs and track your child's progress</li>
    <li>Give feedback on your practice and practice videos</li>
    <li>Connect parents with the therapists they invite</li>
    <li>Manage accounts, subscriptions, and payments</li>
    <li>Send important service notifications</li>
    <li>Keep the service secure and meet legal obligations</li>
  </ul>
  <p class="mt-4">We do not sell your data or use it for advertising.</p>
</section>

<section>
  <h2 ${H2}>4. Use of Artificial Intelligence (AI)</h2>
  <p>Gradion uses AI to support our clinical team. AI is used to:</p>
  <ul ${UL}>
    <li>Draft practice programs from your child's assessment answers and activity logs</li>
    <li>Write progress summaries and reports</li>
    <li>Analyze practice videos to assess how closely practice follows the program's guidance</li>
  </ul>
  <p class="mt-4">To do this, we send the information each task needs, such as your child's name or nickname,
  the diagnosis you entered, assessment answers, activity logs, and practice videos, to these AI providers:</p>
  <ul ${UL}>
    <li><strong>Anthropic (Claude)</strong>: for text, such as programs and reports</li>
    <li><strong>Google (Gemini)</strong>: for practice-video analysis and some summaries</li>
  </ul>
  <p class="mt-4">We send data through these providers' business API services, only to perform the tasks above.
  AI output is an aid: practice programs and video feedback are reviewed by Gradion's clinical team before you
  receive them, and AI does not make diagnoses or medical decisions.</p>
  <p class="mt-4">We do not use your videos to train or improve AI unless you give the optional permission for
  it. If you do, videos are only used after identifying details are removed, and you can change this choice at
  any time in Profile › Privacy.</p>
</section>

<section>
  <h2 ${H2}>5. Practice Videos</h2>
  <ul ${UL}>
    <li><strong>Optional and with consent.</strong> The record and upload buttons only work after you give a
    separate video consent. We keep a record of your consent (time, text version, and your choices).</li>
    <li><strong>Who can access them.</strong> You and authorized Gradion personnel (e.g., Mr. Andrew) to give
    feedback, and the AI services in section 4 for analysis.</li>
    <li><strong>Storage.</strong> Videos are stored privately and encrypted, with no public link.</li>
    <li><strong>How long.</strong> Video files are deleted automatically no later than 30 days after upload, or
    when your account is closed. Scores, analysis results, and feedback stay in your account.</li>
    <li><strong>You stay in control.</strong> In Profile › Privacy you can delete a video at any time or withdraw
    consent. Withdrawing stops future processing and deletes all stored videos.</li>
    <li><strong>Other people in the video.</strong> If another family member or caregiver appears, please ask for
    their agreement first.</li>
  </ul>
</section>

<section>
  <h2 ${H2}>6. Where Data Is Stored and Transfers Abroad</h2>
  <p>Account data, children's data, and practice videos are stored on Amazon Web Services servers in Sydney,
  Australia. The AI providers in section 4 may process data in the United States or other countries. We only
  work with providers that apply adequate data protection, and by giving your consent you agree to these
  transfers.</p>
</section>

<section>
  <h2 ${H2}>7. Data Security</h2>
  <p>We use industry-standard security measures, including encryption in transit, private video storage, and
  access limited to authorized personnel. However, no method of transmission over the internet is 100% secure.</p>
</section>

<section>
  <h2 ${H2}>8. Data Sharing and Disclosure</h2>
  <p>We do not sell your personal information. We only share data:</p>
  <ul ${UL}>
    <li>With therapists linked to your child's account at your invitation</li>
    <li>With service providers that help us run Gradion: hosting and storage (Amazon Web Services), network
    (Cloudflare), AI (Anthropic, Google), email, and payments, under confidentiality obligations</li>
    <li>When required by law, or to protect rights and safety</li>
    <li>In connection with a business transfer (merger, acquisition, etc.)</li>
  </ul>
</section>

<section>
  <h2 ${H2}>9. How Long We Keep Data</h2>
  <ul ${UL}>
    <li>Practice videos: no longer than 30 days after upload (see section 5)</li>
    <li>When an account is closed (by you in Profile › Privacy, or by us at your request): you can no longer sign
    in, and all practice videos of you and your children are deleted automatically right away</li>
    <li>Other account and child data: while your account is active. If you ask for deletion, we delete your data,
    except what the law requires us to keep (such as transaction records)</li>
    <li>Problem-report screenshots: no longer than 90 days, or right away when the account is closed</li>
    <li>Consent records: kept as proof of consent for as long as legally required</li>
  </ul>
</section>

<section>
  <h2 ${H2}>10. Your Rights</h2>
  <p>You have the right to:</p>
  <ul ${UL}>
    <li>Access and get a copy of your and your child's personal data</li>
    <li>Correct inaccurate data</li>
    <li>Withdraw consent, including video consent in Profile › Privacy</li>
    <li>Close your own account in Profile › Privacy, and ask for your data to be deleted</li>
    <li>Restrict or object to certain processing, and opt out of certain communications</li>
  </ul>
  <p class="mt-4">To exercise these rights, contact us at
    <a href="mailto:${CONTACT}" ${A}>${CONTACT}</a>.</p>
</section>

<section>
  <h2 ${H2}>11. Children's Privacy</h2>
  <p>Gradion is designed for parents and guardians. All child-related data is entered and managed by a parent or
  legal guardian, and we do not collect information directly from children.</p>
</section>

<section>
  <h2 ${H2}>12. Changes to This Policy</h2>
  <p>We may update this Privacy Policy. We will announce important changes on this page with a new "Last updated"
  date. If a change affects video consent, we will ask for your consent again before your next recording or
  upload.</p>
</section>

<section>
  <h2 ${H2}>13. Contact Us</h2>
  <p>Questions about this Privacy Policy can be sent to
    <a href="mailto:${CONTACT}" ${A}>${CONTACT}</a>.</p>
</section>
`,
};
