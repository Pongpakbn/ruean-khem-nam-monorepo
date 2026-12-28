'use client';
import { Dialog as D } from 'radix-ui';
// Modal + Drawer — contracts: docs/architecture/05 §Modal, §Drawer. Both on Radix Dialog:
// focus trap, focus returns to the trigger, Esc closes, background inert, scroll locked.
// Shared dialog.* component tokens keep them visually identical (radius, padding, scrim, elevation).
import { type ComponentProps, createContext, type ReactNode, use, useRef, useState } from 'react';
import { useWdsI18n } from '../i18n/provider.tsx';
import { XIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';
import { Button, type ButtonProps } from './button.tsx';
import { IconButton } from './icon-button.tsx';

const surface =
  'flex flex-col gap-(--wds-dialog-gap) bg-(--wds-dialog-surface) p-(--wds-dialog-padding) text-text-primary shadow-(--wds-dialog-elevation) outline-none';

function CloseButton({
  onBeforeClose,
}: {
  onBeforeClose?: (e: { preventDefault(): void }) => void;
}) {
  const { t } = useWdsI18n();
  return (
    <D.Close asChild>
      <IconButton
        label={t.close}
        icon={<XIcon />}
        size="sm"
        tooltip={false}
        onClick={onBeforeClose}
        className="absolute end-inset-md top-inset-md"
      />
    </D.Close>
  );
}

/** Unsaved-changes guard shared by Modal and Drawer: while `dirty`, Esc, an outside click and the built-in close button ask first. */
interface DiscardGuardProps {
  /** The content holds unsaved changes: closing with Esc, an outside click or the close button asks before discarding. */
  dirty?: boolean;
  /** Called after the user confirms discarding, just before the dialog closes. */
  onDiscard?: () => void;
}

/** What a dialog's own buttons call to close it the same way the corner close button does: asks first while `dirty`. */
const CloseRequestContext = createContext<(() => void) | null>(null);

function useDiscardGuard({ dirty, onDiscard }: DiscardGuardProps) {
  const { t } = useWdsI18n();
  const [asking, setAsking] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const intercept = (e: { preventDefault(): void }) => {
    if (!dirty) return;
    e.preventDefault();
    setAsking(true);
  };
  const requestClose = () => {
    if (dirty) setAsking(true);
    else closeRef.current?.click();
  };
  const node: ReactNode = (
    <>
      <D.Close ref={closeRef} hidden tabIndex={-1} aria-hidden="true" />
      {dirty && (
        <D.Root open={asking} onOpenChange={setAsking}>
          <D.Portal>
            <D.Overlay className="wds-anim-fade fixed inset-0 z-modal grid place-items-center bg-(--wds-dialog-scrim) p-layout-gutter">
              <D.Content
                data-slot="discard-confirm"
                role="alertdialog"
                aria-describedby="wds-discard-description"
                onEscapeKeyDown={(e) => e.stopPropagation()}
                onInteractOutside={(e) => e.preventDefault()}
                className={cn(
                  'wds-anim-pop relative z-modal w-full rounded-(--wds-dialog-radius) max-w-(--wds-dialog-max-width-sm)',
                  surface,
                )}
              >
                <DialogHeader>
                  <DialogTitle>{t.discardTitle}</DialogTitle>
                  <DialogDescription id="wds-discard-description">
                    {t.discardDescription}
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="secondary" onClick={() => setAsking(false)}>
                    {t.keepEditing}
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => {
                      setAsking(false);
                      onDiscard?.();
                      closeRef.current?.click();
                    }}
                  >
                    {t.discardChanges}
                  </Button>
                </DialogFooter>
              </D.Content>
            </D.Overlay>
          </D.Portal>
        </D.Root>
      )}
    </>
  );
  return { intercept, node, requestClose };
}

// ── Modal ────────────────────────────────────────────────────────────────────

export const Modal = D.Root;
export const ModalTrigger = D.Trigger;
export const ModalClose = D.Close;

export interface ModalContentProps extends ComponentProps<typeof D.Content>, DiscardGuardProps {
  size?: 'sm' | 'md' | 'lg' | 'fullscreen';
  /** false = Esc and outside clicks don't close it (use for confirmations); role becomes alertdialog. */
  dismissible?: boolean;
  hideCloseButton?: boolean;
}

