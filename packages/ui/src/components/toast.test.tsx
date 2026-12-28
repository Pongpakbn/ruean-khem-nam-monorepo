import { render, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, Toaster, toast } from './toast.tsx';

afterEach(() => {
  vi.useFakeTimers();
  act(() => {
    dismissToast();
    vi.advanceTimersByTime(250);
  });
  vi.useRealTimers();
});

describe('Toaster', () => {
  it('sits bottom-end by default', () => {
    render(<Toaster />);
    const viewport = document.querySelector('[data-position]');
    expect(viewport).toHaveAttribute('data-position', 'bottom-end');
    expect(viewport?.className).toContain('bottom-0');
  });

  it('takes a position', () => {
    render(<Toaster position="top-end" />);
    const viewport = document.querySelector('[data-position]');
    expect(viewport).toHaveAttribute('data-position', 'top-end');
    expect(viewport?.className).toContain('top-0');
    expect(viewport?.className).not.toContain('bottom-0');
  });

  it('shows the title at label-lg with a tone stripe on the start edge', () => {
    render(<Toaster />);
    act(() => {
      toast({ tone: 'success', title: 'บันทึกแล้ว' });
    });
    const item = screen.getByText('บันทึกแล้ว').closest('li');
    expect(item).toHaveAttribute('data-tone', 'success');
    expect(item?.className).toContain('border-s-feedback-success-icon');
    expect(screen.getByText('บันทึกแล้ว').className).toContain('text-label-lg');
  });
});
