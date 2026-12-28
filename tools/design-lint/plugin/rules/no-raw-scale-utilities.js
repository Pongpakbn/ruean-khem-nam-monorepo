import { forEachClassString, hasAllowComment, parseToken, tokens } from '../utils.js';

// Utilities whose value is a raw number from Tailwind's default scale and that DO still compile after the
// WDS theme reset (so they silently ship), with the role-named replacement to suggest.
const RULES = [
  [/^-?z-(\d+|auto)$/, 'a layer token such as z-modal, z-popover or z-toast'],
  [/^opacity-\d+$/, 'a semantic state color (disabled / muted tokens) rather than raw opacity'],
  [
    /^(border|divide)(-[xytblrse])?-(\d+)$/,
    'a border width from tokens (plain `border`, or a component with a strong border) rather than a number',
  ],
  [/^(ring|outline)(-offset)?-\d+$/, 'wds-focus-ring (the one sanctioned focus indicator)'],
  [/^(duration|delay)-\d+$/, 'a motion token such as duration-fast / duration-moderate'],
];

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow raw Tailwind scale utilities (z-50, opacity-50, border-2, duration-300) in favour of token utilities.',
    },
    schema: [],
    messages: { raw: '"{{token}}" is a raw scale value. Use {{suggestion}}.' },
  },
  create(context) {
    return forEachClassString(context, ({ node, text, owner }) => {
      for (const token of tokens(text)) {
        const { utility } = parseToken(token);
        for (const [re, suggestion] of RULES) {
          if (re.test(utility) && !hasAllowComment(context, node, owner)) {
            context.report({ node, messageId: 'raw', data: { token, suggestion } });
            break;
          }
        }
      }
    });
  },
};
