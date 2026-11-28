import { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | 'primary'
    | 'secondary'
    | 'outline'
    | 'danger'
    | 'brand'
    | 'brandOnDark'
    | 'amber'
    | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}

/**
 * Buttons follow the Nov 2026 design: navy is the default filled button, amber
 * (with navy ink) is reserved for the one daily CTA ("Mulai latihan"), and
 * outline is white with a light border. Heights are 44px (sm) / 52px (md).
 */
export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: ButtonProps) {
  const baseStyles =
    'inline-flex items-center justify-center gap-2 font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed';

  const variants = {
    primary: 'bg-g-navy text-white hover:bg-[#0b1433] focus-visible:ring-g-navy',
    // White on full-strength teal is ~2.2:1 — below the 4.5:1 minimum. Two roles:
    //   `brand`       light surfaces — deep teal #0E6B62 with white text (6.4:1)
    //   `brandOnDark` navy surfaces  — full-strength teal with navy ink
    brand: 'bg-g-teal-ink text-white hover:bg-[#0A5750] focus-visible:ring-g-teal-ink',
    brandOnDark: 'bg-g-teal text-g-navy hover:bg-[#4FD0BE] focus-visible:ring-g-teal',
    amber: 'bg-g-amber text-g-navy hover:bg-g-amber-hover focus-visible:ring-g-amber',
    secondary: 'bg-g-gray text-g-navy hover:bg-g-line focus-visible:ring-g-navy',
    outline:
      'border-2 border-g-line bg-white text-g-navy hover:border-g-navy/40 hover:bg-g-bg focus-visible:ring-g-navy',
    ghost: 'bg-transparent text-g-teal-ink hover:bg-g-teal-bg focus-visible:ring-g-teal-ink',
    danger: 'bg-[#B42318] text-white hover:bg-[#912018] focus-visible:ring-[#B42318]',
  };

  const sizes = {
    sm: 'min-h-[44px] rounded-xl px-4 text-sm',
    md: 'min-h-[52px] rounded-2xl px-4 text-base',
    lg: 'min-h-[56px] rounded-2xl px-6 text-lg',
  };

  return (
    <button className={cn(baseStyles, variants[variant], sizes[size], className)} {...props}>
      {children}
    </button>
  );
}
