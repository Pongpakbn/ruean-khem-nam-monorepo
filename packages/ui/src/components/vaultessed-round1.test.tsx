import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '../test/axe.ts';
import { Checkbox } from './checkbox.tsx';
import { DataTableToolbar } from './data-table-toolbar.tsx';
import {
  Drawer,
  DrawerCancel,
  DrawerContent,
  DrawerFooter,
  DrawerTitle,
  Modal,
  ModalCancel,
  ModalContent,
  ModalTitle,
} from './dialog.tsx';

describe('Checkbox labelHidden', () => {
  it('keeps the name for assistive tech without drawing the label', async () => {
    const onChange = vi.fn();
    const { container } = render(
      <Checkbox label="เลือกแถวที่ 1" labelHidden onCheckedChange={onChange} />,
    );
    const box = screen.getByRole('checkbox', { name: 'เลือกแถวที่ 1' });
    expect(container.querySelector('label')).toHaveClass('sr-only');
    await userEvent.click(box);
    expect(onChange).toHaveBeenCalledWith(true);
    await expectNoAxeViolations(container);
  });
  it('is unchanged without it: the label is drawn', () => {
    const { container } = render(<Checkbox label="ยอมรับ" />);
    expect(container.querySelector('label')).not.toHaveClass('sr-only');
  });
});

describe('DataTableToolbar active filters and folding', () => {
  const opts = [
    { value: 'all', label: 'ทั้งหมด' },
    { value: 'paid', label: 'จ่ายแล้ว' },
  ];
  const filters = [
    { id: 'status', label: 'สถานะ', value: 'paid', onChange: () => {}, options: opts },
  ];

  it('lists active filters as removable tags and clears them all', async () => {
    const onRemove = vi.fn();
    const onReset = vi.fn();
    render(
      <DataTableToolbar
        filters={filters}
        activeFilters={[{ id: 'status', label: 'สถานะ: จ่ายแล้ว', onRemove }]}
        onResetFilters={onReset}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /สถานะ: จ่ายแล้ว/ }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'ล้างตัวกรองทั้งหมด' }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('shows no tag list without active filters', () => {
    const { container } = render(<DataTableToolbar filters={filters} onResetFilters={() => {}} />);
    expect(container.querySelector('[data-slot="data-table-toolbar-active"]')).toBeNull();
  });

  it('foldFilters: a Filters button with the active count opens and closes the dropdowns', async () => {
    const { container } = render(
      <DataTableToolbar
        filters={filters}
        foldFilters
        activeFilters={[
          { id: 'a', label: 'A', onRemove: () => {} },
          { id: 'b', label: 'B', onRemove: () => {} },
        ]}
      />,
    );
    const toggle = screen.getByRole('button', { name: /ตัวกรอง/ });
    expect(toggle).toHaveTextContent('(2)');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const panel = container.querySelector('[data-slot="data-table-toolbar-filters"]')!;
    expect(panel).toHaveClass('hidden');
    expect(panel).toHaveClass('sm:contents');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(panel).not.toHaveClass('hidden');
    expect(toggle).toHaveAttribute('aria-controls', panel.id);
  });

  it('without foldFilters there is no Filters button', () => {
    render(<DataTableToolbar filters={filters} />);
    expect(screen.queryByRole('button', { name: /ตัวกรอง/ })).toBeNull();
  });

  it('has no axe violations with tags and the fold button', async () => {
    const { container } = render(
      <DataTableToolbar
        search={{ value: '', onChange: () => {}, label: 'ค้นหา' }}
        filters={filters}
        foldFilters
        activeFilters={[{ id: 'a', label: 'สถานะ: จ่ายแล้ว', onRemove: () => {} }]}
        onResetFilters={() => {}}
      />,
    );
    await expectNoAxeViolations(container);
  });
});

describe('dialog Cancel buttons respect the discard guard', () => {
  const ModalApp = ({ dirty, onDiscard }: { dirty: boolean; onDiscard?: () => void }) => {
    const [open, setOpen] = React.useState(true);
    return (
      <Modal open={open} onOpenChange={setOpen}>
        <ModalContent dirty={dirty} onDiscard={onDiscard} aria-describedby={undefined}>
          <ModalTitle>แก้ไข</ModalTitle>
          <ModalCancel>ยกเลิก</ModalCancel>
        </ModalContent>
      </Modal>
    );
  };
  const DrawerApp = ({ dirty }: { dirty: boolean }) => {
    const [open, setOpen] = React.useState(true);
    return (
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent dirty={dirty} aria-describedby={undefined}>
          <DrawerTitle>แก้ไข</DrawerTitle>
          <DrawerFooter>
            <DrawerCancel>ยกเลิก</DrawerCancel>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  };

  it('clean: Cancel closes at once', async () => {
    render(<ModalApp dirty={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'ยกเลิก' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('dirty: Cancel asks first; keep editing leaves it open, discard calls onDiscard and closes', async () => {
    const onDiscard = vi.fn();
    render(<ModalApp dirty onDiscard={onDiscard} />);
    await userEvent.click(screen.getByRole('button', { name: 'ยกเลิก' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'ทิ้งการเปลี่ยนแปลงที่ยังไม่บันทึก?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'แก้ไขต่อ' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('dialog', { name: 'แก้ไข' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ยกเลิก' }));
    await userEvent.click(await screen.findByRole('button', { name: 'ทิ้งการเปลี่ยนแปลง' }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('works inside a Drawer too', async () => {
    render(<DrawerApp dirty />);
    await userEvent.click(screen.getByRole('button', { name: 'ยกเลิก' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  });
});
