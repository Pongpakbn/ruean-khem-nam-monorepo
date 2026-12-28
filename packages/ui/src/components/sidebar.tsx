'use client';
// Sidebar — contract: docs/architecture/05 §Sidebar. Persistent vertical navigation for app-style
// products on tablet/desktop (pair with BottomNavigation on mobile).
// Collapses to an icon rail: labels stay for screen readers and show as tooltips. The rail can be
// toggled (collapsible / collapsed) or follow the viewport (collapseBelow, CSS only, no layout shift).
import {
  createContext,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { useWdsI18n } from '../i18n/provider.tsx';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
} from '../icons/index.ts';
import { cn } from '../lib/cn.ts';
import { DialogDescription, DialogTitle, Drawer, DrawerContent } from './dialog.tsx';
import { IconButton } from './icon-button.tsx';
import { type LinkComponent, NavLink } from './nav-shared.tsx';
import { Tooltip } from './tooltip.tsx';

/** Breakpoint below which the sidebar is an icon rail (`collapseBelow`). */
export type SidebarBreakpoint = 'md' | 'lg' | 'xl';

// Literal class names per breakpoint so Tailwind sees every one of them.
// rail = applies only while the viewport is below the breakpoint; wide = at and above it.
const RESPONSIVE: Record<
  SidebarBreakpoint,
  {
    width: string;
    railOnly: string;
    srOnlyRail: string;
    hideRail: string;
    hideWide: string;
    centerRail: string;
  }
> = {
  md: {
    width: 'md:w-(--wds-nav-sidebar-width)',
    railOnly: 'md:hidden',
    srOnlyRail: 'max-md:sr-only',
    hideRail: 'max-md:hidden',
    hideWide: 'md:hidden',
    centerRail: 'max-md:justify-center max-md:px-0',
  },
  lg: {
    width: 'lg:w-(--wds-nav-sidebar-width)',
    railOnly: 'lg:hidden',
    srOnlyRail: 'max-lg:sr-only',
    hideRail: 'max-lg:hidden',
    hideWide: 'lg:hidden',
    centerRail: 'max-lg:justify-center max-lg:px-0',
  },
  xl: {
    width: 'xl:w-(--wds-nav-sidebar-width)',
    railOnly: 'xl:hidden',
    srOnlyRail: 'max-xl:sr-only',
    hideRail: 'max-xl:hidden',
    hideWide: 'xl:hidden',
    centerRail: 'max-xl:justify-center max-xl:px-0',
  },
};

/** How the sidebar and the page content sit together (`SidebarFrame`). */
export type SidebarVariant = 'default' | 'inset';

/** What scrolls in an inset frame from the breakpoint up: the panel (default) or the whole document. */
export type SidebarInsetScroll = 'panel' | 'document';

// Inset layout per breakpoint (literal class names so Tailwind sees them). Below the breakpoint the content is
// flush and the document scrolls (phones use a drawer or BottomNavigation). From it up the frame takes the sunken
// surface (the same as background-subtle in light, the deepest level in dark), the sidebar sits on it without a
// border, and the content is a rounded panel with a gap on the top, bottom and end. `height` is the panel's inner
// height (viewport minus both gaps and both border lines).
const INSET: Record<
  SidebarBreakpoint,
  { frame: string; panel: string; panelScroll: string; documentScroll: string }
