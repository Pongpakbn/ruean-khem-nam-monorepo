'use client';
// ConfirmDialog — contract: docs/architecture/05 §ConfirmDialog. A yes/no decision in a small alertdialog: title,
// description, Cancel and a confirm button. `onConfirm` may be async: the dialog locks while it runs (no double
// submit, no dismiss), closes when it resolves, and stays open with the error when it rejects so the user can retry.
import { type ReactNode, useRef, useState } from 'react';
import { useWdsI18n } from '../i18n/provider.tsx';
import { Alert } from './alert.tsx';
import { Button } from './button.tsx';
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from './dialog.tsx';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  /** Defaults to the localized "Confirm". */
  confirmLabel?: string;
  /** Defaults to the localized "Cancel". */
  cancelLabel?: string;
  /** Shown on the confirm button while an async `onConfirm` runs. Defaults to the localized "Working…". */
  busyLabel?: string;
  /** `danger` for a destructive confirm (delete, discard). */
  tone?: 'default' | 'danger';
  /** Shown in an Alert when `onConfirm` rejects. Defaults to a localized generic message. */
  errorMessage?: string;
  /** Extra content between the description and the buttons (a count, a checkbox). */
  children?: ReactNode;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  busyLabel,
  tone = 'default',
  errorMessage,
  children,
  onConfirm,
}: ConfirmDialogProps) {
  const { t } = useWdsI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const lock = useRef(false);

  async function handleConfirm() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(false);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      setError(true);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (lock.current) return;
        setError(false);
        onOpenChange(next);
      }}
    >
      <ModalContent size="sm" data-slot="confirm-dialog" hideCloseButton>
        <ModalHeader>
          <ModalTitle>{title}</ModalTitle>
          <ModalDescription>{description}</ModalDescription>
        </ModalHeader>
        {children}
        {error && <Alert role="alert" tone="danger" title={errorMessage ?? t.actionFailed} />}
        <ModalFooter>
          <Button variant="ghost" disabled={busy} onClick={() => onOpenChange(false)}>
            {cancelLabel ?? t.cancel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            loading={busy}
            onClick={handleConfirm}
          >
            {busy ? (busyLabel ?? t.working) : (confirmLabel ?? t.confirm)}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
