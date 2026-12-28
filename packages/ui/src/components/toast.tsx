'use client';
import { Toast as T } from 'radix-ui';
// Toast — contract: docs/architecture/05 §Toast. Brief, non-blocking feedback about a background action.
//   toast({ tone: 'success', title: 'บันทึกแล้ว' })   — call from anywhere
//   <Toaster />                                      — mount once, inside WdsProvider
// Radix Toast: pauses on hover/focus, F8 jumps to the region, swipe to dismiss. danger is announced
// assertively; everything else politely. Max 3 visible; extra toasts queue.
//
// Design note: the contract sketched an inverse (dark) toast. It uses surface.overlay instead, so the
// tone icons get the same token-lint-guaranteed contrast as everywhere else.
import { type ReactNode, useSyncExternalStore } from 'react';
import { useWdsI18n } from '../i18n/provider.tsx';
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  InfoIcon,
  XIcon,
} from '../icons/index.ts';
import { cn } from '../lib/cn.ts';
import { Button } from './button.tsx';
import { IconButton } from './icon-button.tsx';

export type ToastTone = 'neutral' | 'success' | 'info' | 'warning' | 'danger';

export interface ToastOptions {
  tone?: ToastTone;
  title: ReactNode;
  description?: ReactNode;
  /** One action, e.g. Undo. It must also be possible elsewhere: toasts disappear. */
  action?: { label: string; onClick: () => void; altText?: string };
  /** ms. Default 5000, 10000 with an action, persistent for danger with an action. */
  duration?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
  open: boolean;
}

// ── Tiny external store (no context needed; toast() works from any module) ───────────────
let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const dismissTimers = new Map<number, ReturnType<typeof setTimeout>>();
const EMPTY: ToastItem[] = [];
const notify = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function toast(options: ToastOptions) {
  const id = nextId++;
  items = [...items, { ...options, id, open: true }];
  notify();
  return { id, dismiss: () => dismissToast(id) };
}

export function dismissToast(id?: number) {
  const targets = id === undefined ? items.map((i) => i.id) : [id];
  items = items.map((i) => (id === undefined || i.id === id ? { ...i, open: false } : i));
  notify();
  // Remove each dismissed toast after its own exit animation (motion.duration.fast), without cutting off other toasts.
  for (const targetId of targets) {
    const prev = dismissTimers.get(targetId);
    if (prev) clearTimeout(prev);
    const timer = setTimeout(() => {
      dismissTimers.delete(targetId);
      items = items.filter((i) => i.id !== targetId);
      notify();
    }, 200);
    dismissTimers.set(targetId, timer);
  }
}

/** The start edge in the tone's icon colour, so a result is noticed at a glance (paired with the icon, not alone). */
const toneStripe: Record<ToastTone, string> = {
  neutral: 'border-s-border-default',
  success: 'border-s-feedback-success-icon',
  info: 'border-s-feedback-info-icon',
  warning: 'border-s-feedback-warning-icon',
  danger: 'border-s-feedback-danger-icon',
};

const icon: Record<ToastTone, ReactNode> = {
  neutral: null,
  success: <CheckCircleIcon className="text-feedback-success-icon" />,
  info: <InfoIcon className="text-feedback-info-icon" />,
  warning: <AlertTriangleIcon className="text-feedback-warning-icon" />,
  danger: <AlertCircleIcon className="text-feedback-danger-icon" />,
};

export type ToasterPosition = 'top-end' | 'bottom-end' | 'top-center' | 'bottom-center';

const viewportPosition: Record<ToasterPosition, string> = {
  'top-end': 'top-0 end-0',
  'bottom-end': 'bottom-0 end-0',
  'top-center': 'top-0 start-1/2 -translate-x-1/2 rtl:translate-x-1/2',
  'bottom-center': 'bottom-0 start-1/2 -translate-x-1/2 rtl:translate-x-1/2',
};

/**
 * `position` defaults to bottom-end. Products with a bottom navigation on phones usually want top-end (top-center
 * reads better on narrow screens): the viewport is full width below its max width either way.
 */
export function Toaster({
  max = 3,
  position = 'bottom-end',
}: {
  max?: number;
  position?: ToasterPosition;
}) {
  const all = useSyncExternalStore(
    subscribe,
    () => items,
    () => EMPTY,
  );
  const { t } = useWdsI18n();
  const swipe = position.endsWith('center')
    ? position.startsWith('top')
      ? 'up'
      : 'down'
    : 'right';
  return (
    <T.Provider label={t.notifications} swipeDirection={swipe}>
      {all.slice(0, max).map((item) => (
        <ToastView
          key={item.id}
          item={item}
          dismissLabel={t.dismiss}
          vertical={swipe === 'up' || swipe === 'down'}
        />
      ))}
      <T.Viewport
        data-position={position}
        label={`${t.notifications} ({hotkey})`}
        className={cn(
          'fixed z-toast m-0 flex w-full max-w-(--wds-size-dialog-sm) list-none flex-col gap-stack-sm p-layout-gutter outline-none',
          viewportPosition[position],
        )}
      />
    </T.Provider>
  );
}

function ToastView({
  item,
  dismissLabel,
  vertical,
}: {
  item: ToastItem;
  dismissLabel: string;
  vertical: boolean;
}) {
  const tone = item.tone ?? 'neutral';
  const duration = item.duration ?? (item.action ? (tone === 'danger' ? Infinity : 10000) : 5000);
  return (
    <T.Root
      open={item.open}
      onOpenChange={(open) => {
        if (!open) dismissToast(item.id);
      }}
      duration={duration}
      type={tone === 'danger' ? 'foreground' : 'background'}
      data-tone={tone}
      className={cn(
        'wds-anim-pop relative flex items-start gap-inline-sm rounded-container-sm border border-s-4 border-border-subtle bg-surface-overlay p-inset-md pe-inset-xl text-text-primary shadow-overlay [&>svg]:mt-(--wds-space-inset-xs) [&>svg]:size-icon-md [&>svg]:shrink-0',
        toneStripe[tone],
        vertical
          ? 'data-[swipe=move]:translate-y-(--radix-toast-swipe-move-y) data-[swipe=end]:translate-y-(--radix-toast-swipe-end-y)'
          : 'data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x) data-[swipe=end]:translate-x-(--radix-toast-swipe-end-x)',
      )}
    >
      {icon[tone]}
      <div className="flex min-w-0 flex-1 flex-col gap-stack-xs">
        <T.Title className="text-label-lg">{item.title}</T.Title>
        {item.description && (
          <T.Description className="text-body-md text-text-secondary">
            {item.description}
          </T.Description>
        )}
        {item.action && (
          <div className="pt-inset-xs">
            <T.Action altText={item.action.altText ?? item.action.label} asChild>
              <Button size="sm" variant="secondary" onClick={item.action.onClick}>
                {item.action.label}
              </Button>
            </T.Action>
          </div>
        )}
      </div>
      <T.Close asChild>
        <IconButton
          label={dismissLabel}
          icon={<XIcon />}
          size="sm"
          tooltip={false}
          className="absolute end-inset-xs top-inset-xs"
        />
      </T.Close>
    </T.Root>
  );
}
