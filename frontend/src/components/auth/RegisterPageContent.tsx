'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { AuthAlert } from '@/components/auth/AuthAlert';
import { PasswordField } from '@/components/auth/PasswordField';

interface FieldErrors {
  name?: string;
  email?: string;
  phone_number?: string;
  password?: string;
  confirmPassword?: string;
}

export function RegisterPageContent() {
  const router = useRouter();
  const { register } = useAuthStore();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'parent' as 'admin' | 'therapist' | 'parent',
    phone_number: '',
    referral_code: '',
  });
  const [agreedToPrivacy, setAgreedToPrivacy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  /** Design A2: the same seven fields, three short screens. */
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const validateName = (name: string): string | undefined => {
    if (!name.trim()) return 'Nama wajib diisi';
    if (!/^[a-zA-Z\s]+$/.test(name)) return 'Nama hanya boleh berisi huruf dan spasi';
    if (name.trim().length < 2) return 'Nama minimal 2 karakter';
    return undefined;
  };

  const validateEmail = (email: string): string | undefined => {
    if (!email.trim()) return 'Email wajib diisi';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Format email tidak valid';
    return undefined;
  };

  const validatePhone = (phone: string): string | undefined => {
    if (!phone.trim()) return 'Nomor telepon wajib diisi';
    if (!/^\+?[0-9]+$/.test(phone)) return 'Hanya + dan angka yang diperbolehkan';
    if (phone.length < 8) return 'Nomor telepon minimal 8 digit';
    return undefined;
  };

  const validatePassword = (password: string): string | undefined => {
    if (!password) return 'Kata sandi wajib diisi';
    if (password.length < 8) return 'Kata sandi minimal 8 karakter';
    if (!/[a-z]/.test(password)) return 'Harus mengandung huruf kecil';
    if (!/[A-Z]/.test(password)) return 'Harus mengandung huruf besar';
    if (!/[0-9]/.test(password)) return 'Harus mengandung angka';
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      return 'Harus mengandung karakter khusus';
    }
    return undefined;
  };

  const handleNameChange = (value: string) => {
    setFormData({ ...formData, name: value });
    setFieldErrors({ ...fieldErrors, name: validateName(value) });
  };

  const handleEmailChange = (value: string) => {
    setFormData({ ...formData, email: value });
    setFieldErrors({ ...fieldErrors, email: validateEmail(value) });
  };

  /** The field shows the national part after a fixed +62; stored as +62… */
  const toE164 = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '');
    if (!digits) return '';
    if (digits.startsWith('62')) return `+${digits}`;
    return `+62${digits.replace(/^0+/, '')}`;
  };
  const phoneLocal = formData.phone_number.replace(/^\+62/, '');

  const handlePhoneChange = (value: string) => {
    const e164 = toE164(value);
    setFormData({ ...formData, phone_number: e164 });
    setFieldErrors({ ...fieldErrors, phone_number: validatePhone(e164) });
  };

  const goNext = () => {
    setError('');
    if (step === 1) {
      const nameError = validateName(formData.name);
      const emailError = validateEmail(formData.email);
      setFieldErrors({ ...fieldErrors, name: nameError, email: emailError });
      if (nameError || emailError) return;
      setStep(2);
    } else if (step === 2) {
      const passwordError = validatePassword(formData.password);
      const confirmPasswordError =
        formData.password !== formData.confirmPassword ? 'Kata sandi tidak cocok' : undefined;
      setFieldErrors({ ...fieldErrors, password: passwordError, confirmPassword: confirmPasswordError });
      if (passwordError || confirmPasswordError) return;
      setStep(3);
    }
  };

  const handlePasswordChange = (value: string) => {
    setFormData({ ...formData, password: value });
    const passwordError = validatePassword(value);
    const confirmError =
      formData.confirmPassword && value !== formData.confirmPassword
        ? 'Kata sandi tidak cocok'
        : undefined;
    setFieldErrors({ ...fieldErrors, password: passwordError, confirmPassword: confirmError });
  };

  const handleConfirmPasswordChange = (value: string) => {
    setFormData({ ...formData, confirmPassword: value });
    setFieldErrors({
      ...fieldErrors,
      confirmPassword: value !== formData.password ? 'Kata sandi tidak cocok' : undefined,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const nameError = validateName(formData.name);
    const emailError = validateEmail(formData.email);
    const phoneError = validatePhone(formData.phone_number);
    const passwordError = validatePassword(formData.password);
    const confirmPasswordError =
      formData.password !== formData.confirmPassword ? 'Kata sandi tidak cocok' : undefined;

    setFieldErrors({
      name: nameError,
      email: emailError,
      phone_number: phoneError,
      password: passwordError,
      confirmPassword: confirmPasswordError,
    });

    if (nameError || emailError || phoneError || passwordError || confirmPasswordError) {
      setError('Perbaiki kesalahan pada formulir');
      setStep(nameError || emailError ? 1 : passwordError || confirmPasswordError ? 2 : 3);
      return;
    }

    if (!agreedToPrivacy) {
      setError('Anda harus menyetujui Kebijakan Privasi untuk membuat akun');
      return;
    }

    setLoading(true);

    try {
      // The API answers in English; parents see Indonesian.
      await register(
        formData.name,
        formData.email,
        formData.password,
        formData.role,
        formData.phone_number,
        formData.referral_code || undefined,
        agreedToPrivacy,
        'id',
      );
      setSuccess('Akun berhasil dibuat. Cek email Anda untuk mengonfirmasi akun.');
      setFormData({
        name: '',
        email: '',
        password: '',
        confirmPassword: '',
        role: 'parent',
        phone_number: '',
        referral_code: '',
      });
      setAgreedToPrivacy(false);
      setStep(1);
      setTimeout(() => router.push('/verify-email'), 1500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      setError(
        /already exists/i.test(msg)
          ? 'Email ini sudah terdaftar. Silakan masuk.'
          : msg || 'Pendaftaran gagal',
      );
    } finally {
      setLoading(false);
    }
  };

  const passwordChecks = [
    { ok: formData.password.length >= 8, label: 'Minimal 8 karakter' },
    { ok: /[a-z]/.test(formData.password), label: 'Huruf kecil' },
    { ok: /[A-Z]/.test(formData.password), label: 'Huruf besar' },
    { ok: /[0-9]/.test(formData.password), label: 'Angka' },
    {
      ok: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(formData.password),
      label: 'Karakter khusus',
    },
  ];

  const strength = passwordChecks.filter((c) => c.ok).length;
  const strengthBars = strength <= 2 ? 1 : strength <= 4 ? 2 : 3;
  const strengthLabel = strength <= 2 ? 'lemah' : strength <= 4 ? 'cukup' : 'kuat';
  const fieldError = (msg?: string) =>
    msg ? <p className="mt-1.5 text-sm font-bold text-g-danger">{msg}</p> : null;

  return (
    <AuthPageLayout
      active="register"
      title=""
      sideTitle="Mulai pendampingan,"
      sideHighlight="gratis untuk keluarga"
      sideDescription="Tiga langkah singkat, sekitar 1 menit. Program latihan pertama siap setelah asesmen awal."
      mobileHero={false}
      backHref="/login"
      onBack={step > 1 ? () => setStep((step - 1) as 1 | 2) : undefined}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          if (step < 3) {
            e.preventDefault();
            goNext();
            return;
          }
          handleSubmit(e);
        }}
        noValidate
      >
        <div className="flex gap-1.5" role="progressbar" aria-label="Langkah pendaftaran" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step}>
          {[1, 2, 3].map((n) => (
            <div key={n} className={`h-2 flex-1 rounded ${n <= step ? 'bg-g-teal' : 'bg-g-line'}`} />
          ))}
        </div>
        <p className="text-xs font-bold uppercase tracking-[0.04em] text-g-teal-ink">Langkah {step} dari 3</p>

        {error && <AuthAlert variant="error">{error}</AuthAlert>}
        {success && <AuthAlert variant="success">{success}</AuthAlert>}

        {step === 1 && (
          <>
            <div>
              <h1 className="font-display text-2xl font-extrabold text-g-navy">Buat akun Gradion</h1>
              <p className="mt-1 text-[15px] text-g-body">Gratis. Tiga langkah singkat, sekitar 1 menit.</p>
            </div>
            <GoogleAuthButton
              onAuthenticated={() => router.push('/dashboard')}
              requirePrivacyAgreement
              agreedToPrivacy={agreedToPrivacy}
              onPrivacyAgreementChange={setAgreedToPrivacy}
            />
            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-g-line" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="bg-[#FBF7F2] px-3 text-g-mut lg:bg-white">atau dengan email</span>
              </div>
            </div>
            <div>
              <Input
                label="Nama lengkap"
                type="text"
                required
                value={formData.name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Nama Anda"
                autoComplete="name"
              />
              {fieldError(fieldErrors.name)}
            </div>
            <div>
              <Input
                label="Alamat email"
                type="email"
                required
                value={formData.email}
                onChange={(e) => handleEmailChange(e.target.value)}
                placeholder="anda@email.com"
                autoComplete="email"
              />
              {fieldErrors.email ? (
                fieldError(fieldErrors.email)
              ) : (
                <p className="mt-1.5 text-[13px] text-g-mut">Tautan verifikasi akan dikirim ke email ini.</p>
              )}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div>
              <h1 className="font-display text-2xl font-extrabold text-g-navy">Buat kata sandi</h1>
              <p className="mt-1 text-[15px] text-g-body">
                Minimal 8 karakter, dengan huruf besar, huruf kecil, angka, dan simbol.
              </p>
            </div>
            <div>
              <PasswordField
                label="Kata sandi"
                value={formData.password}
                onChange={handlePasswordChange}
                required
                autoComplete="new-password"
                error={fieldErrors.password}
              />
              {formData.password && (
                <>
                  <div className="mt-2 flex gap-1.5" aria-hidden>
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className={`h-1.5 flex-1 rounded ${
                          n <= strengthBars ? (strengthBars === 1 ? 'bg-g-amber' : 'bg-g-teal') : 'bg-g-line'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-[13px] text-g-mut">Kekuatan: {strengthLabel}</p>
                  <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[13px]">
                    {passwordChecks.map((check) => (
                      <li key={check.label} className={check.ok ? 'font-bold text-g-teal-ink' : 'text-g-mut'}>
                        {check.ok ? '✓' : '○'} {check.label}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            <div>
              <PasswordField
                label="Konfirmasi kata sandi"
                value={formData.confirmPassword}
                onChange={handleConfirmPasswordChange}
                required
                autoComplete="new-password"
                error={fieldErrors.confirmPassword}
              />
              {formData.confirmPassword && !fieldErrors.confirmPassword && (
                <p className="mt-1.5 text-[13px] font-bold text-g-teal-ink">Kata sandi cocok</p>
              )}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div>
              <h1 className="font-display text-2xl font-extrabold text-g-navy">Satu langkah lagi</h1>
              <p className="mt-1 text-[15px] text-g-body">
                Nomor WhatsApp dipakai untuk pengingat sesi, jika Anda mengaktifkannya.
              </p>
            </div>
            <div>
              <label htmlFor="reg-phone" className="mb-1.5 block text-sm font-bold text-g-navy">
                Nomor telepon (WhatsApp)
              </label>
              <div className="flex gap-2">
                <span className="flex min-h-[52px] w-[72px] items-center justify-center rounded-[14px] border-2 border-g-line bg-white font-bold text-g-navy">
                  +62
                </span>
                <input
                  id="reg-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={phoneLocal}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="812 3456 7890"
                  autoComplete="tel-national"
                  className="min-h-[52px] w-full flex-1 rounded-[14px] border-2 border-g-line bg-white px-4 text-base text-g-navy placeholder:text-g-mut focus:border-g-teal focus:outline-none focus:ring-2 focus:ring-g-teal/30"
                />
              </div>
              {fieldErrors.phone_number ? (
                fieldError(fieldErrors.phone_number)
              ) : (
                <p className="mt-1.5 text-[13px] text-g-mut">Boleh diawali 0, misalnya 0812…</p>
              )}
            </div>
            <div>
              <Input
                label={
                  <>
                    Kode referral <span className="font-normal text-g-mut">(opsional)</span>
                  </>
                }
                type="text"
                value={formData.referral_code}
                onChange={(e) => setFormData({ ...formData, referral_code: e.target.value.toUpperCase() })}
                placeholder="KODE123"
              />
              {formData.referral_code && (
                <p className="mt-1.5 text-[13px] text-g-mut">Anda membantu pemberi referral mendapatkan 1.000 poin!</p>
              )}
            </div>
            <label htmlFor="privacy-agreement" className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-g-body">
              <input
                id="privacy-agreement"
                type="checkbox"
                checked={agreedToPrivacy}
                onChange={(e) => setAgreedToPrivacy(e.target.checked)}
                className="mt-0.5 h-[22px] w-[22px] shrink-0 accent-[#2BBFAB]"
                required
              />
              <span>
                Saya telah membaca dan menyetujui{' '}
                <Link href="/cms/terms" target="_blank" rel="noopener noreferrer" className="font-bold text-g-teal-ink underline" onClick={(e) => e.stopPropagation()}>
                  Syarat Layanan
                </Link>{' '}
                dan{' '}
                <Link href="/cms/privacy" target="_blank" rel="noopener noreferrer" className="font-bold text-g-teal-ink underline" onClick={(e) => e.stopPropagation()}>
                  Kebijakan Privasi
                </Link>{' '}
                Gradion.
              </span>
            </label>
          </>
        )}

        <div className="space-y-2.5 pt-2">
          {step < 3 ? (
            <Button type="submit" className="w-full">
              Lanjut
            </Button>
          ) : (
            <Button type="submit" className="w-full" disabled={loading || !agreedToPrivacy}>
              {loading ? 'Membuat akun...' : 'Daftar gratis'}
            </Button>
          )}
          {step > 1 && (
            <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setStep((step - 1) as 1 | 2)}>
              Kembali
            </Button>
          )}
        </div>

        <p className="text-center text-sm text-g-mut">
          Sudah punya akun?{' '}
          <Link href="/login" className="font-bold text-g-teal-ink underline underline-offset-2 hover:text-g-navy">
            Masuk
          </Link>
        </p>
      </form>
    </AuthPageLayout>
  );
}
