// Shared pieces for navigation components (internal).
import type { AnchorHTMLAttributes, ComponentType, ReactNode } from 'react';

/** Pass your router's link (e.g. next/link) so navigation is client-side. Defaults to <a>. */
export type LinkComponent =
  ComponentType<AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }> | 'a';

export interface NavItem {
  label: string;
  href: string;
  icon?: ReactNode;
  /** Icon shown when current (e.g. a filled variant). Falls back to icon. */
  activeIcon?: ReactNode;
  /** The current page: sets aria-current="page". */
  current?: boolean;
  /** Small count or status next to the label. */
  badge?: ReactNode;
}

export function NavLink({
  as: L = 'a',
  className,
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; as?: LinkComponent }) {
  const Comp = L as ComponentType<AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }>;
  return (
    <Comp className={className} {...props}>
      {children}
    </Comp>
  );
}
