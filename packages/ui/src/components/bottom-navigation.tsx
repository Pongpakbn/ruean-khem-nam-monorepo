// BottomNavigation — contract: docs/architecture/05 §BottomNavigation. Primary navigation on mobile
// for 3–5 top-level destinations. Labels always visible (never icon-only), aria-current="page",
// ≥48px targets, respects the home-indicator safe area. Server-component safe.
import { cn } from '../lib/cn.ts';
import { type LinkComponent, type NavItem, NavLink } from './nav-shared.tsx';

export interface BottomNavigationProps {
  /** 3–5 destinations. */
  items: NavItem[];
  /** Accessible name of the landmark. Required: products often have more than one nav. */
  label: string;
  /** Hide at and above this breakpoint (use Sidebar there). 'never' for fixed demos. */
  hideAbove?: 'md' | 'lg' | 'never';
  /** fixed (default) pins to the viewport bottom; static renders in flow (previews, docs). */
  position?: 'fixed' | 'static';
  linkAs?: LinkComponent;
  className?: string;
}

const hide = { md: 'md:hidden', lg: 'lg:hidden', never: '' } as const;

// Bundlers (Next, Vite) replace process.env.NODE_ENV at build time; the typeof guard keeps other runtimes safe.
declare const process: { env: { NODE_ENV?: string } };

export function BottomNavigation({
  items,
  label,
  hideAbove = 'md',
  position = 'fixed',
  linkAs,
  className,
}: BottomNavigationProps) {
  if (
    typeof process !== 'undefined' &&
    process.env.NODE_ENV !== 'production' &&
    (items.length < 3 || items.length > 5)
  ) {
    console.warn(
      `[@rkn/ui] BottomNavigation expects 3–5 items, got ${items.length}. Move the rest into a "More" destination.`,
    );
  }
  return (
    <nav
      aria-label={label}
      data-slot="bottom-navigation"
      className={cn(
        'z-sticky border-t border-nav-border bg-nav-background pb-[env(safe-area-inset-bottom)]',
        position === 'fixed' ? 'fixed inset-x-0 bottom-0' : 'relative',
        hide[hideAbove],
        className,
      )}
    >
      <ul className="m-0 flex list-none p-0">
        {items.map((item) => (
          <li key={item.href} className="flex-1">
            <NavLink
              as={linkAs}
              href={item.href}
              aria-current={item.current ? 'page' : undefined}
              className={cn(
                'wds-focus-ring group flex min-h-control-lg flex-col items-center justify-center gap-(--wds-space-stack-xs) px-inline-xs py-inset-xs text-label-sm text-nav-item-foreground',
                'hover:text-text-primary aria-[current=page]:text-nav-item-foreground-active',
              )}
            >
              <span className="relative inline-flex h-icon-lg w-control-md items-center justify-center rounded-pill transition-colors duration-fast group-aria-[current=page]:bg-nav-item-background-active [&_svg]:size-icon-md!">
                {item.current ? (item.activeIcon ?? item.icon) : item.icon}
                {item.badge && (
                  <span className="absolute -end-(--wds-space-inline-xs) -top-(--wds-space-inline-xs)">
                    {item.badge}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate">{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
