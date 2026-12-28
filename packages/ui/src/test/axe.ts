import axe from 'axe-core';

/**
 * Runs axe on a rendered container and fails with a readable list of violations.
 * color-contrast is disabled here because jsdom has no layout or computed colors; contrast is
 * enforced at the token level (tools/token-lint) and in-browser (Storybook a11y addon, Phase 2).
 */
export async function expectNoAxeViolations(container: Element) {
  const results = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  });
  const message = results.violations
    .map((v) => `${v.id}: ${v.help}\n  ${v.nodes.map((n) => n.html).join('\n  ')}`)
    .join('\n');
  if (results.violations.length)
    throw new Error(`axe found ${results.violations.length} violation(s):\n${message}`);
}
