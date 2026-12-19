import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/lib/cn';

export interface TextProps extends React.HTMLAttributes<HTMLSpanElement> {
  asChild?: boolean;
  as?: 'span' | 'p' | 'div' | 'small' | 'label';
}

export const Text = React.forwardRef<HTMLElement, TextProps>(
  ({ className, as = 'span', asChild = false, ...props }, ref) => {
    const Comp = (asChild ? Slot : as) as React.ElementType;
    return <Comp ref={ref} className={cn(className)} {...props} />;
  },
);
Text.displayName = 'Text';

export interface HeadingProps extends React.HTMLAttributes<HTMLHeadingElement> {
  level?: 1 | 2 | 3 | 4;
}

export const Heading = React.forwardRef<HTMLHeadingElement, HeadingProps>(
  ({ className, level = 1, ...props }, ref) => {
    const Tag = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4';
    return (
      <Tag
        ref={ref}
        className={cn(
          'm-0 font-bold tracking-[-0.02em] text-[#14121F] dark:text-[#F2F2F8]',
          level === 1 && 'text-[30px]',
          level === 2 && 'text-[24px]',
          level === 3 && 'text-[16px]',
          level === 4 && 'text-[13px] font-semibold tracking-normal',
          className,
        )}
        {...props}
      />
    );
  },
);
Heading.displayName = 'Heading';

export const Small = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(
  ({ className, ...props }, ref) => (
    <small
      ref={ref}
      className={cn('block text-[11px] font-normal text-[#6B6B78] dark:text-[#9698AE]', className)}
      {...props}
    />
  ),
);
Small.displayName = 'Small';

export const Kbd = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(
  ({ className, ...props }, ref) => (
    <kbd
      ref={ref}
      className={cn(
        'inline-flex h-[20px] items-center rounded-[5px] border border-[#D4D4DC] bg-[#F4F4F6] px-[6px] font-sans text-[10px] font-semibold text-[#6B6B78] dark:border-[#2F3247] dark:bg-[#1E2030] dark:text-[#9698AE]',
        className,
      )}
      {...props}
    />
  ),
);
Kbd.displayName = 'Kbd';
