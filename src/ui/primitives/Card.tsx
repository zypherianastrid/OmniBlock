import * as React from 'react';
import { cn } from '@/lib/cn';

export type CardProps = React.HTMLAttributes<HTMLDivElement>;

export const Card = React.forwardRef<HTMLDivElement, CardProps>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      'flex min-w-0 flex-col rounded-[20px] bg-white p-[20px] dark:bg-[#1E2030]',
      className,
    )}
    {...props}
  />
));
Card.displayName = 'Card';