> = {
  md: {
    frame:
      'md:bg-surface-sunken md:[--wds-sidebar-inset-gap:var(--wds-space-inset-sm)] md:[--wds-sidebar-inset-height:calc(100svh_-_2*var(--wds-sidebar-inset-gap)_-_2*var(--wds-border-width-default))]',
    panel:
      'md:my-(--wds-sidebar-inset-gap) md:me-(--wds-sidebar-inset-gap) md:rounded-container-lg md:border md:border-border-subtle md:shadow-raised',
    panelScroll:
      'md:h-[calc(100svh-2*var(--wds-sidebar-inset-gap))] md:overflow-y-auto md:overscroll-contain',
    documentScroll: 'md:overflow-clip',
  },
  lg: {
    frame:
      'lg:bg-surface-sunken lg:[--wds-sidebar-inset-gap:var(--wds-space-inset-sm)] lg:[--wds-sidebar-inset-height:calc(100svh_-_2*var(--wds-sidebar-inset-gap)_-_2*var(--wds-border-width-default))]',
    panel:
      'lg:my-(--wds-sidebar-inset-gap) lg:me-(--wds-sidebar-inset-gap) lg:rounded-container-lg lg:border lg:border-border-subtle lg:shadow-raised',
    panelScroll:
      'lg:h-[calc(100svh-2*var(--wds-sidebar-inset-gap))] lg:overflow-y-auto lg:overscroll-contain',
    documentScroll: 'lg:overflow-clip',
  },
  xl: {
    frame:
      'xl:bg-surface-sunken xl:[--wds-sidebar-inset-gap:var(--wds-space-inset-sm)] xl:[--wds-sidebar-inset-height:calc(100svh_-_2*var(--wds-sidebar-inset-gap)_-_2*var(--wds-border-width-default))]',
    panel:
      'xl:my-(--wds-sidebar-inset-gap) xl:me-(--wds-sidebar-inset-gap) xl:rounded-container-lg xl:border xl:border-border-subtle xl:shadow-raised',
    panelScroll:
      'xl:h-[calc(100svh-2*var(--wds-sidebar-inset-gap))] xl:overflow-y-auto xl:overscroll-contain',
    documentScroll: 'xl:overflow-clip',
  },
};

// Viewport queries per breakpoint. `below` is a max-width query so the server snapshot (false) means "wide".
const QUERY: Record<SidebarBreakpoint, { from: string; below: string; show: string }> = {
  md: { from: '(min-width: 48rem)', below: '(max-width: 47.99rem)', show: 'hidden md:block' },
  lg: { from: '(min-width: 64rem)', below: '(max-width: 63.99rem)', show: 'hidden lg:block' },
  xl: { from: '(min-width: 80rem)', below: '(max-width: 79.99rem)', show: 'hidden xl:block' },
};

/** Hydration-safe media query: false on the server and on the first client render, then the real value. */
function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