const modalSize = {
  sm: 'max-w-(--wds-dialog-max-width-sm)',
  md: 'max-w-(--wds-dialog-max-width-md)',
  lg: 'max-w-(--wds-dialog-max-width-lg)',
  fullscreen: 'h-full max-w-none rounded-none',
} as const;

export function ModalContent({
  size = 'md',
  dismissible = true,
  hideCloseButton,
  dirty,
  onDiscard,
  className,
  children,
  onEscapeKeyDown,
  onInteractOutside,
  ...props
}: ModalContentProps) {
  const guard = useDiscardGuard({ dirty, onDiscard });
  return (
    <D.Portal>
      {/* The scrim is also the scroll container, so tall dialogs scroll on small screens. It holds the dialog, so it sits on
          the modal layer, not the overlay layer: the content's own z-index only counts inside this stacking context, and at
          z-overlay a Modal opened from a Drawer (whose content is on z-modal) would open behind the Drawer. */}
      <D.Overlay
        className={cn(
          'wds-anim-fade fixed inset-0 z-modal grid place-items-center overflow-y-auto bg-(--wds-dialog-scrim)',
          size === 'fullscreen' ? 'p-0' : 'p-layout-gutter',
        )}
      >
        <D.Content
          data-slot="modal"
          role={dismissible ? 'dialog' : 'alertdialog'}
          onEscapeKeyDown={(e) => {
            if (!dismissible) e.preventDefault();
            else guard.intercept(e);
            onEscapeKeyDown?.(e);
          }}
          onInteractOutside={(e) => {
            if (!dismissible) e.preventDefault();
            else guard.intercept(e);
            onInteractOutside?.(e);
          }}
          className={cn(
            'wds-anim-pop relative z-modal w-full rounded-(--wds-dialog-radius)',
            size !== 'fullscreen' && 'max-h-(--wds-dialog-max-height)',
            surface,
            modalSize[size],
            className,
          )}
          {...props}
        >
          <CloseRequestContext value={guard.requestClose}>{children}</CloseRequestContext>
          {!hideCloseButton && dismissible && <CloseButton onBeforeClose={guard.intercept} />}
          {guard.node}
        </D.Content>
      </D.Overlay>
    </D.Portal>
  );
}

// ── Drawer ───────────────────────────────────────────────────────────────────

export const Drawer = D.Root;
export const DrawerTrigger = D.Trigger;
export const DrawerClose = D.Close;

export interface DrawerContentProps extends ComponentProps<typeof D.Content>, DiscardGuardProps {
  /** bottom = mobile bottom sheet (drag handle is visual only; the close button is always present unless hidden). */
  side?: 'right' | 'left' | 'bottom' | 'top';
  /** Width of a left/right drawer: sm 400px (default), md 560px, lg 768px. Ignored for top/bottom sheets. */
  size?: 'sm' | 'md' | 'lg';
  hideCloseButton?: boolean;
}

// Edges are set with individual top/bottom/start/end (not inset-y/inset-x) so a consumer className such as `top-auto bottom-4`
// merges cleanly in cn() — tailwind-merge doesn't treat `top-*` as overriding an earlier `inset-y-*`.
const drawerSide = {
  right:
    'wds-anim-slide-right rtl:wds-anim-slide-left top-0 bottom-0 end-0 h-full w-full rounded-s-(--wds-dialog-radius)',
  left: 'wds-anim-slide-left rtl:wds-anim-slide-right top-0 bottom-0 start-0 h-full w-full rounded-e-(--wds-dialog-radius)',
  bottom:
    'wds-anim-slide-bottom start-0 end-0 bottom-0 max-h-[85dvh] rounded-t-(--wds-dialog-radius) pb-[calc(var(--wds-dialog-padding)+env(safe-area-inset-bottom))]',
  top: 'wds-anim-slide-top start-0 end-0 top-0 max-h-[85dvh] rounded-b-(--wds-dialog-radius)',
} as const;

const drawerWidth = {
  sm: 'max-w-(--wds-dialog-drawer-size-sm)',
  md: 'max-w-(--wds-dialog-drawer-size-md)',
  lg: 'max-w-(--wds-dialog-drawer-size-lg)',
} as const;

