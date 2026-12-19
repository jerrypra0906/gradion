import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
  }).format(amount);
}


/**
 * AI-written program steps often arrive as "1. Do this". Inside an <ol> that
 * renders as "1. 1. Do this", so drop the model's own leading number.
 */
export function stripListNumber(text: string): string {
  return String(text ?? '').replace(/^\s*\(?\d{1,2}[.)]\s+/, '');
}

/**
 * Practice time as a parent says it — "50 menit dari 3 jam minggu ini" — not
 * "0.83/3h". The stat cards were reading like a developer console.
 */
export function humanHours(h: number, language: string): string {
  const mins = Math.round(h * 60);
  if (mins < 60) return language === 'id' ? `${mins} menit` : `${mins} min`;
  const whole = Math.floor(mins / 60);
  const rest = mins % 60;
  const hourWord = language === 'id' ? 'jam' : whole === 1 ? 'hour' : 'hours';
  if (rest === 0) return `${whole} ${hourWord}`;
  return language === 'id' ? `${whole} jam ${rest} menit` : `${whole}h ${rest}m`;
}
