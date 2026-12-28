import { CLASS_ATTRS, CLASS_HELPERS, forEachClassString, hasAllowComment } from '../utils.js';

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow building class names from fragments (`text-${x}`): Tailwind cannot see them, so the style silently disappears.',
    },
    schema: [],
    messages: {
      dynamic:
        'Class name is built from a dynamic fragment ("{{text}}"). Tailwind only generates classes it can read as complete strings: map the value to full class names (e.g. { sm: "p-inset-sm", md: "p-inset-md" }[size]).',
    },
  },
  create(context) {
    const seen = new Set();
    const handlers = forEachClassString(context, ({ template, owner }) => {
      if (!template || seen.has(template)) return;
      // A fragment is dynamic if a ${...} touches non-whitespace text: `text-${x}`, `${x}-600`, `bg-${a}${b}`.
      const { quasis } = template;
      let bad = false;
      for (let i = 0; i < template.expressions.length; i++) {
        const before = quasis[i].value.cooked ?? '';
        const after = quasis[i + 1].value.cooked ?? '';
        if (/\S$/.test(before) || /^\S/.test(after)) bad = true;
      }
      if (!bad || hasAllowComment(context, template, owner)) return;
      seen.add(template);
      context.report({
        node: template,
        messageId: 'dynamic',
        data: { text: quasis.map((q) => q.value.cooked).join('${...}') },
      });
    });

    // 'text-' + x
    const concat = {
      BinaryExpression(node) {
        if (node.operator !== '+') return;
        const lit = (n) => n.type === 'Literal' && typeof n.value === 'string';
        const touches =
          (lit(node.left) && /\S$/.test(node.left.value) && !lit(node.right)) ||
          (lit(node.right) && /^\S/.test(node.right.value) && !lit(node.left));
        if (!touches) return;

        let p = node.parent;
        let owner = null;
        while (p) {
          if (
            p.type === 'JSXAttribute' &&
            p.name?.type === 'JSXIdentifier' &&
            CLASS_ATTRS.has(p.name.name)
          ) {
            owner = p;
            break;
          }
          if (
            p.type === 'CallExpression' &&
            p.callee?.type === 'Identifier' &&
            CLASS_HELPERS.has(p.callee.name)
          ) {
            owner = p;
            break;
          }
          if (
            p.type === 'FunctionDeclaration' ||
            p.type === 'FunctionExpression' ||
            p.type === 'ArrowFunctionExpression' ||
            p.type === 'Program'
          ) {
            break;
          }
          p = p.parent;
        }
        if (owner && !hasAllowComment(context, node, owner)) {
          context.report({ node, messageId: 'dynamic', data: { text: '... + ...' } });
        }
      },
    };
    return { ...handlers, ...concat };
  },
};
