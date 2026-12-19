import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/lib/cn';

export interface BoxProps extends React.HTMLAttributes<HTMLDivElement> {
  asChild?: boolean;
  tauriDragRegion?: boolean;
}

export const Box = React.forwardRef<HTMLDivElement, BoxProps>(
  ({ className, asChild = false, tauriDragRegion, ...props }, ref) => {
    const Comp = asChild ? Slot : 'div';
    return (
      <Comp
        ref={ref}
        className={cn(className)}
        {...(tauriDragRegion ? { 'data-tauri-drag-region': '' } : {})}
        {...props}
      />
    );
  },
);
Box.displayName = 'Box';

export const Stack = React.forwardRef<HTMLDivElement, BoxProps>(
  ({ className, ...props }, ref) => (
    <Box ref={ref} className={cn('flex flex-col', className)} {...props} />
  ),
);
Stack.displayName = 'Stack';

export const Row = React.forwardRef<HTMLDivElement, BoxProps>(({ className, ...props }, ref) => (
  <Box ref={ref} className={cn('flex items-center gap-[10px]', className)} {...props} />
));
Row.displayName = 'Row';

export const Grid = React.forwardRef<HTMLDivElement, BoxProps>(({ className, ...props }, ref) => (
  <Box ref={ref} className={cn('grid', className)} {...props} />
));
Grid.displayName = 'Grid';

export const Main = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(
  ({ className, ...props }, ref) => (
    <main
      ref={ref}
      className={cn('flex min-w-0 flex-1 flex-col gap-[16px]', className)}
      {...props}
    />
  ),
);
Main.displayName = 'Main';

export const Aside = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(
  ({ className, ...props }, ref) => (
    <aside
      ref={ref}
      className={cn(
        'flex min-h-0 w-full flex-1 flex-col rounded-[20px] bg-[#F4F4F6] p-[20px_16px_16px] lg:rounded-[24px] lg:p-[24px_20px_20px] dark:bg-[#161824]',
        className,
      )}
      {...props}
    />
  ),
);
Aside.displayName = 'Aside';

export const Header = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(
  ({ className, ...props }, ref) => (
    <header
      ref={ref}
      className={cn(
        'flex h-[54px] flex-none items-center gap-[8px] rounded-[16px] bg-[#F4F4F6] p-[8px] sm:h-[60px] sm:gap-[12px] sm:rounded-[20px] sm:p-[10px] dark:bg-[#161824]',
        className,
      )}
      {...props}
    />
  ),
);
Header.displayName = 'Header';

export const Section = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(
  ({ className, ...props }, ref) => (
    <section
      ref={ref}
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-[16px] overflow-y-auto rounded-[18px] bg-[#F4F4F6] p-[16px] sm:rounded-[20px] sm:p-[20px] lg:gap-[24px] lg:rounded-[24px] lg:p-[24px] dark:bg-[#161824]',
        className,
      )}
      {...props}
    />
  ),
);
Section.displayName = 'Section';

export const Nav = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(
  ({ className, ...props }, ref) => <nav ref={ref} className={cn(className)} {...props} />,
);
Nav.displayName = 'Nav';

export const Divider = React.forwardRef<HTMLDivElement, BoxProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('h-[1px] w-full bg-[#ECECF1] dark:bg-[#272A3C]', className)}
      {...props}
    />
  ),
);
Divider.displayName = 'Divider';
