import { hasAllowComment } from '../utils.js';

const FORBIDDEN_METHODS = new Set([
  'signInWithPassword',
  'signUp',
  'resetPasswordForEmail',
  'signInWithOtp',
]);

function getMemberName(member) {
  if (!member || member.type !== 'MemberExpression') return null;
  if (!member.computed && member.property.type === 'Identifier') return member.property.name;
  if (
    member.computed &&
    member.property.type === 'Literal' &&
    typeof member.property.value === 'string'
  ) {
    return member.property.value;
  }
  return null;
}

function unwrapChain(node) {
  return node?.type === 'ChainExpression' ? node.expression : node;
}

function isAuthReceiver(node) {
  const target = unwrapChain(node);
  if (!target) return false;
  if (target.type === 'Identifier' && target.name === 'auth') return true;
  if (target.type === 'MemberExpression' && getMemberName(target) === 'auth') return true;
  return false;
}

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow direct Supabase auth calls (signInWithPassword, signUp, resetPasswordForEmail, signInWithOtp) in child projects; authenticate through Workspace SSO (@rkn/auth).',
    },
    schema: [],
    messages: {
      customAuth:
        'Direct "{{method}}()" call is not allowed in child projects. Authenticate through Workspace SSO using @rkn/auth instead.',
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        const callee = unwrapChain(node.callee);
        const method = getMemberName(callee);
        if (!method || !FORBIDDEN_METHODS.has(method)) return;
        if (!isAuthReceiver(callee.object)) return;
        if (hasAllowComment(context, node, node.parent)) return;
        context.report({ node, messageId: 'customAuth', data: { method } });
      },
    };
  },
};
