// ห้ามใส่สีหรือ z-index ตายตัวใน CSS และห้าม !important ให้ใช้ token
export default {
  rules: {
    'color-no-hex': [
      true,
      { message: 'Hex colors are not allowed. Use a color token: var(--wds-color-…).' },
    ],
    'function-disallowed-list': [
      ['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'color-mix'],
      {
        message:
          'Color functions with literal values are not allowed. Use a color token: var(--wds-color-…).',
      },
    ],
    'color-named': [
      'never',
      { message: 'Named colors are not allowed. Use a color token: var(--wds-color-…).' },
    ],
    'declaration-no-important': [
      true,
      {
        message:
          '!important is not allowed: it defeats the @layer order the design tokens depend on. Fix the specificity instead.',
      },
    ],
    'declaration-property-value-disallowed-list': [
      {
        'z-index': ['/^-?\\d+$/'],
      },
      {
        message: 'Use a design token instead of a hard-coded value (z-index: var(--wds-layer-…)).',
      },
    ],
  },
};