// The collapse choice (null = never chosen). Kept in localStorage under `storageKey` when given
// ("true" / "false"; anything else counts as not chosen), otherwise in memory for this page view.
const collapsedListeners = new Set<() => void>();
function useCollapsedPreference(storageKey?: string): [boolean | null, (v: boolean) => void] {
  const [memory, setMemory] = useState<boolean | null>(null);
  const subscribe = useCallback((onChange: () => void) => {
    collapsedListeners.add(onChange);
    window.addEventListener('storage', onChange);
    return () => {
      collapsedListeners.delete(onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);
  const read = useCallback((): boolean | null => {
    if (!storageKey) return null;
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw === 'true' ? true : raw === 'false' ? false : null;
    } catch {
      return null;
    }
  }, [storageKey]);
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const set = useCallback(
    (v: boolean) => {
      setMemory(v);
      if (!storageKey) return;
      try {
        window.localStorage.setItem(storageKey, String(v));
      } catch {
        /* private mode: memory only */
      }
      collapsedListeners.forEach((l) => l());
    },
    [storageKey],
  );
  return [stored ?? memory, set];
}

type FrameCtx = {
  variant: SidebarVariant;
  breakpoint: SidebarBreakpoint;
  scroll: SidebarInsetScroll;
  /** The frame renders the sidebar itself (`sidebar` prop) and owns collapse and drawer state. */
  managed: boolean;
  collapsed: boolean;
  isDesktop: boolean;
  drawerOpen: boolean;
  toggle: () => void;
  closeDrawer: () => void;
};
const noop = () => {};
const SidebarFrameContext = createContext<FrameCtx>({
  variant: 'default',
  breakpoint: 'lg',
  scroll: 'panel',
  managed: false,
  collapsed: false,
  isDesktop: true,
  drawerOpen: false,
  toggle: noop,
  closeDrawer: noop,
});
/** Set around each copy of the frame's `sidebar`: the desktop one, and the one in the phone drawer. */
const SidebarSlotContext = createContext<{ inDrawer: boolean } | null>(null);
const DESKTOP_SLOT = { inDrawer: false };
const DRAWER_SLOT = { inDrawer: true };

export interface SidebarFrameProps extends HTMLAttributes<HTMLDivElement> {
  /** `inset`: the content is a rounded panel floating on the sidebar's background. `default`: flush, a border between. */
  variant?: SidebarVariant;
  /** From this breakpoint up the sidebar shows (and the inset panel, for `inset`); below it the sidebar is a drawer
   *  opened by SidebarTrigger and the content is flush. Default `lg`. */
  breakpoint?: SidebarBreakpoint;
  /**
   * Inset only, from the breakpoint up. `panel` (default): the panel is exactly the viewport minus the gaps and
   * scrolls itself, so its rounded corners always show and sticky children stick inside it. `document`: the window
   * scrolls and the panel grows with its content (its top corners scroll away).
   */
  scroll?: SidebarInsetScroll;
  /**
   * The sidebar (usually a `Sidebar`). Given this, the frame places it in a sticky full-height column from the
   * breakpoint up and in a left drawer below it, and owns its state: collapsed to the icon rail (SidebarTrigger toggles
   * it; a `Sidebar` inside follows it on its own) and the drawer (opened by SidebarTrigger, closed by choosing an item).
   * Without it, put the sidebar in `children` yourself and manage its state.
   */
  sidebar?: ReactNode;
  /** localStorage key that remembers the collapse choice on this device. Without it the choice lasts for the page view. */
  storageKey?: string;
  /** Until a choice is made, start collapsed below this breakpoint (default `xl`; `false` = start expanded). */
  autoCollapseBelow?: SidebarBreakpoint | false;
  /** Accessible title of the phone drawer (default "เมนูหลัก" / "Main navigation"). */
  drawerTitle?: string;
  /** Accessible description of the phone drawer. */
  drawerDescription?: string;
}

/**
 * The app frame: the sidebar, and SidebarInset (the content) with SidebarInsetHeader at its top. Sets three variables
 * for pages that lock their height to the visible area:
 * `--wds-sidebar-inset-height`: the content area's height (100dvh while flush, the panel's inner height when inset);
 * `--wds-sidebar-inset-header-height`: SidebarInsetHeader's height, e.g.
 * `h-[calc(var(--wds-sidebar-inset-height)-var(--wds-sidebar-inset-header-height))]` and
 * `top-(--wds-sidebar-inset-header-height)` for a sticky side panel under the header;
 * `--wds-sidebar-inset-gap`: the gap around the panel (0 while flush).
 * With `scroll="panel"` a scroll listener belongs on the panel (`[data-slot="sidebar-inset"]`) from the breakpoint up,
 * and on the window below it.
 */
export function SidebarFrame({
  variant = 'default',
  breakpoint = 'lg',
  scroll = 'panel',
  sidebar,
  storageKey,
  autoCollapseBelow = 'xl',
  drawerTitle,
  drawerDescription,
  className,
  children,
  ...props
}: SidebarFrameProps) {
  const { t } = useWdsI18n();
  const managed = sidebar !== undefined;
  const isDesktop = useMediaQuery(QUERY[breakpoint].from);
  const isNarrow = useMediaQuery(QUERY[autoCollapseBelow || 'xl'].below);
  const [preference, setPreference] = useCollapsedPreference(storageKey);
  const collapsed = preference ?? (autoCollapseBelow !== false && isNarrow);
  const [drawer, setDrawer] = useState(false);
  // Reset drawer state when widening past the breakpoint so narrowing back later doesn't reopen it unexpectedly.
  useEffect(() => {
    if (isDesktop) setDrawer(false);
  }, [isDesktop]);
  const drawerOpen = drawer && !isDesktop;
  const toggle = useCallback(
    () => (isDesktop ? setPreference(!collapsed) : setDrawer(true)),
    [isDesktop, setPreference, collapsed],
  );
  const closeDrawer = useCallback(() => setDrawer(false), []);
  // Cmd/Ctrl+B toggles the sidebar, except while typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() !== 'b' ||
        !(e.metaKey || e.ctrlKey) ||
        e.altKey ||
        e.shiftKey ||
        e.defaultPrevented
      )
        return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      toggle();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [toggle]);
  const ctx: FrameCtx = useMemo(
    () => ({
      variant,
      breakpoint,
      scroll,
      managed,
      collapsed,
      isDesktop,
      drawerOpen,
      toggle,
      closeDrawer,
    }),
    [variant, breakpoint, scroll, managed, collapsed, isDesktop, drawerOpen, toggle, closeDrawer],
  );
  return (
    <div
      data-slot="sidebar-frame"
      data-variant={variant}
      data-scroll={variant === 'inset' ? scroll : undefined}
      className={cn(
        'flex min-h-svh bg-background-canvas [--wds-sidebar-inset-gap:0px] [--wds-sidebar-inset-height:100dvh] [--wds-sidebar-inset-header-height:calc(var(--wds-size-control-lg)_+_2*var(--wds-space-inset-sm))]',
        variant === 'inset' && INSET[breakpoint].frame,
        className,
      )}
      {...props}
    >
      <SidebarFrameContext value={ctx}>
        {managed && (
          <div
            data-slot="sidebar-frame-rail"
            className={cn('sticky top-0 z-sticky h-svh shrink-0', QUERY[breakpoint].show)}
          >
            <SidebarSlotContext value={DESKTOP_SLOT}>{sidebar}</SidebarSlotContext>
          </div>
        )}
        {children}
        {managed && (
          <Drawer open={drawerOpen} onOpenChange={setDrawer}>
            <DrawerContent
              side="left"
              className="p-0"
              {...(drawerDescription ? {} : { 'aria-describedby': undefined })}
            >
              <DialogTitle className="sr-only">{drawerTitle ?? t.mainNavigation}</DialogTitle>
              {drawerDescription && (
                <DialogDescription className="sr-only">{drawerDescription}</DialogDescription>
              )}
              <SidebarSlotContext value={DRAWER_SLOT}>{sidebar}</SidebarSlotContext>
            </DrawerContent>
          </Drawer>
        )}
      </SidebarFrameContext>
    </div>
  );
}

