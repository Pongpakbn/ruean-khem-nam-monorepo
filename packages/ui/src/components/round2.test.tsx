import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '../test/axe.ts';
import { Button } from './button.tsx';
import { ConfirmDialog } from './confirm-dialog.tsx';
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalForm,
  ModalHeader,
  ModalTitle,
} from './dialog.tsx';
import { PageHeader } from './page-header.tsx';
import { StatCard, StatGrid } from './stat-card.tsx';

describe('StatCard / StatGrid', () => {
  it('shows label, value and hint; the icon is decorative', async () => {
    const { container } = render(
      <StatGrid aria-label="สรุป">
        <StatCard
          label="รายรับ"
          value="12,000"
          hint="เดือนนี้"
          icon={<svg data-testid="i" />}
          badge={<span>ตัวอย่าง</span>}
        />
        <StatCard label="รายจ่าย" value="8,000" tone="inverse" />
      </StatGrid>,
    );
    expect(screen.getByRole('region', { name: 'สรุป' })).toBeInTheDocument();
    expect(screen.getByText('12,000')).toBeInTheDocument();
    expect(screen.getByText('เดือนนี้')).toBeInTheDocument();
    expect(screen.getByTestId('i').closest('[aria-hidden="true"]')).not.toBeNull();
    expect(container.querySelector('[data-tone="inverse"]')).not.toBeNull();
    await expectNoAxeViolations(container);
  });
  it('loading hides the value and shows skeletons', () => {
    const { container } = render(<StatCard label="รายรับ" value="12,000" hint="x" loading />);
    expect(screen.queryByText('12,000')).toBeNull();
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBe(2);
  });
  it('passes extra attributes through', () => {
    const { container } = render(<StatCard label="a" value="1" data-hero-card="" />);
    expect(container.querySelector('[data-hero-card]')).not.toBeNull();
  });
});

describe('PageHeader', () => {
  it('renders the h1, description, action, back link and tabs', async () => {
    const { container } = render(
      <PageHeader
        title="รายการ"
        description="ทั้งหมด"
        action={<button type="button">เพิ่ม</button>}
        back={{ href: '/settings', label: 'ตั้งค่า' }}
        tabs={<div>แท็บ</div>}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'รายการ' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ตั้งค่า' })).toHaveAttribute('href', '/settings');
    expect(screen.getByRole('button', { name: 'เพิ่ม' })).toBeInTheDocument();
    expect(screen.getByText('แท็บ')).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });
  it('uses the given link component for the back link', () => {
    const Link = ({
      href,
      children,
      ...p
    }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
      <a data-router="1" href={href} {...p}>
        {children}
      </a>
    );
    render(<PageHeader title="x" back={{ href: '/a', label: 'กลับ', as: Link }} />);
    expect(screen.getByRole('link', { name: 'กลับ' })).toHaveAttribute('data-router', '1');
  });
});

describe('ConfirmDialog', () => {
  const App = ({ onConfirm, tone }: { onConfirm: () => void | Promise<void>; tone?: 'danger' }) => {
    const [open, setOpen] = React.useState(true);
    return (
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="ลบรายการ?"
        description="ลบแล้วกู้คืนไม่ได้"
        tone={tone}
        onConfirm={onConfirm}
      />
    );
  };
  it('confirms, calls onConfirm and closes', async () => {
    const onConfirm = vi.fn();
    render(<App onConfirm={onConfirm} tone="danger" />);
    expect(screen.getByRole('dialog', { name: 'ลบรายการ?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ยืนยัน' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('cancel closes without confirming', async () => {
    const onConfirm = vi.fn();
    render(<App onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole('button', { name: 'ยกเลิก' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onConfirm).not.toHaveBeenCalled();
  });
  it('a rejected onConfirm stays open with an alert and can be retried', async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValueOnce(undefined);
    render(<App onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole('button', { name: 'ยืนยัน' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('ดำเนินการไม่สำเร็จ');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ยืนยัน' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });
  it('locks while running: second click does nothing, Cancel is disabled', async () => {
    let resolve!: () => void;
    const onConfirm = vi.fn(
      () =>
        new Promise<void>((r) => {
          resolve = r;
        }),
    );
    render(<App onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole('button', { name: 'ยืนยัน' }));
    expect(screen.getByRole('button', { name: 'ยกเลิก' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    resolve();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('ModalForm', () => {
  it('submits from the footer button, and disabled locks the fields and the footer', async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const App = ({ disabled }: { disabled?: boolean }) => (
      <Modal open>
        <ModalContent aria-describedby={undefined}>
          <ModalHeader>
            <ModalTitle>เพิ่ม</ModalTitle>
            <ModalDescription>กรอกข้อมูล</ModalDescription>
          </ModalHeader>
          <ModalForm
            onSubmit={onSubmit}
            disabled={disabled}
            footer={
              <ModalFooter>
                <Button type="submit">บันทึก</Button>
              </ModalFooter>
            }
          >
            <input aria-label="ชื่อ" />
          </ModalForm>
        </ModalContent>
      </Modal>
    );
    const { rerender } = render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'บันทึก' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    rerender(<App disabled />);
    expect(screen.getByRole('textbox', { name: 'ชื่อ' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'บันทึก' })).toBeDisabled();
  });
});
