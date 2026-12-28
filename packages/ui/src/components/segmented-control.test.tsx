import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnchorHTMLAttributes } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '../test/axe.ts';
import { SegmentedControl, SegmentedNav } from './segmented-control.tsx';

const options = [
  { value: 'day', label: 'วัน' },
  { value: 'week', label: 'สัปดาห์', count: 3 },
  { value: 'month', label: 'เดือน', disabled: true },
  { value: 'year', label: 'ปี' },
];

describe('SegmentedControl', () => {
  it('is a named group of radio options with the current value checked', () => {
    render(<SegmentedControl aria-label="ช่วงเวลา" options={options} defaultValue="day" />);
    expect(screen.getByRole('radiogroup', { name: 'ช่วงเวลา' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'วัน' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /สัปดาห์/ })).toHaveAttribute('aria-checked', 'false');
  });

  it('reports the new value, and pressing the selected option does not clear it', async () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        aria-label="ช่วงเวลา"
        options={options}
        defaultValue="day"
        onValueChange={onChange}
      />,
    );
    await userEvent.click(screen.getByRole('radio', { name: /สัปดาห์/ }));
    expect(onChange).toHaveBeenCalledWith('week');
    await userEvent.click(screen.getByRole('radio', { name: /สัปดาห์/ }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('radio', { name: /สัปดาห์/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('arrow keys move focus between enabled options and skip disabled ones', async () => {
    render(<SegmentedControl aria-label="ช่วงเวลา" options={options} defaultValue="week" />);
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: /สัปดาห์/ })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'ปี' })).toHaveFocus();
  });

  it('shows the count after the label', () => {
    render(<SegmentedControl aria-label="ช่วงเวลา" options={options} defaultValue="day" />);
    expect(screen.getByRole('radio', { name: /สัปดาห์/ })).toHaveTextContent('สัปดาห์3');
  });

  it('marks the selected subtle segment with a strong border, reserving the width on every segment', () => {
    render(<SegmentedControl aria-label="ช่วงเวลา" options={options} defaultValue="day" />);
    for (const radio of screen.getAllByRole('radio'))
      expect(radio.className).toContain('border-transparent');
    expect(screen.getByRole('radio', { name: 'วัน' }).className).toContain(
      'data-[state=on]:border-border-strong',
    );
  });

  it('has no axe violations in either variant', async () => {
    const { container } = render(
      <div>
        <SegmentedControl aria-label="A" options={options} defaultValue="day" />
        <SegmentedControl
          aria-label="B"
          options={options}
          defaultValue="year"
          variant="solid"
          pill
          fullWidth
          size="sm"
        />
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});

describe('SegmentedNav', () => {
  const items = [
    { href: '/expenses', label: 'รายจ่าย', current: true },
    { href: '/incomes', label: 'รายรับ', count: 2 },
  ];

  it('is a named navigation of links with the current page marked', () => {
    render(<SegmentedNav aria-label="หมวดรายการ" items={items} />);
    expect(screen.getByRole('navigation', { name: 'หมวดรายการ' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'รายจ่าย' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /รายรับ/ })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: /รายรับ/ })).toHaveAttribute('href', '/incomes');
  });

  it('looks like the SegmentedControl: the current link gets the selected style of the variant', () => {
    render(<SegmentedNav aria-label="หมวดรายการ" items={items} variant="solid" />);
    const current = screen.getByRole('link', { name: 'รายจ่าย' });
    expect(current).toHaveAttribute('data-state', 'on');
    expect(current.className).toContain('data-[state=on]:bg-action-primary-default');
    expect(screen.getByRole('link', { name: /รายรับ/ })).toHaveAttribute('data-state', 'off');
  });

  it('renders through the router link passed as linkAs', () => {
    const Link = ({
      href,
      children,
      ...props
    }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
      <a data-router="yes" href={href} {...props}>
        {children}
      </a>
    );
    render(<SegmentedNav aria-label="หมวดรายการ" items={items} linkAs={Link} />);
    expect(screen.getByRole('link', { name: 'รายจ่าย' })).toHaveAttribute('data-router', 'yes');
  });

  it('has no axe violations', async () => {
    const { container } = render(<SegmentedNav aria-label="หมวดรายการ" items={items} />);
    await expectNoAxeViolations(container);
  });
});