/**
 * State of the SidebarFrame around a component, for custom parts of a frame-managed sidebar (a profile footer that
 * shrinks in the rail, for example). `collapsed` is false in the drawer.
 */
export function useSidebarFrame() {
  const f = use(SidebarFrameContext);
  const slot = use(SidebarSlotContext);
  const inDrawer = !!slot?.inDrawer;
  return {
    collapsed: inDrawer ? false : f.collapsed,
    inDrawer,
    isDesktop: f.isDesktop,
    drawerOpen: f.drawerOpen,
    toggle: f.toggle,
    closeDrawer: f.closeDrawer,
  };
}

export type SidebarInsetProps = HTMLAttributes<HTMLDivElement>;

/** The content column beside the Sidebar in a SidebarFrame: a rounded panel when the frame is `inset`. */
export function SidebarInset({ className, ...props }: SidebarInsetProps) {
  const { variant, breakpoint, scroll } = use(SidebarFrameContext);
  const inset = variant === 'inset' ? INSET[breakpoint] : undefined;
  return (
    <div
      data-slot="sidebar-inset"
      className={cn(
        'relative flex min-w-0 flex-1 flex-col bg-background-canvas',
        inset?.panel,
        inset && (scroll === 'panel' ? inset.panelScroll : inset.documentScroll),
        className,
      )}
      {...props}
    />
  );
}

export interface SidebarTriggerProps {
  /** Overrides the automatic name (expand / collapse the sidebar, or open the menu below the breakpoint). */
  label?: string;
  className?: string;
  /** One icon for every state (overrides `iconOpen` and `iconClosed`). */
  icon?: ReactNode;
  /** Icon while the sidebar is shown (expanded, or the drawer open). Default: panel-left-close. */
  iconOpen?: ReactNode;
  /** Icon while the sidebar is hidden (collapsed rail, or the drawer closed). Default: panel-left-open. */
  iconClosed?: ReactNode;
}

/**
 * The button of a frame-managed sidebar: collapses or expands it from the breakpoint up, opens the drawer below.
 * Its icon follows the state (panel-left-close while the sidebar is shown, panel-left-open while it is hidden).
 */
export function SidebarTrigger({
  label,
  className,
  icon,
  iconOpen,
  iconClosed,
}: SidebarTriggerProps) {
  const { t } = useWdsI18n();
  const f = use(SidebarFrameContext);
  const shown = f.isDesktop ? !f.collapsed : f.drawerOpen;
  return (
    <IconButton
      data-slot="sidebar-trigger"
      label={
        label ?? (f.isDesktop ? (f.collapsed ? t.expandSidebar : t.collapseSidebar) : t.openMenu)
      }
      icon={
        icon ??
        (shown ? (iconOpen ?? <PanelLeftCloseIcon />) : (iconClosed ?? <PanelLeftOpenIcon />))
      }
      variant="ghost"
      aria-expanded={shown}
      onClick={f.toggle}
      className={className}
    />
  );
}

