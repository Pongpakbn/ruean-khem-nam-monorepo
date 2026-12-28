// PageHeader — contract: docs/architecture/05 §PageHeader. The heading of a page: title (the page's h1), an optional
// description, an action on the end side, an optional back link above the title, and an optional sub-section switch
// (tabs) under it. Phones stack the action under the title. Server-component safe.
import type { ReactNode } from 'react';
import { ChevronLeftIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';
import { type LinkComponent, NavLink } from './nav-shared.tsx';

export interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** End side: the page's main action, e.g. an Add button. */
  action?: ReactNode;
  /** A page reached from inside another section links back to it above the title. */
  back?: {
    href: string;
    label: string /** Your router's link (e.g. next/link). Defaults to <a>. */;
    as?: LinkComponent;
  };
  /** Sub-section switch drawn under the title row, never above it. */
  tabs?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, action, back, tabs, className }: PageHeaderProps) {
  return (
    <header data-slot="page-header" className={cn('mb-layout-gutter flex flex-col', className)}>
      {back ? (
        <NavLink
          as={back.as}
          href={back.href}
          data-slot="page-header-back"
          className="wds-focus-ring -ms-inset-xs mb-stack-xs inline-flex min-h-control-sm items-center gap-inline-xs self-start rounded-control-sm px-inset-xs text-body-sm text-text-secondary transition-colors hover:text-text-primary pointer-coarse:min-h-touch-target"
        >
          <ChevronLeftIcon size="sm" aria-hidden="true" />
          {back.label}
        </NavLink>
      ) : null}
      <div className="flex flex-col gap-stack-sm sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-x-inline-md">
        <div className="min-w-0 flex-1">
          <h1 className="text-heading-md sm:text-heading-lg">{title}</h1>
          {description ? (
            <p className="mt-stack-xs text-body-sm text-text-secondary">{description}</p>
          ) : null}
        </div>
        {action ? <div className="max-w-full shrink-0">{action}</div> : null}
      </div>
      {tabs ? <div className="mt-stack-md">{tabs}</div> : null}
    </header>
  );
}
