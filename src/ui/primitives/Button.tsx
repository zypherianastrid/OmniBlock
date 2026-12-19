import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from '@radix-ui/react-slot';
import { motion } from 'motion/react';
import { cn } from '@/lib/cn';

const buttonVariants = cva(
  'inline-flex h-[44px] flex-none cursor-pointer items-center justify-center gap-[8px] rounded-[12px] px-[20px] font-sans text-[13px] font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B3FD9] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary:
          'border-0 bg-[linear-gradient(180deg,#7B61F0,#4A32C8)] text-white shadow-[0_8px_18px_rgba(91,63,217,.28)] hover:brightness-105',
        outline:
          'border-[1.5px] border-[#5B3FD9] bg-white text-[#4A32C8] hover:bg-[#F1EEFF] dark:bg-[#1E2030] dark:text-[#A896FF] dark:hover:bg-[#262940]',
        ghost:
          'border-0 bg-transparent text-[#14121F] hover:bg-[#F4F4F6] dark:text-[#F2F2F8] dark:hover:bg-[#24273A]',
        surface:
          'border-0 bg-white text-[#14121F] hover:bg-[#F7F6FB] dark:bg-[#1E2030] dark:text-[#F2F2F8] dark:hover:bg-[#262940]',
      },
      size: {
        default: 'h-[44px] px-[20px]',
        sm: 'h-[36px] px-[14px] text-[12px]',
        icon: 'h-[40px] w-[40px] p-0',
        titlebar: 'h-[32px] w-[46px] rounded-none p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  noMotion?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, noMotion = false, type = 'button', ...props }, ref) => {
    if (asChild) {
      return (
        <Slot
          ref={ref as React.Ref<HTMLElement>}
          className={cn(buttonVariants({ variant, size }), className)}
          {...props}
        />
      );
    }

    if (noMotion || size === 'titlebar') {
      return (
        <button
          ref={ref}
          type={type}
          className={cn(buttonVariants({ variant, size }), className)}
          {...props}
        />
      );
    }

    return (
      <motion.button
        ref={ref}
        type={type}
        whileTap={{ scale: 0.98 }}
        transition={{ duration: 0.12 }}
        className={cn(buttonVariants({ variant, size }), className)}
        {...(props as React.ComponentPropsWithoutRef<typeof motion.button>)}
      />
    );
  },
);
Button.displayName = 'Button';

export const IconButton = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ size = 'icon', variant = 'surface', ...props }, ref) => (
    <Button ref={ref} size={size} variant={variant} {...props} />
  ),
);
IconButton.displayName = 'IconButton';
