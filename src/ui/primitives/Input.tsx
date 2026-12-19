import * as React from 'react';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';
import { Icon } from './Icon';
import { cn } from '@/lib/cn';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'h-[40px] w-full rounded-[12px] border border-[#D4D4DC] bg-white px-[14px] text-[13px] text-[#14121F] placeholder:text-[#6B6B78] focus:border-[#5B3FD9] focus:outline-none dark:border-[#343850] dark:bg-[#1E2030] dark:text-[#F2F2F8] dark:placeholder:text-[#9698AE]',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export interface SearchInputProps extends InputProps {
  containerClassName?: string;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  ({ className, containerClassName, ...props }, ref) => (
    <div
      className={cn(
        'flex h-[48px] items-center gap-[10px] rounded-[14px] bg-white px-[16px] text-[13px] text-[#6B6B78] dark:bg-[#1E2030] dark:text-[#9698AE]',
        containerClassName,
      )}
    >
      <Icon
        name="search"
        size={16}
        className="text-[#14121F] dark:text-[#F2F2F8]"
      />
      <input
        ref={ref}
        type="search"
        className={cn(
          'h-full w-full border-0 bg-transparent text-[13px] text-[#14121F] placeholder:text-[#6B6B78] focus:outline-none dark:text-[#F2F2F8] dark:placeholder:text-[#9698AE]',
          className,
        )}
        {...props}
      />
    </div>
  ),
);
SearchInput.displayName = 'SearchInput';

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'min-h-[88px] w-full rounded-[12px] border border-[#D4D4DC] bg-white p-[12px_14px] text-[13px] text-[#14121F] placeholder:text-[#6B6B78] focus:border-[#5B3FD9] focus:outline-none dark:border-[#343850] dark:bg-[#1E2030] dark:text-[#F2F2F8]',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

export const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      'flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-[5px] border border-[#D4D4DC] bg-white text-white transition-colors data-[state=checked]:border-[#5B3FD9] data-[state=checked]:bg-[#5B3FD9] dark:border-[#343850] dark:bg-[#1E2030]',
      className,
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator>
      <Check className="h-[12px] w-[12px]" strokeWidth={2.5} />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
));
Checkbox.displayName = 'Checkbox';
