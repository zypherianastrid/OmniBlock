import * as React from 'react';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { motion } from 'motion/react';
import { cn } from '@/lib/cn';

export interface SwitchProps
  extends React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root> {
  label?: string;
  variant?: 'default' | 'onBrand';
}

export const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitive.Root>,
  SwitchProps
>(({ className, checked, variant = 'default', ...props }, ref) => (
  <SwitchPrimitive.Root
    ref={ref}
    checked={checked}
    className={cn(
      'relative inline-flex h-[24px] w-[44px] flex-none cursor-pointer items-center rounded-full border-0 p-0 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
      variant === 'onBrand'
        ? checked
          ? 'bg-white ring-2 ring-white/35 focus-visible:outline-white'
          : 'bg-white/28 ring-1 ring-white/45 focus-visible:outline-white'
        : checked
          ? 'bg-[#5B3FD9] focus-visible:outline-[#5B3FD9]'
          : 'bg-[#D4D4DC] focus-visible:outline-[#5B3FD9] dark:bg-[#3A3E58]',
      className,
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb asChild>
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 520, damping: 34 }}
        className={cn(
          'pointer-events-none block h-[18px] w-[18px] rounded-full shadow-xs',
          variant === 'onBrand' && checked ? 'bg-[#4A32C8]' : 'bg-white',
          checked ? 'translate-x-[23px]' : 'translate-x-[3px]',
        )}
      />
    </SwitchPrimitive.Thumb>
  </SwitchPrimitive.Root>
));
Switch.displayName = 'Switch';
