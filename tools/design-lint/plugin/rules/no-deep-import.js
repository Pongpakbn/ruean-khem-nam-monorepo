import { hasAllowComment } from '../utils.js';

const DEEP_IMPORT_RE = /^(@rkn\/[^/]+)\/(?:src|dist)(?:\/|$)/;

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow deep internal imports into @rkn/*/src/... or @rkn/*/dist/...; use public package entrypoints.',
    },
    schema: [],
    messages: {
      deepImport:
        'Deep internal import "{{source}}" is not allowed. Import from the public entrypoint of "{{pkg}}" instead.',
    },
  },
  create(context) {
    function checkSource(sourceNode, ownerNode) {
      if (!sourceNode || sourceNode.type !== 'Literal' || typeof sourceNode.value !== 'string')
        return;
      const match = sourceNode.value.match(DEEP_IMPORT_RE);
      if (!match) return;
      if (hasAllowComment(context, sourceNode, ownerNode)) return;
      context.report({
        node: sourceNode,
        messageId: 'deepImport',
        data: { source: sourceNode.value, pkg: match[1] },
      });
    }

    return {
      ImportDeclaration(node) {
        checkSource(node.source, node);
      },
      ExportNamedDeclaration(node) {
        if (node.source) checkSource(node.source, node);
      },
      ExportAllDeclaration(node) {
        checkSource(node.source, node);
      },
      ImportExpression(node) {
        checkSource(node.source, node);
      },
      CallExpression(node) {
        if (
          node.callee.type === 'Identifier' &&
          node.callee.name === 'require' &&
          node.arguments.length >= 1
        ) {
          checkSource(node.arguments[0], node);
        }
      },
    };
  },
};