export interface SidebarInsetHeaderProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** The view's title, after the trigger. */
  title?: ReactNode;
  /** Element for the title (default `h1`; use `p` when the page draws its own h1). */
  titleAs?: 'h1' | 'h2' | 'p' | 'div';
  /** Show SidebarTrigger first (default: when the frame manages the sidebar). */
  trigger?: boolean;
  /** Start side, after the trigger and before the title: a Breadcrumb, for example. Give it `min-w-0` to let it shrink. */
  leading?: ReactNode;
  /** Draw the line under the header (default true). `false` removes it, e.g. on a phone where the page has its own heading. */
  divider?: boolean;
  /** End side, after `children`: the last actions (a theme toggle, an account menu). */
  trailing?: ReactNode;
}

/**
 * The top of the content panel, not a full-width top bar: sticky, the panel's own background, a divider under it,
 * SidebarTrigger and the title on the start side and `children` (search, actions) pushed to the end. Its height is
 * `--wds-sidebar-inset-header-height`.
 */
export function SidebarInsetHeader({
  title,
  titleAs: Title = 'h1',
  trigger,
  leading,
  trailing,
  divider = true,
  className,
  children,
  ...props
}: SidebarInsetHeaderProps) {
  const f = use(SidebarFrameContext);
  return (
    <header
      data-slot="sidebar-inset-header"
      className={cn(
        'sticky top-0 z-sticky flex h-(--wds-sidebar-inset-header-height) shrink-0 items-center gap-inline-sm bg-background-canvas px-inset-sm md:px-inset-md',
        divider && 'border-b border-border-subtle',
        className,
      )}
      {...props}
    >
      {(trigger ?? f.managed) && <SidebarTrigger />}
      {leading}
      {title != null && (
        <Title className="m-0 min-w-0 truncate text-heading-sm text-text-primary">{title}</Title>
      )}
      {/* Actions: end-aligned in the remaining width; a child with flex-1 (a search field) takes that width. */}
      <div className="flex min-w-0 flex-1 items-center justify-end gap-inline-sm">{children}</div>
      {trailing}
    </header>
  );
}

type Ctx = { collapsed: boolean; collapseBelow?: SidebarBreakpoint; linkAs?: LinkComponent };
const SidebarContext = createContext<Ctx>({ collapsed: false });

export interface SidebarProps {
  /** Accessible name of the landmark (default "เมนูหลัก" / "Main navigation"). */
  label?: string;
  header?: ReactNode;
  /** The view's primary action (e.g. a "New" button) between the header and the items. Hidden in the rail. */
  action?: ReactNode;
  footer?: ReactNode;
  /** Show the built-in collapse toggle at the bottom (default true; false when the sidebar is a SidebarFrame's
   *  `sidebar`, whose SidebarTrigger does the job). */
  collapsible?: boolean;
  /** Controlled collapse. In a SidebarFrame's `sidebar` it follows the frame unless you pass this. */
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Show the icon rail below this breakpoint and the full sidebar from it up (CSS only). Use with collapsible={false}. */
  collapseBelow?: SidebarBreakpoint;
  linkAs?: LinkComponent;
  className?: string;
  children: ReactNode;
}

