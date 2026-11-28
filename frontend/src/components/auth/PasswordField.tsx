'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  required?: boolean;
  autoComplete?: string;
  id?: string;
}

export function PasswordField({
  label,
  value,
  onChange,
  placeholder = '••••••••',
  error,
  required,
  autoComplete,
  id,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const fieldId = id ?? label.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="w-full">
      <label htmlFor={fieldId} className="mb-1.5 block text-sm font-bold text-g-navy">
        {label}
      </label>
      <div className="relative">
        <input
          id={fieldId}
          type={visible ? 'text' : 'password'}
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={cn(
            'w-full min-h-[52px] rounded-[14px] border-2 bg-white px-4 pr-12 text-base text-g-navy placeholder:text-g-mut',
            'focus:outline-none focus:ring-2 focus:ring-g-teal/30 focus:border-g-teal transition-colors',
            error ? 'border-g-danger focus:ring-g-danger/30 focus:border-g-danger' : 'border-g-line',
          )}
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-g-mut hover:text-g-navy transition-colors"
          aria-label={visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
        >
          {visible ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
        </button>
      </div>
      {error && <p className="mt-1.5 text-sm font-bold text-g-danger">{error}</p>}
    </div>
  );
}
