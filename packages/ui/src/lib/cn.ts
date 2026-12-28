import { extendTailwindMerge } from 'tailwind-merge';
import { tokens } from './token-names.ts';

/**
 * tailwind-merge configured from the token list.
 *
 * Without this, tailwind-merge doesn't know WDS utilities: it treats `text-body-md` (a type role)
 * and `text-text-primary` (a color) as the same group and silently drops one, and it never
 * dedupes `p-inset-md` vs `p-inset-lg`. The theme scales below mirror the Tailwind theme emitted
 * in tokens.css, so they can't drift.
 */
const names = (prefix: string, filter: (path: string) => boolean = () => true) =>
  tokens
    .filter((t) => t.startsWith(prefix) && filter(t))
    .map((t) => t.slice(prefix.length).replaceAll('.', '-'));

const spacing = [
  ...names('space.'),
  ...names('size.', (t) => t.startsWith('size.control.') || t.startsWith('size.icon.')),
  'touch-target',
];

export const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      color: names('color.'),
      spacing,
      radius: names('radius.'),
      shadow: names('elevation.'),
      text: names('typography.', (t) => !t.startsWith('typography.family.')),
      font: names('typography.family.'),
      container: names('size.container.'),
      ease: names('motion.easing.'),
    },
    classGroups: {
      z: [{ z: names('layer.') }],
      duration: [{ duration: names('motion.duration.') }],
    },
  },
});

type ClassValue = string | false | null | undefined;

/** Join + merge class names. Later classes win within the same group. */
export function cn(...classes: ClassValue[]) {
  return twMerge(classes.filter(Boolean).join(' '));
}