export function Sidebar({
  label,
  header,
  action,
  footer,
  collapsible,
  collapsed: controlled,
  defaultCollapsed = false,
  onCollapsedChange,
  collapseBelow,
  linkAs,
  className,
  children,
}: SidebarProps) {
  const { t } = useWdsI18n();
  const frame = use(SidebarFrameContext);
  const slot = use(SidebarSlotContext);
  // Placed by a SidebarFrame (`sidebar` prop): the frame owns the collapse state; in its drawer the sidebar is full width.
  const framed = frame.managed && slot !== null;
  const inDrawer = !!slot?.inDrawer;
  const [inner, setInner] = useState(defaultCollapsed);
  const collapsed = inDrawer ? false : (controlled ?? (framed ? frame.collapsed : inner));
  const setCollapsed = (v: boolean) => {
    if (controlled === undefined) setInner(v);
    onCollapsedChange?.(v);
  };
  const showToggle = (collapsible ?? !framed) && !inDrawer;
  const r = collapseBelow && !collapsed && !inDrawer ? RESPONSIVE[collapseBelow] : undefined;
  // In an inset frame the sidebar sits on the frame's background: no border, no fill of its own.
  const inset = frame.variant === 'inset' && !inDrawer;
  const activeCollapseBelow = r ? collapseBelow : undefined;
  const sidebarCtx = useMemo<Ctx>(
    () => ({ collapsed, collapseBelow: activeCollapseBelow, linkAs }),
    [collapsed, activeCollapseBelow, linkAs],
  );

  return (
    // A plain wrapper: the inner <nav aria-label> is the landmark (an <aside> would add a second,
    // unnamed "complementary" landmark, which is wrong for navigation).
    <div
      data-slot="sidebar"
      data-collapsed={collapsed}
      data-collapse-below={collapseBelow}
      data-variant={inset ? 'inset' : undefined}
      // Widths: expanded = nav.sidebar-width token, collapsed = icon button + padding
      // (also exposed as --wds-nav-sidebar-rail-width so the page can offset its content).
      className={cn(
        'flex h-full shrink-0 flex-col gap-stack-sm border-e border-nav-border bg-nav-background p-inset-sm transition-[width] duration-moderate ease-standard',
        collapsed || r ? 'w-(--wds-nav-sidebar-rail-width)' : 'w-(--wds-nav-sidebar-width)',
        r?.width,
        inset && 'border-e-0 bg-transparent',
        inDrawer && 'w-full border-e-0',
        className,
      )}
    >
      <SidebarContext value={sidebarCtx}>
        {header && (
          <div
            className={cn(
              'flex min-h-control-lg items-center gap-inline-sm px-inline-xs text-heading-sm text-text-primary',
              collapsed && 'justify-center',
              r?.centerRail,
            )}
          >
            {header}
          </div>
        )}
        {action && !collapsed && <div className={cn('flex flex-col', r?.hideRail)}>{action}</div>}
        <nav
          aria-label={label ?? t.mainNavigation}
          className="relative flex min-h-0 flex-1 flex-col gap-(--wds-nav-sidebar-group-gap) overflow-y-auto"
        >
          {children}
        </nav>
        {footer}
      </SidebarContext>
      {showToggle && (
        <IconButton
          label={collapsed ? t.expandSidebar : t.collapseSidebar}
          icon={collapsed ? <ChevronRightIcon /> : <ChevronLeftIcon />}
          aria-expanded={!collapsed}
          tooltip={false}
          onClick={() => setCollapsed(!collapsed)}
          className={cn(collapsed ? 'self-center' : 'self-end', r?.hideRail)}
        />
      )}
    </div>
  );
}

export type SidebarBrandProps = {
  /** Product name. Visually hidden in the rail, still read by screen readers. */
  name: string;
} & (
  | {
      /** The product's icon (from @rkn/icons), drawn on a primary tile. */
      icon: ReactNode;
      logo?: never;
    }
  | {
      /**
       * The product's own logo artwork (an `<img>`, or a light and a dark `<img>` toggled with `dark:`), shown
       * as is, without the tile, in the same square and fitted inside it. Decorative: `name` is the label.
       */
      logo: ReactNode;
      icon?: never;
    }
);

/** The product mark for `header`: the product's logo (or its icon on a tile) and name, in the same place and size in
 *  every workspace product (Workspace, apps). */
export function SidebarBrand({ icon, logo, name }: SidebarBrandProps) {
  const { collapsed, collapseBelow } = use(SidebarContext);
  const r = collapseBelow ? RESPONSIVE[collapseBelow] : undefined;
  return (
    <span data-slot="sidebar-brand" className="inline-flex min-w-0 items-center gap-inline-sm">
      {logo != null ? (
        <span
          aria-hidden="true"
          data-slot="sidebar-brand-logo"
          className="inline-flex size-control-sm shrink-0 items-center justify-center [&_img]:max-h-full [&_img]:max-w-full [&_img]:object-contain [&_svg]:max-h-full [&_svg]:max-w-full"
        >
          {logo}
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="inline-flex size-control-sm shrink-0 items-center justify-center rounded-control-sm bg-action-primary-default text-action-primary-foreground [&>svg]:size-icon-sm!"
        >
          {icon}
        </span>
      )}
      <span className={cn('min-w-0 truncate', collapsed && 'sr-only', r?.srOnlyRail)}>{name}</span>
    </span>
  );
}

export interface SidebarGroupProps {
  label?: string;
  /** Layout only, e.g. `mt-auto` to pin a group (settings) to the bottom. */
  className?: string;
  children: ReactNode;
}

