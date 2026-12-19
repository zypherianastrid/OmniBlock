import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

const chipVariants = cva(
  'inline-flex items-center rounded-[6px] border px-[10px] py-[3px] text-[10px] font-semibold',
  {
    variants: {
      variant: {
        brand:
          'border-[#5B3FD9] bg-[#F1EEFF] text-[#4A32C8] dark:border-[#7B61F0] dark:bg-[#2A234E] dark:text-[#C5B8FF]',
        success:
          'border-[#0B7A5C] bg-[#E8F7F2] text-[#0B7A5C] dark:border-[#24A884] dark:bg-[#12362C] dark:text-[#4CD9B0]',
        danger:
          'border-[#B4472F] bg-[#FDF0ED] text-[#B4472F] dark:border-[#D96D56] dark:bg-[#3A1E19] dark:text-[#F29B89]',
        neutral:
          'border-[#D4D4DC] bg-[#F4F4F6] text-[#6B6B78] dark:border-[#343850] dark:bg-[#26293D] dark:text-[#9698AE]',
      },
    },
    defaultVariants: {
      variant: 'brand',
    },
  },
);

export interface ChipProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof chipVariants> {}

export const Chip = React.forwardRef<HTMLSpanElement, ChipProps>(
  ({ className, variant, ...props }, ref) => (
    <span ref={ref} className={cn(chipVariants({ variant }), className)} {...props} />
  ),
);
Chip.displayName = 'Chip';

export const Badge = Chip;
