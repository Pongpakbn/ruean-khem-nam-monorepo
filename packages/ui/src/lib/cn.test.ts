import { extendTailwindMerge } from 'tailwind-merge';
import { describe, expect, it } from 'vitest';
import { cn } from './cn.ts';

describe('cn (token-aware tailwind-merge)', () => {
  it('keeps a type role and a text color together', () => {
    expect(cn('text-body-md', 'text-text-primary')).toBe('text-body-md text-text-primary');
  });

  it('documents why the config exists: stock tailwind-merge drops one of them', () => {
    const stock = extendTailwindMerge({});
    expect(stock('text-body-md text-text-primary')).toBe('text-text-primary');
  });

  it('keeps a size role next to ANY text colour, including a product CSS variable (a dropped text-caption renders at 16px)', () => {
    expect(cn('text-caption', 'text-text-secondary')).toBe('text-caption text-text-secondary');
    expect(cn('text-caption leading-none', 'text-(--brand-accent)')).toBe(
      'text-caption leading-none text-(--brand-accent)',
    );
    expect(cn('text-label-md', 'text-action-primary-foreground')).toBe(
      'text-label-md text-action-primary-foreground',
    );
    // the failure a product hits when it builds its own cn() from stock tailwind-merge (the shadcn default):
    expect(extendTailwindMerge({})('text-caption text-text-secondary')).toBe('text-text-secondary');
  });

  it('dedupes within a group, last one wins', () => {
    expect(cn('text-text-primary', 'text-text-secondary')).toBe('text-text-secondary');
    expect(cn('p-inset-md', 'p-inset-lg')).toBe('p-inset-lg');
    expect(cn('rounded-control-md', 'rounded-pill')).toBe('rounded-pill');
    expect(cn('shadow-raised', 'shadow-overlay')).toBe('shadow-overlay');
    expect(cn('text-body-md', 'text-heading-lg')).toBe('text-heading-lg');
    expect(cn('z-dropdown', 'z-modal')).toBe('z-modal');
    expect(cn('h-control-md', 'h-control-lg')).toBe('h-control-lg');
  });

  it('lets layout classes from products through untouched', () => {
    expect(cn('flex gap-stack-md', 'w-full', false, undefined, 'mt-stack-lg')).toBe(
      'flex gap-stack-md w-full mt-stack-lg',
    );
  });
});
