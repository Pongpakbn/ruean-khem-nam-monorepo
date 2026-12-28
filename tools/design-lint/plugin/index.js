// @rkn/eslint-plugin — keeps product code on the design system.
//
// Flat config (ESLint 9):
//   import wds from '@rkn/eslint-plugin';
//   export default [wds.configs.recommended];

import colorUtilityRole from './rules/color-utility-role.js';
import noArbitraryValues from './rules/no-arbitrary-values.js';
import noCustomAuth from './rules/no-custom-auth.js';
import noDeepImport from './rules/no-deep-import.js';
import noDynamicClassnames from './rules/no-dynamic-classnames.js';
import noEmoji from './rules/no-emoji.js';
import noOutlineNone from './rules/no-outline-none.js';
import noRawScaleUtilities from './rules/no-raw-scale-utilities.js';
import noVisualOverride from './rules/no-visual-override.js';

const rules = {
  'no-arbitrary-values': noArbitraryValues,
  'no-raw-scale-utilities': noRawScaleUtilities,
  'no-dynamic-classnames': noDynamicClassnames,
  'no-visual-override': noVisualOverride,
  'color-utility-role': colorUtilityRole,
  'no-outline-none': noOutlineNone,
  'no-custom-auth': noCustomAuth,
  'no-emoji': noEmoji,
  'no-deep-import': noDeepImport,
};

const plugin = {
  meta: { name: 'design-lint' },
  rules,
  configs: {},
};

plugin.configs.recommended = {
  name: 'design/recommended',
  files: ['**/*.{js,jsx,ts,tsx,mjs,cjs}'],
  plugins: { wds: plugin },
  languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
  rules: Object.fromEntries(Object.keys(rules).map((r) => [`wds/${r}`, 'error'])),
};

export default plugin;
export { rules };
