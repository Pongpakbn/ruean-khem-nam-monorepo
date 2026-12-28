import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WdsProvider } from '../i18n/provider.tsx';
import { expectNoAxeViolations } from '../test/axe.ts';
import { Button } from './button.tsx';
import { IconButton } from './icon-button.tsx';

describe('Button', () => {
  it('is a native button with type="button" by default and fires on Enter/Space', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>บันทึก</Button>);
    const btn = screen.getByRole('button', { name: 'บันทึก' });
    expect(btn).toHaveAttribute('type', 'button');
    btn.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('uses component-token classes for its variant', () => {
    render(<Button variant="danger">Delete</Button>);
    expect(screen.getByRole('button').className).toContain(
      'bg-(--wds-button-danger-background-default)',
    );
  });

  it('loading: keeps the label, sets aria-busy, disables, announces politely (localized)', () => {
    render(
      <WdsProvider lang="en">
        <Button loading>Save</Button>
      </WdsProvider>,
    );
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(btn).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
  });

  it('asChild renders the child element with button styling', () => {
    render(
      <Button asChild variant="secondary">
        <a href="/settings">Settings</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Settings' });
    expect(link).toHaveAttribute('data-slot', 'button');
    expect(link.className).toContain('rounded-(--wds-button-radius)');
  });

  it('has no axe violations', async () => {
    const { container } = render(
      <div>
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button disabled>Disabled</Button>
        <Button loading>Saving</Button>
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});

describe('IconButton', () => {
  it('uses label as the accessible name and marks the icon decorative', () => {
    render(<IconButton label="ปิด" icon={<svg />} tooltip={false} />);
    const btn = screen.getByRole('button', { name: 'ปิด' });
    expect(btn.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('toggle buttons expose aria-pressed', () => {
    render(<IconButton label="Favorite" icon={<svg />} pressed tooltip={false} />);
    expect(screen.getByRole('button', { name: 'Favorite' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('shows the label as a tooltip on keyboard focus', async () => {
    render(<IconButton label="More options" icon={<svg />} />);
    await userEvent.tab();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('More options');
  });

  it('has no axe violations', async () => {
    const { container } = render(<IconButton label="Close" icon={<svg />} tooltip={false} />);
    await expectNoAxeViolations(container);
  });
});