export function SidebarGroup({ label, className, children }: SidebarGroupProps) {
  const { collapsed, collapseBelow } = use(SidebarContext);
  const r = collapseBelow ? RESPONSIVE[collapseBelow] : undefined;
  return (
    <div className={cn('flex flex-col gap-stack-xs', className)}>
      {label && (
        <p
          className={cn(
            'px-inline-md text-label-sm whitespace-nowrap text-text-secondary',
            collapsed && 'sr-only',
            r?.srOnlyRail,
          )}
        >
          {label}
        </p>
      )}
      <ul className="m-0 flex list-none flex-col gap-stack-xs p-0">{children}</ul>
    </div>
  );
}

export interface SidebarItemProps {
  label: string;
  icon: ReactNode;
  /** Destination. Without it the item is a button (opens a panel, starts a mode); pass onClick. */
  href?: string;
  onClick?: (e: MouseEvent<HTMLElement>) => void;
  current?: boolean;
  /** Count or status after the label. In the icon rail it becomes a dot on the icon. */
  badge?: ReactNode;
  /** Unavailable right now (e.g. offline). Stays visible and announced, cannot be activated. */
  disabled?: boolean;
  /** Extra hint (why it is disabled, a shortcut). Shown as the native title. */
  title?: string;
}

export function SidebarItem({
  label,
  href,
  onClick,
  icon,
  current,
  badge,
  disabled,
  title,
}: SidebarItemProps) {
  const { collapsed, collapseBelow, linkAs } = use(SidebarContext);
  const r = collapseBelow ? RESPONSIVE[collapseBelow] : undefined;
  // In a SidebarFrame drawer, choosing an item (a page or a panel) closes the drawer.
  const inDrawer = !!use(SidebarSlotContext)?.inDrawer;
  const { closeDrawer } = use(SidebarFrameContext);
  const className = cn(
    'wds-focus-ring relative flex h-control-lg w-full items-center gap-inline-sm rounded-control-md px-inline-md text-start text-label-lg text-nav-item-foreground transition-colors duration-fast',
    'hover:bg-nav-item-background-hover hover:text-text-primary',
    'aria-[current=page]:bg-nav-item-background-active aria-[current=page]:text-nav-item-foreground-active aria-[current=page]:wds-anim-nav-fill aria-[current=page]:font-medium',
    disabled &&
      'cursor-not-allowed text-text-disabled hover:bg-transparent hover:text-text-disabled',
    collapsed && 'justify-center px-0',
    r?.centerRail,
  );
  const content = (
    <>
      <span
        className={cn(
          'relative inline-flex shrink-0 [&>svg]:size-icon-md!',
          current && 'wds-anim-nav-icon',
        )}
      >
        {icon}
        {badge != null && (collapsed || r) && (
          <span aria-hidden="true" className={cn('wds-nav-dot', r?.hideWide)} />
        )}
      </span>
      <span
        className={cn(
          'min-w-0 flex-1 truncate whitespace-nowrap',
          collapsed && 'sr-only',
          r?.srOnlyRail,
        )}
      >
        {label}
      </span>
      {!collapsed && badge != null && (
        <span className={cn('inline-flex shrink-0', r?.hideRail)}>{badge}</span>
      )}
    </>
  );

  const item =
    href !== undefined ? (
      <NavLink
        as={linkAs}
        href={href}
        aria-current={current ? 'page' : undefined}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        title={title}
        onClick={(e) => {
          if (disabled) {
            e.preventDefault();
            return;
          }
          onClick?.(e);
          if (inDrawer) closeDrawer();
        }}
        className={className}
      >
        {content}
      </NavLink>
    ) : (
      <button
        type="button"
        aria-current={current ? 'page' : undefined}
        disabled={disabled}
        title={title}
        onClick={(e) => {
          onClick?.(e);
          if (inDrawer) closeDrawer();
        }}
        className={className}
      >
        {content}
      </button>
    );

  // Rail: the label is visually hidden, so it also shows as a tooltip (hidden again once the sidebar is wide).
  if (collapsed)
    return (
      <li>
        <Tooltip content={label} side="right">
          {item}
        </Tooltip>
      </li>
    );
  if (r)
    return (
      <li>
        <Tooltip content={label} side="right" className={r.railOnly}>
          {item}
        </Tooltip>
      </li>
    );
  return <li>{item}</li>;
}
