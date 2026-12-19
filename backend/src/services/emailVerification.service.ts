import crypto from 'crypto';
import { prisma } from '../lib/prisma.js';
import { config } from '../config/env.js';
import { EmailService } from './email.service.js';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class EmailVerificationService {
  private emailService: EmailService;

  constructor() {
    this.emailService = new EmailService();
  }

  private generateToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  private getExpiryDate(): Date {
    const expires = new Date();
    expires.setHours(expires.getHours() + config.email.verificationExpiresHours);
    return expires;
  }

  async createToken(userId: number) {
    const token = this.generateToken();
    const expires_at = this.getExpiryDate();

    await prisma.emailVerificationToken.create({
      data: {
        user_id: userId,
        token,
        expires_at,
      },
    });

    return token;
  }

  async sendVerificationEmail(user: { id: number; email: string; name: string }) {
    const token = await this.createToken(user.id);
    const verifyUrl = `${config.frontendUrl}/verify-email?token=${token}`;

    const hours = config.email.verificationExpiresHours;
    const name = escapeHtml(user.name.trim());

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #152354;">
        <h2 style="color: #0E6B62;">Selamat datang di Gradion, ${name}!</h2>

        <p>Terima kasih sudah mendaftar. Satu langkah lagi: konfirmasi alamat email Anda dengan menekan tombol di bawah ini.</p>

        <p style="text-align: center;">
          <a href="${verifyUrl}"
             style="background-color: #152354; color: #ffffff; padding: 14px 28px; border-radius: 999px; text-decoration: none; display: inline-block; font-weight: bold; margin: 8px 0;">
            Konfirmasi email saya
          </a>
        </p>

        <div style="background-color: #E8FAF8; padding: 16px 20px; border-radius: 12px; margin: 20px 0; border-left: 4px solid #2BBFAB;">
          <p style="margin: 0;">Setelah email dikonfirmasi, kembali ke Gradion lalu masuk dengan email dan kata sandi Anda.</p>
        </div>

        <p style="color: #5B6478; font-size: 13px;">Tombol tidak bisa ditekan? Salin tautan ini lalu buka di browser:</p>
        <p style="font-size: 13px; word-break: break-all;"><a href="${verifyUrl}" style="color: #0E6B62;">${verifyUrl}</a></p>

        <p style="color: #5B6478; font-size: 13px;">Tautan ini berlaku selama ${hours} jam.</p>

        <p style="color: #9ca3af; font-size: 11px; margin-top: 28px;">
          Bukan Anda yang mendaftar? Abaikan saja email ini, akun tidak akan aktif.<br/>
          Didn't sign up for Gradion? You can safely ignore this email.
        </p>
      </div>
    `;

    await this.emailService.sendEmail({
      to: user.email,
      subject: 'Konfirmasi akun Gradion Anda',
      html,
    });
  }

  async verifyToken(token: string) {
    const record = await prisma.emailVerificationToken.findUnique({
      where: { token },
      include: { user: true },
    });

    if (!record) {
      throw new Error('Invalid or expired verification token');
    }

    if (record.used_at) {
      throw new Error('This verification link has already been used');
    }

    if (record.expires_at < new Date()) {
      throw new Error('Verification link has expired');
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.user_id },
        data: { is_email_verified: true },
      }),
      prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { used_at: new Date() },
      }),
    ]);

    return {
      id: record.user.id,
      name: record.user.name,
      email: record.user.email,
      role: record.user.role,
    };
  }

  async ensureResendCooldown(userId: number) {
    const lastToken = await prisma.emailVerificationToken.findFirst({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
    });

    if (!lastToken) {
      return;
    }

    const cooldownMs = config.email.resendCooldownMinutes * 60 * 1000;
    const nextAllowed = lastToken.created_at.getTime() + cooldownMs;

    if (Date.now() < nextAllowed) {
      const minutesLeft = Math.ceil((nextAllowed - Date.now()) / 60000);
      throw new Error(`Please wait ${minutesLeft} minute(s) before requesting another verification email.`);
    }
  }

  async resendVerification(user: { id: number; email: string; name: string }) {
    await this.ensureResendCooldown(user.id);
    // Mark previous tokens as used to avoid clutter
    await prisma.emailVerificationToken.updateMany({
      where: {
        user_id: user.id,
        used_at: null,
      },
      data: {
        used_at: new Date(),
      },
    });

    await this.sendVerificationEmail(user);
  }
}

