import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '../test/axe.ts';
import { Checkbox } from './checkbox.tsx';
import { Switch } from './switch.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs.tsx';

describe('Checkbox', () => {
  it('toggles with Space and by clicking its label', async () => {
    const onChange = vi.fn();
    render(<Checkbox label="จดจำอุปกรณ์นี้" onCheckedChange={onChange} />);
    const box = screen.getByRole('checkbox', { name: 'จดจำอุปกรณ์นี้' });
    box.focus();
    await userEvent.keyboard(' ');
    expect(box).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByText('จดจำอุปกรณ์นี้'));
    expect(box).toHaveAttribute('aria-checked', 'false');
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('exposes indeterminate as aria-checked="mixed"', () => {
    render(<Checkbox label="Select all" checked="indeterminate" />);
    expect(screen.getByRole('checkbox')).toHaveAttribute('aria-checked', 'mixed');
  });

  it('links the description', () => {
    render(<Checkbox label="Terms" description="Read before continuing" />);
    expect(screen.getByRole('checkbox')).toHaveAccessibleDescription('Read before continuing');
  });

  it('has no axe violations', async () => {
    const { container } = render(
      <div>
        <Checkbox label="A" />
        <Checkbox label="B" checked />
        <Checkbox label="C" disabled />
        <Checkbox label="D" invalid />
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});

describe('Switch', () => {
  it('is role="switch", named by its label, toggles with Space', async () => {
    render(<Switch label="การแจ้งเตือน" description="ทุกเช้าวันจันทร์" />);
    const sw = screen.getByRole('switch', { name: 'การแจ้งเตือน' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAccessibleDescription('ทุกเช้าวันจันทร์');
    sw.focus();
    await userEvent.keyboard(' ');
    expect(sw).toHaveAttribute('aria-checked', 'true');
  });

  it('has no axe violations', async () => {
    const { container } = render(<Switch label="Notifications" defaultChecked />);
    await expectNoAxeViolations(container);
  });
});

describe('Tabs', () => {
  const ui = (
    <Tabs defaultValue="a">
      <TabsList aria-label="Sections">
        <TabsTrigger value="a">ภาพรวม</TabsTrigger>
        <TabsTrigger value="b">รายการ</TabsTrigger>
        <TabsTrigger value="c" disabled>
          ตั้งค่า
        </TabsTrigger>
      </TabsList>
      <TabsContent value="a">A</TabsContent>
      <TabsContent value="b">B</TabsContent>
      <TabsContent value="c">C</TabsContent>
    </Tabs>
  );

  it('arrow keys move between tabs and activate them; disabled tabs are skipped', async () => {
    render(ui);
    await userEvent.tab();
    expect(screen.getByRole('tab', { name: 'ภาพรวม' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    const second = screen.getByRole('tab', { name: 'รายการ' });
    expect(second).toHaveFocus();
    expect(second).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('B');
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'ภาพรวม' })).toHaveFocus(); // wraps, skips disabled
  });

  it('has no axe violations', async () => {
    const { container } = render(ui);
    await expectNoAxeViolations(container);
  });
});
