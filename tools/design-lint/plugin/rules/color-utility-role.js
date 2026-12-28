import { forEachClassString, hasAllowComment, parseToken, tokens } from '../utils.js';

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const PROPS =
  'bg|text|border(?:-[xytblrse])?|ring(?:-offset)?|outline|fill|stroke|divide|from|via|to|decoration|accent|caret|shadow';
// bg-blue-600, text-gray-500/70, bg-blue-600/[0.5], ring-offset-white, border-red-200, bg-white, text-black
const RAW = new RegExp(
  `^(?:${PROPS})-(?:(?:${PALETTE})-\\d{2,3}|white|black)(?:\\/(?:\\d+|\\[[^\\]]+\\]|\\([^)]+\\)))?$`,
);

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require role-named color utilities (bg-surface-card, text-text-primary) instead of raw palette colors (bg-blue-600, text-gray-500).',
    },
    schema: [],
    messages: {
      raw: '"{{token}}" is a raw palette color. Use a role color from the design tokens (e.g. bg-surface-card, text-text-primary, border-border-subtle, bg-action-primary-default) so it follows brand, dark mode and contrast settings.',
    },
  },
  create(context) {
    return forEachClassString(context, ({ node, text, owner }) => {
      for (const token of tokens(text)) {
        const { utility } = parseToken(token);
        if (RAW.test(utility) && !hasAllowComment(context, node, owner)) {
          context.report({ node, messageId: 'raw', data: { token } });
        }
      }
    });
  },
};
