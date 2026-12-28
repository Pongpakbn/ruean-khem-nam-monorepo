import { hasAllowComment } from '../utils.js';

// Matches Unicode emoji presentation characters, Extended_Pictographic + VS16, flag pairs, keycaps, and U+26A0 warning sign.
// Intentionally preserves standard text symbols (copyright, trademark, arrows, dashes, check glyphs without emoji presentation).
export const EMOJI_PATTERN =
  /(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\u26A0)/u;

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow Unicode emoji characters in JSX text, string literals, and template literals; use icons from @rkn/icons instead.',
    },
    schema: [],
    messages: {
      emoji:
        'Emoji characters are not allowed in Workspace projects. Use an icon from @rkn/icons or plain text instead.',
    },
  },
  create(context) {
    function check(node, text) {
      if (typeof text !== 'string' || !EMOJI_PATTERN.test(text)) return;
      if (hasAllowComment(context, node, node.parent)) return;
      context.report({ node, messageId: 'emoji' });
    }

    return {
      JSXText(node) {
        check(node, node.value);
      },
      Literal(node) {
        if (typeof node.value === 'string') check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value.cooked ?? node.value.raw);
      },
    };
  },
};
