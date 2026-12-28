import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WdsProvider } from '../i18n/provider.tsx';
import { expectNoAxeViolations } from '../test/axe.ts';
import { Button } from './button.tsx';
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTrigger,
} from './dialog.tsx';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './dropdown-menu.tsx';
import { Field } from './field.tsx';
import { Popover, PopoverContent, PopoverTrigger } from './popover.tsx';
import { Radio, RadioGroup } from './radio-group.tsx';
import { Select } from './select.tsx';
import { Tag } from './tag.tsx';
import { dismissToast, Toaster, toast } from './toast.tsx';

const provinces = [
  { value: 'bkk', label: 'กรุงเทพมหานคร' },
  { value: 'cnx', label: 'เชียงใหม่' },
  { value: 'hkt', label: 'ภูเก็ต', disabled: true },
];

describe('Select', () => {
  it('is a labelled combobox wired to the Field; keyboard opens, moves and selects', async () => {
    const onValueChange = vi.fn();
    render(
      <Field label="จังหวัด" hint="ใช้สำหรับคำนวณค่าส่ง" error="กรุณาเลือกจังหวัด" required>
        <Select options={provinces} onValueChange={onValueChange} />
      </Field>,
    );
    const trigger = screen.getByRole('combobox', { name: /จังหวัด/ });
    expect(trigger).toHaveAttribute('aria-invalid', 'true');
    expect(trigger).toHaveAccessibleDescription('กรุณาเลือกจังหวัด ใช้สำหรับคำนวณค่าส่ง');
    expect(trigger).toHaveTextContent('เลือก…'); // localized placeholder

    trigger.focus();
    await userEvent.keyboard('{Enter}');
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getByRole('option', { name: 'ภูเก็ต' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await userEvent.click(within(listbox).getByRole('option', { name: 'เชียงใหม่' }));
    expect(onValueChange).toHaveBeenCalledWith('cnx');
    expect(trigger).toHaveTextContent('เชียงใหม่');
    expect(trigger).toHaveFocus(); // focus returns to the trigger
  });

  it('native mode renders a real <select> with the same Field wiring', async () => {
    const onValueChange = vi.fn();
    render(
      <Field label="Province">
        <Select native options={provinces} onValueChange={onValueChange} />
      </Field>,
    );
    const select = screen.getByRole('combobox', { name: 'Province' });
    expect(select.tagName).toBe('SELECT');
    await userEvent.selectOptions(select, 'bkk');
    expect(onValueChange).toHaveBeenCalledWith('bkk');
  });

  it('has no axe violations', async () => {
    const { container } = render(
      <div>
        <Field label="จังหวัด">
          <Select options={provinces} />
        </Field>
        <Field label="Native">
          <Select native options={provinces} />
        </Field>
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});

describe('RadioGroup', () => {
  const group = (props = {}) => (
    <RadioGroup legend="วิธีจัดส่ง" defaultValue="std" {...props}>
      <Radio value="std" label="มาตรฐาน" description="3–5 วัน" />
      <Radio value="exp" label="ด่วน" description="1–2 วัน" />
      <Radio value="pick" label="รับที่ร้าน" disabled />
    </RadioGroup>
  );

  it('is a radiogroup named by its legend; arrows move and select, skipping disabled', async () => {
    render(group());
    expect(screen.getByRole('radiogroup', { name: /วิธีจัดส่ง/ })).toBeInTheDocument();
    const std = screen.getByRole('radio', { name: 'มาตรฐาน' });
    expect(std).toHaveAttribute('aria-checked', 'true');
    expect(std).toHaveAccessibleDescription('3–5 วัน');
    await userEvent.tab();
    expect(std).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    const exp = screen.getByRole('radio', { name: 'ด่วน' });
    expect(exp).toHaveFocus();
    // Arrow-selects in real browsers (asserted in the Storybook browser test); jsdom can't reproduce
    // Radix's document-level key tracking, so select explicitly here.
    await userEvent.keyboard(' ');
    expect(exp).toHaveAttribute('aria-checked', 'true');
    await userEvent.keyboard('{ArrowDown}');
    expect(std).toHaveFocus(); // wrapped past the disabled option
  });

  it('links an error and marks the group invalid; card variant still works', () => {
    render(group({ error: 'กรุณาเลือกวิธีจัดส่ง', variant: 'card', required: true }));
    const rg = screen.getByRole('radiogroup');
    expect(rg).toHaveAttribute('aria-invalid', 'true');
    expect(rg).toHaveAccessibleDescription('กรุณาเลือกวิธีจัดส่ง');
    expect(screen.getByText('(จำเป็น)')).toBeInTheDocument();
  });

  it('has no axe violations (both variants)', async () => {
    const { container } = render(
      <div>
        {group()}
        {group({ variant: 'card', legend: 'Card' })}
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});

describe('Tag', () => {
  it('filter chip toggles aria-pressed', async () => {
    const onChange = vi.fn();
    render(<Tag onSelectedChange={onChange}>ออนไลน์</Tag>);
    await userEvent.click(screen.getByRole('button', { name: 'ออนไลน์' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('removable tag has a localized, labelled remove button', async () => {
    const onRemove = vi.fn();
    render(
      <WdsProvider lang="en">
        <Tag onRemove={onRemove}>Design</Tag>
      </WdsProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Remove Design' }));
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it('has no axe violations', async () => {
    const { container } = render(
      <div>
        <Tag selected onSelectedChange={() => {}}>
          A
        </Tag>
        <Tag onRemove={() => {}}>B</Tag>
        <Tag>C</Tag>
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});

function ModalDemo({ dismissible = true }: { dismissible?: boolean }) {
  return (
    <Modal>
      <ModalTrigger asChild>
        <Button>ลบโปรเจกต์</Button>
      </ModalTrigger>
      <ModalContent dismissible={dismissible}>
        <ModalHeader>
          <ModalTitle>ลบโปรเจกต์นี้?</ModalTitle>
          <ModalDescription>การลบไม่สามารถย้อนกลับได้</ModalDescription>
        </ModalHeader>
        <ModalBody>รายการทั้งหมดจะถูกลบ</ModalBody>
        <ModalFooter>
          <Button variant="ghost">ยกเลิก</Button>
          <Button variant="danger">ลบ</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

describe('Modal', () => {
  it('opens a named dialog, traps focus, Esc closes and focus returns to the trigger', async () => {
    render(<ModalDemo />);
    const trigger = screen.getByRole('button', { name: 'ลบโปรเจกต์' });
    await userEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'ลบโปรเจกต์นี้?' });
    expect(dialog).toHaveAccessibleDescription('การลบไม่สามารถย้อนกลับได้');
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(within(dialog).getByRole('button', { name: 'ปิด' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(trigger).toHaveFocus();
  });

  it('dismissible={false} is an alertdialog that Esc does not close and has no close button', async () => {
    render(<ModalDemo dismissible={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'ลบโปรเจกต์' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.keyboard('{Escape}');
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'ปิด' })).toBeNull();
  });

  it('has no axe violations while open', async () => {
    render(<ModalDemo />);
    await userEvent.click(screen.getByRole('button', { name: 'ลบโปรเจกต์' }));
    await expectNoAxeViolations(await screen.findByRole('dialog'));
  });
});

describe('Drawer', () => {
  it('bottom sheet: named dialog with side marker and a close button', async () => {
    render(
      <Drawer>
        <DrawerTrigger asChild>
          <Button>ตัวกรอง</Button>
        </DrawerTrigger>
        <DrawerContent side="bottom" aria-describedby={undefined}>
          <DrawerTitle>ตัวกรอง</DrawerTitle>
        </DrawerContent>
      </Drawer>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'ตัวกรอง' }));
    const sheet = await screen.findByRole('dialog', { name: 'ตัวกรอง' });
    expect(sheet).toHaveAttribute('data-side', 'bottom');
    await userEvent.click(within(sheet).getByRole('button', { name: 'ปิด' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a Modal opened from inside a Drawer stacks above it', async () => {
    render(
      <Drawer defaultOpen>
        <DrawerContent aria-describedby={undefined}>
          <DrawerTitle>รายละเอียด</DrawerTitle>
          <Modal>
            <ModalTrigger asChild>
              <Button>ยื่นให้ดู</Button>
            </ModalTrigger>
            <ModalContent aria-describedby={undefined}>
              <ModalTitle>ประโยค</ModalTitle>
            </ModalContent>
          </Modal>
        </DrawerContent>
      </Drawer>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'ยื่นให้ดู' }));
    const modal = await screen.findByRole('dialog', { name: 'ประโยค' });
    const drawer = document.querySelector('[data-slot="drawer"]');
    // The modal's outermost layer (its scrim, which holds it) must be on the same layer as the drawer or above; it comes
    // later in the DOM, so it then paints on top. At z-overlay it was one layer below the drawer and hidden behind it.
    expect(modal.parentElement).toHaveClass('z-modal');
    expect(drawer).toHaveClass('z-modal');
  });
});

describe('Popover', () => {
  it('trigger exposes aria-expanded; Esc closes and returns focus', async () => {
    render(
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="secondary">แชร์</Button>
        </PopoverTrigger>
        <PopoverContent aria-label="แชร์โปรเจกต์">
          <Button size="sm">คัดลอกลิงก์</Button>
        </PopoverContent>
      </Popover>,
    );
    const trigger = screen.getByRole('button', { name: 'แชร์' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByRole('dialog', { name: 'แชร์โปรเจกต์' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'));
    expect(trigger).toHaveFocus();
  });
});

describe('DropdownMenu', () => {
  it('opens from the keyboard, items are menuitems, checkbox items expose state', async () => {
    const onSelect = vi.fn();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary">ตัวเลือก</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={onSelect} shortcut="⌘D">
            ทำสำเนา
          </DropdownMenuItem>
          <DropdownMenuCheckboxItem checked>แสดงที่เก็บถาวร</DropdownMenuCheckboxItem>
          <DropdownMenuItem destructive>ลบ</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    screen.getByRole('button', { name: 'ตัวเลือก' }).focus();
    await userEvent.keyboard('{Enter}');
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitemcheckbox', { name: 'แสดงที่เก็บถาวร' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await userEvent.click(within(menu).getByRole('menuitem', { name: /ทำสำเนา/ }));
    expect(onSelect).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  });
});

describe('Toast', () => {
  beforeEach(async () => {
    act(() => dismissToast());
    await new Promise((r) => setTimeout(r, 250)); // store removes closed toasts after the exit animation
  });

  it('toast() shows a toast in a labelled region; the close button dismisses it', async () => {
    render(<Toaster />);
    act(() => {
      toast({ tone: 'success', title: 'บันทึกแล้ว', description: 'การตั้งค่าถูกบันทึกเรียบร้อย' });
    });
    expect(await screen.findByText('บันทึกแล้ว')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /การแจ้งเตือน/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ปิดการแจ้งเตือน' }));
    await waitFor(() => expect(screen.queryByText('บันทึกแล้ว')).toBeNull());
  });

  it('shows at most 3 at once and queues the rest', async () => {
    render(<Toaster />);
    act(() => {
      for (let i = 1; i <= 5; i++) toast({ title: `แจ้งเตือน ${i}` });
    });
    expect(await screen.findByText('แจ้งเตือน 3')).toBeInTheDocument();
    expect(screen.queryByText('แจ้งเตือน 4')).toBeNull();
    act(() => dismissToast());
  });
});
