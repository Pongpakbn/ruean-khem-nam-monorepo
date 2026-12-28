import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  iconNames,
  icons,
  LogInIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  Undo2Icon,
} from './index.ts';

describe('../icons/index.ts', () => {
  it('every icon renders a 24×24 currentColor stroke icon with no hard-coded colors', () => {
    for (const name of iconNames) {
      const Icon = icons[name];
      const { container, unmount } = render(<Icon />);
      const svg = container.querySelector('svg')!;
      expect(svg).toHaveAttribute('viewBox', '0 0 24 24');
      expect(svg).toHaveAttribute('stroke', 'currentColor');
      expect(svg).toHaveAttribute('data-icon', name);
      expect(container.innerHTML).not.toMatch(/fill="(?!none)|stroke="(?!currentColor)/);
      unmount();
    }
  });

  it('is decorative by default and named when given label, aria-label, or aria-labelledby', () => {
    const { container } = render(<CheckIcon />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    render(<CheckIcon label="เสร็จแล้ว" />);
    expect(screen.getByRole('img', { name: 'เสร็จแล้ว' })).not.toHaveAttribute('aria-hidden');
    render(<CheckIcon aria-label="Done" />);
    expect(screen.getByRole('img', { name: 'Done' })).not.toHaveAttribute('aria-hidden');
    render(
      <>
        <span id="lbl">Saved</span>
        <CheckIcon aria-labelledby="lbl" />
      </>,
    );
    expect(screen.getByRole('img', { name: 'Saved' })).not.toHaveAttribute('aria-hidden');
  });

  it('sizes from size.icon.* tokens with fallbacks', () => {
    const { container } = render(<CheckIcon size="lg" />);
    expect(container.querySelector('svg')!.style.width).toBe('var(--wds-size-icon-lg, 1.5rem)');
    const inherit = render(<CheckIcon size="inherit" />);
    expect(inherit.container.querySelector('svg')!.style.width).toBe('1em');
  });

  it('marks direction-implying icons for RTL mirroring', () => {
    const { container } = render(<ChevronRightIcon />);
    expect(container.querySelector('svg')).toHaveAttribute('data-directional', 'true');
    expect(render(<LogInIcon />).container.querySelector('svg')).toHaveAttribute(
      'data-directional',
      'true',
    );
    expect(render(<Undo2Icon />).container.querySelector('svg')).toHaveAttribute(
      'data-directional',
      'true',
    );
    expect(render(<CheckIcon />).container.querySelector('svg')).not.toHaveAttribute(
      'data-directional',
    );
  });

  it('ships the sort, panel-toggle and up-down icons; panel toggles mirror in RTL, arrows do not', () => {
    for (const [Icon, name] of [
      [ArrowUpIcon, 'arrow-up'],
      [ArrowDownIcon, 'arrow-down'],
      [ChevronsUpDownIcon, 'chevrons-up-down'],
      [PanelLeftCloseIcon, 'panel-left-close'],
      [PanelLeftOpenIcon, 'panel-left-open'],
    ] as const) {
      expect(iconNames).toContain(name);
      const { container, unmount } = render(<Icon />);
      const svg = container.querySelector('svg')!;
      expect(svg).toHaveAttribute('data-icon', name);
      if (name.startsWith('panel-left')) expect(svg).toHaveAttribute('data-directional', 'true');
      else expect(svg).not.toHaveAttribute('data-directional');
      unmount();
    }
  });

  it('is server-renderable', () => {
    expect(renderToString(<CheckIcon />)).toContain('data-icon="check"');
  });
});
