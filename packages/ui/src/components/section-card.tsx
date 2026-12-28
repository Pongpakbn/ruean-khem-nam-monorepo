'use client';
// SectionCard — a titled region of a dashboard or overview page: title (+ optional description) on
// the start side, one action on the end side (usually SectionCardLink), then content. One shape so the
// "view all" link never moves between cards. Renders <section aria-labelledby> so each card is a
// named landmark-like region for screen-reader navigation.
import { type ComponentProps, type ReactNode, useId } from 'react';
import { useWdsI18n } from '../i18n/provider.tsx';
import { ArrowRightIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';
import { type LinkComponent, NavLink } from './nav-shared.tsx';

export interface SectionCardProps extends Omit<ComponentProps<'section'>, 'title'> {
  title: ReactNode;
  description?: ReactNode;
  /** End-side action in the header, e.g. <SectionCardLink href="/bills" />. */
  action?: ReactNode;
  /** Heading level for the title. Default h2. */
  titleAs?: 'h2' | 'h3' | 'h4';
}

export function SectionCard({
  title,
  description,
  action,
  titleAs: Title = 'h2',
  className,
  children,
  ...props
}: SectionCardProps) {
  const id = useId();
  return (
    <section
      data-slot="section-card"
      aria-labelledby={`${id}-title`}
      className={cn(
        'flex flex-col gap-(--wds-card-gap-md) rounded-(--wds-card-radius) border border-(--wds-card-border) bg-(--wds-card-background) p-(--wds-card-padding-md) text-text-primary',
        className,
      )}
      {...props}
    >
      <div className="flex items-start justify-between gap-inline-md">
        <div className="flex min-w-0 flex-col gap-stack-xs">
          <Title id={`${id}-title`} className="text-heading-sm text-text-primary">
            {title}
          </Title>
          {description && <p className="text-body-sm text-text-secondary">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export interface SectionCardLinkProps extends Omit<ComponentProps<'a'>, 'href'> {
  href: string;
  /** Your router's link (e.g. next/link). Defaults to <a>. */
  as?: LinkComponent;
  /** Visible text. Defaults to the localized "View all". */
  children?: ReactNode;
}

/** The header link of a SectionCard: text plus a trailing arrow, touch-target height. */
export function SectionCardLink({ href, as, children, className, ...props }: SectionCardLinkProps) {
  const { t } = useWdsI18n();
  return (
    <NavLink
      as={as}
      href={href}
      data-slot="section-card-link"
      className={cn(
        'wds-focus-ring inline-flex min-h-control-sm items-center gap-inline-xs rounded-control-sm text-label-md text-text-link hover:underline pointer-coarse:min-h-touch-target',
        className,
      )}
      {...props}
    >
      {children ?? t.viewAll}
      <ArrowRightIcon size="sm" aria-hidden="true" />
    </NavLink>
  );
}
