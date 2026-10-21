import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const Card = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => <div className={cn('card', className)} {...p} />;
export const CardHeader = ({ title, description, actions, className }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }) => (
  <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4', className)}>
    <div className="min-w-0">
      {title && <h3 className="text-[15px] font-semibold leading-6">{title}</h3>}
      {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
    </div>
    {actions && <div className="flex items-center gap-2">{actions}</div>}
  </div>
);
export const CardBody = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => <div className={cn('p-5', className)} {...p} />;