export function DrawerContent({
  side = 'right',
  size = 'sm',
  hideCloseButton,
  dirty,
  onDiscard,
  className,
  children,
  onEscapeKeyDown,
  onInteractOutside,
  ...props
}: DrawerContentProps) {
  const guard = useDiscardGuard({ dirty, onDiscard });
  return (
    <D.Portal>
      <D.Overlay className="wds-anim-fade fixed inset-0 z-overlay bg-(--wds-dialog-scrim)" />
      <D.Content
        data-slot="drawer"
        data-side={side}
        onEscapeKeyDown={(e) => {
          guard.intercept(e);
          onEscapeKeyDown?.(e);
        }}
        onInteractOutside={(e) => {
          guard.intercept(e);
          onInteractOutside?.(e);
        }}
        className={cn(
          'fixed z-modal overflow-y-auto',
          surface,
          (side === 'left' || side === 'right') && drawerWidth[size],
          drawerSide[side],
          className,
        )}
        {...props}
      >
        {side === 'bottom' && (
          <div
            aria-hidden="true"
            className="mx-auto -mt-inset-xs h-(--wds-space-inline-xs) w-control-lg shrink-0 rounded-pill bg-border-default"
          />
        )}
        <CloseRequestContext value={guard.requestClose}>{children}</CloseRequestContext>
        {!hideCloseButton && <CloseButton onBeforeClose={guard.intercept} />}
        {guard.node}
      </D.Content>
    </D.Portal>
  );
}

// ── Shared parts (Modal* and Drawer* are the same components) ───────────────

export function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn('flex flex-col gap-stack-xs pe-inset-xl', className)}
      {...props}
    />
  );
}
export function DialogTitle({ className, ...props }: ComponentProps<typeof D.Title>) {
  return <D.Title className={cn('text-heading-md text-text-primary', className)} {...props} />;
}
export function DialogDescription({ className, ...props }: ComponentProps<typeof D.Description>) {
  return <D.Description className={cn('text-body-sm text-text-secondary', className)} {...props} />;
}
export function DialogBody({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-body"
      className={cn(
        '-m-inset-xs min-h-0 flex-1 overflow-y-auto p-inset-xs text-body-md',
        className,
      )}
      {...props}
    />
  );
}
export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn('mt-auto flex flex-wrap items-center justify-end gap-inline-sm', className)}
      {...props}
    />
  );
}

/**
 * A Cancel (or Close) button for the dialog's own footer. It closes the dialog the way the corner close button does,
 * so while the content is `dirty` it asks before discarding. Plain `ModalClose` / `DrawerClose` close at once.
 */
export function DialogCancel({
  variant = 'ghost',
  type = 'button',
  onClick,
  ...props
}: ButtonProps) {
  const requestClose = use(CloseRequestContext);
  return (
    <Button
      data-slot="dialog-cancel"
      type={type}
      variant={variant}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) requestClose?.();
      }}
      {...props}
    />
  );
}

/**
 * A form inside a dialog or drawer: the fields scroll, the footer stays put below them. Put it directly inside
 * ModalContent / DrawerContent after the header. The footer is a prop (not a child) because it sits outside the
 * scroll area yet inside the <form>, so its submit button still submits. `disabled` locks every field and button
 * at once (a fieldset wraps both), which is how a form locks itself while saving.
 */
export function DialogForm({
  footer,
  disabled,
  children,
  className,
  ...props
}: Omit<ComponentProps<'form'>, 'children'> & {
  footer: ReactNode;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <form
      data-slot="dialog-form"
      className={cn('flex min-h-0 flex-1 flex-col gap-(--wds-dialog-gap)', className)}
      {...props}
    >
      {/* display: contents: a fieldset does not pass its own height to a flex child inside it, so the
          scroll area would grow to its full content and push the footer out of the dialog. */}
      <fieldset disabled={disabled} className="contents">
        <DialogBody className="flex flex-col gap-(--wds-dialog-gap) overscroll-contain">
          {children}
        </DialogBody>
        {footer}
      </fieldset>
    </form>
  );
}

export const ModalHeader = DialogHeader;
export const ModalTitle = DialogTitle;
export const ModalDescription = DialogDescription;
export const ModalBody = DialogBody;
export const ModalFooter = DialogFooter;
export const ModalForm = DialogForm;
export const DrawerForm = DialogForm;
export const ModalCancel = DialogCancel;
export const DrawerCancel = DialogCancel;
export const DrawerHeader = DialogHeader;
export const DrawerTitle = DialogTitle;
export const DrawerDescription = DialogDescription;
export const DrawerBody = DialogBody;
export const DrawerFooter = DialogFooter;
