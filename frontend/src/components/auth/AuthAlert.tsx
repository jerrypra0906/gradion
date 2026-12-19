import { cn } from '@/lib/utils';

interface AuthAlertProps {
  variant: 'error' | 'success' | 'info';
  children: React.ReactNode;
  className?: string;
}

export function AuthAlert({ variant, children, className }: AuthAlertProps) {
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'px-4 py-3 rounded-lg text-sm border',
        variant === 'error' && 'bg-red-50 border-red-200 text-red-700',
        variant === 'success' && 'bg-emerald-50 border-emerald-200 text-emerald-800',
        variant === 'info' && 'bg-g-teal-bg border-g-teal/30 text-g-teal-ink',
        className,
      )}
    >
      {children}
    </div>
  );
}
