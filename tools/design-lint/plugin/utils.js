// Shared helpers: find class-name strings in the AST and split Tailwind class tokens.
//
// A "class string" is any string literal / template chunk that ends up in
//   - a `className` / `class` JSX attribute (including inside ternaries, `&&`, arrays), or
//   - the arguments of a class helper call: cn(), clsx(), cva(), twMerge(), classNames(), tv().
// We deliberately look at the string text only; we never try to evaluate expressions.

export const CLASS_HELPERS = new Set(['cn', 'clsx', 'cva', 'twMerge', 'classNames', 'tv']);
export const CLASS_ATTRS = new Set(['className', 'class']);

/** Suppression comment, same convention the example app already uses: `// wds-allow: reason`. */
export function hasAllowComment(context, ...nodes) {
  const source = context.sourceCode ?? context.getSourceCode();
  const comments = source.getAllComments().filter((c) => /wds-allow\b/.test(c.value));
  if (comments.length === 0) return false;
  return nodes.some((node) => {
    if (!node?.loc) return false;
    const line = node.loc.start.line;
    return comments.some((c) => c.loc.end.line >= line - 2 && c.loc.end.line <= line);
  });
}

function propertyName(prop) {
  if (!prop || prop.type !== 'Property') return null;
  if (!prop.computed && prop.key.type === 'Identifier') return prop.key.name;
  if (prop.key.type === 'Literal' && typeof prop.key.value === 'string') return prop.key.value;
  return null;
}

/** Yields class strings inside cva() / tv() config objects (`base`, `slots`, `variants`, `compoundVariants`, `compoundSlots`). */
export function* stringsInVariantConfig(node) {
  if (!node || node.type !== 'ObjectExpression') return;
  for (const prop of node.properties) {
    if (prop.type !== 'Property') continue;
    const key = propertyName(prop);
    if (key === 'defaultVariants' || key === 'extend') continue;

    if (key === 'base' || key === 'class' || key === 'className') {
      yield* stringsIn(prop.value);
    } else if (key === 'slots' && prop.value.type === 'ObjectExpression') {
      for (const slotProp of prop.value.properties) {
        if (slotProp.type === 'Property') yield* stringsIn(slotProp.value);
      }
    } else if (key === 'variants' && prop.value.type === 'ObjectExpression') {
      for (const variantGroup of prop.value.properties) {
        if (variantGroup.type !== 'Property' || variantGroup.value.type !== 'ObjectExpression')
          continue;
        for (const optionProp of variantGroup.value.properties) {
          if (optionProp.type !== 'Property') continue;
          // In cva, option values are ClassValue (string/array); in tv, they can also be `{ slot: ClassValue }`.
          yield* stringsIn(optionProp.value, { objectValues: true });
        }
      }
    } else if (
      (key === 'compoundVariants' || key === 'compoundSlots') &&
      prop.value.type === 'ArrayExpression'
    ) {
      for (const item of prop.value.elements) {
        if (!item || item.type !== 'ObjectExpression') continue;
        for (const itemProp of item.properties) {
          const itemKey = propertyName(itemProp);
          if (itemKey === 'class' || itemKey === 'className') {
            yield* stringsIn(itemProp.value, { objectValues: true });
          }
        }
      }
    }
  }
}

/** Yields { node, text, dynamic } for each string piece reachable from an expression. */
export function* stringsIn(node, opts = {}) {
  if (!node) return;
  switch (node.type) {
    case 'Literal':
      if (typeof node.value === 'string') yield { node, text: node.value, dynamic: false };
      break;
    case 'TemplateLiteral':
      for (const q of node.quasis)
        yield {
          node: q,
          text: q.value.cooked ?? q.value.raw,
          dynamic: node.expressions.length > 0,
          template: node,
        };
      for (const e of node.expressions) yield* stringsIn(e, opts);
      break;
    case 'JSXExpressionContainer':
      yield* stringsIn(node.expression, opts);
      break;
    case 'ConditionalExpression':
      yield* stringsIn(node.consequent, opts);
      yield* stringsIn(node.alternate, opts);
      break;
    case 'LogicalExpression':
      yield* stringsIn(node.left, opts);
      yield* stringsIn(node.right, opts);
      break;
    case 'BinaryExpression':
      if (node.operator === '+') {
        yield* stringsIn(node.left, opts);
        yield* stringsIn(node.right, opts);
      }
      break;
    case 'ArrayExpression':
      for (const el of node.elements) yield* stringsIn(el, opts);
      break;
    case 'ObjectExpression':
      for (const p of node.properties) {
        if (p.type !== 'Property') continue;
        if (opts.objectValues) {
          yield* stringsIn(p.value, opts);
        } else if (p.key.type === 'Literal') {
          yield* stringsIn(p.key, opts);
        }
      }
      break;
    case 'CallExpression': {
      const callee = node.callee.type === 'Identifier' ? node.callee.name : null;
      if (callee === 'cva') {
        if (node.arguments[0]) yield* stringsIn(node.arguments[0]);
        if (node.arguments[1]) yield* stringsInVariantConfig(node.arguments[1]);
      } else if (callee === 'tv') {
        if (node.arguments[0]) yield* stringsInVariantConfig(node.arguments[0]);
      } else {
        for (const a of node.arguments) yield* stringsIn(a, opts);
      }
      break;
    }
    default:
  }
}

/** Calls `visit` for every class string in the file. */
export function forEachClassString(context, visit) {
  const reported = new Set();
  const emit = (iter, owner) => {
    for (const s of iter) {
      if (reported.has(s.node)) continue;
      reported.add(s.node);
      visit({ ...s, owner });
    }
  };
  return {
    JSXAttribute(node) {
      if (node.name.type === 'JSXIdentifier' && CLASS_ATTRS.has(node.name.name) && node.value) {
        emit(stringsIn(node.value), node);
      }
    },
    CallExpression(node) {
      const callee = node.callee.type === 'Identifier' ? node.callee.name : null;
      if (!callee || !CLASS_HELPERS.has(callee)) return;
      if (callee === 'cva') {
        if (node.arguments[0]) emit(stringsIn(node.arguments[0]), node);
        if (node.arguments[1]) emit(stringsInVariantConfig(node.arguments[1]), node);
      } else if (callee === 'tv') {
        if (node.arguments[0]) emit(stringsInVariantConfig(node.arguments[0]), node);
      } else {
        for (const a of node.arguments) emit(stringsIn(a), node);
      }
    },
  };
}

/** Split into Tailwind tokens, keeping `[...]` and `(...)` groups intact (they may contain spaces as `_` only). */
export const tokens = (text) => text.split(/\s+/).filter(Boolean);

/** Splits `hover:data-[state=open]:bg-red-500/50!` into { variants: [...], utility: 'bg-red-500/50' }. */
export function parseToken(token) {
  let depth = 0;
  let last = -1;
  for (let i = 0; i < token.length; i++) {
    const c = token[i];
    if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (c === ':' && depth === 0) last = i;
  }
  const variants = last === -1 ? [] : token.slice(0, last).split(':');
  const utility = token
    .slice(last + 1)
    .replace(/^!/, '')
    .replace(/!$/, '');
  return { variants, utility };
}
