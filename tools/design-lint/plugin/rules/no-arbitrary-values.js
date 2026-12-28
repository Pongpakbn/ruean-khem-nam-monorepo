import { forEachClassString, hasAllowComment, parseToken, tokens } from '../utils.js';

const DEFAULT_ALLOW = ['grid-cols', 'grid-rows', 'aspect', 'content'];

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow Tailwind arbitrary values such as bg-[#123456] or p-[13px]; use design tokens.',
    },
    schema: [
      {
        type: 'object',
        properties: { allow: { type: 'array', items: { type: 'string' } } },
        additionalProperties: false,
      },
    ],
    messages: {
      arbitrary:
        '"{{token}}" is an arbitrary value. Use a design token utility (see @rkn/tokens) or ask the design system team for a new token. A token variable, e.g. p-(--wds-card-padding-md), is allowed.',
    },
  },
  create(context) {
    const allow = context.options[0]?.allow ?? DEFAULT_ALLOW;
    return forEachClassString(context, ({ node, text, owner }) => {
      for (const token of tokens(text)) {
        const { utility } = parseToken(token);

        // 1. utility-[value]
        const bracketMatch = utility.match(/^-?([a-z][a-z0-9-]*?)-\[(.+)\](\/.+)?$/);
        if (bracketMatch) {
          const [, prefix, value] = bracketMatch;
          if (allow.includes(prefix)) continue;
          if (/^var\(--wds-[a-z0-9-]+\)$/.test(value)) continue;
          if (hasAllowComment(context, node, owner)) continue;
          context.report({ node, messageId: 'arbitrary', data: { token } });
          continue;
        }

        // 2. Arbitrary CSS property: [color:red], [padding:13px]
        const propMatch = utility.match(/^\[([a-z][a-z0-9-]*):(.+)\]$/i);
        if (propMatch) {
          const [, , value] = propMatch;
          if (/^var\(--wds-[a-z0-9-]+\)$/.test(value.trim())) continue;
          if (hasAllowComment(context, node, owner)) continue;
          context.report({ node, messageId: 'arbitrary', data: { token } });
          continue;
        }

        // 3. Tailwind v4 CSS variable shorthand: utility-(--var) — only --wds-* allowed
        const parenMatch = utility.match(/^-?([a-z][a-z0-9-]*?)-\((.+)\)(\/.+)?$/);
        if (parenMatch) {
          const [, prefix, value] = parenMatch;
          if (allow.includes(prefix)) continue;
          if (/^(?:[a-z-]+:)?--wds-[a-z0-9-]+$/.test(value)) continue;
          if (hasAllowComment(context, node, owner)) continue;
          context.report({ node, messageId: 'arbitrary', data: { token } });
        }
      }
    });
  },
};
