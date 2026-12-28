import { forEachClassString, hasAllowComment, parseToken, tokens } from '../utils.js';

const REMOVES = /^(outline-none|outline-hidden|outline-0)$/;
const NON_VISIBLE_REPLACEMENT =
  /^(outline-(none|hidden|0|transparent)|ring-(0|none|transparent)|(?:ring|outline)-offset-0)$/;

const REPLACES = (variants, utility) =>
  utility === 'wds-focus-ring' ||
  utility === 'wds-focus-ring-within' ||
  (variants.some((v) => /^(focus-visible|focus-within|focus)$/.test(v)) &&
    /^(outline|ring)(?:$|-)/.test(utility) &&
    !REMOVES.test(utility) &&
    !NON_VISIBLE_REPLACEMENT.test(utility));

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow removing the focus outline without providing a replacement (WCAG 2.4.7 / 2.4.11).',
    },
    schema: [],
    messages: {
      outline:
        '"{{token}}" removes the focus indicator and nothing replaces it. Use the wds-focus-ring utility (a visible, contrast-checked ring that also survives forced-colors mode).',
    },
  },
  create(context) {
    /** @type {Map<import('eslint').Rule.Node, Array<{ node: import('eslint').Rule.Node, parsed: Array<{ t: string, variants: string[], utility: string }> }>>} */
    const byOwner = new Map();
    const visitors = forEachClassString(context, ({ node, text, owner }) => {
      const parsed = tokens(text).map((t) => ({ t, ...parseToken(t) }));
      let group = byOwner.get(owner);
      if (!group) {
        group = [];
        byOwner.set(owner, group);
      }
      group.push({ node, parsed });
    });

    return {
      ...visitors,
      'Program:exit'() {
        for (const [owner, entries] of byOwner) {
          const hasReplacement = entries.some((entry) =>
            entry.parsed.some((p) => REPLACES(p.variants, p.utility)),
          );
          if (hasReplacement) continue;
          for (const entry of entries) {
            for (const p of entry.parsed) {
              if (REMOVES.test(p.utility) && !hasAllowComment(context, entry.node, owner)) {
                context.report({ node: entry.node, messageId: 'outline', data: { token: p.t } });
              }
            }
          }
        }
      },
    };
  },
};
