import { TextareaHTMLAttributes, ReactNode, forwardRef } from 'react';
import { cn } from '@/lib/utils';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  error?: string;
  variant?: 'default' | 'brand';
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, variant: _variant = 'default', className, ...props }, ref) => {

    return (
      <div className="w-full">
        {label && (
          <label
            className={cn(
              'mb-1.5 block text-sm font-bold',
              'text-g-navy',
            )}
          >
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          className={cn(
            'w-full min-h-[96px] rounded-[14px] border-2 bg-white px-4 py-3 text-base focus:outline-none focus:ring-2',
            'border-g-line focus:border-g-teal focus:ring-g-teal/30 placeholder:text-g-mut',
            error && 'border-g-danger focus:ring-g-danger/30',
            className,
          )}
          style={{ WebkitTextFillColor: '#152354', color: '#152354' }}
          {...props}
        />
        {error && <p className="mt-1 text-sm font-bold text-g-danger">{error}</p>}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';

