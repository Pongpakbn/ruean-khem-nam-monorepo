// ตรวจเฉพาะกฎของ Workspace Design System ส่วนกฎทั่วไปใช้ Biome
// แยกเป็นแพ็กเกจของตัวเองเพราะตัวอ่านของ ESLint ยังไม่รองรับ TypeScript 7 ที่โปรเจกต์ใช้
import wds from '@pongpakbn/eslint-plugin';
import tseslint from 'typescript-eslint';

export default [
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  wds.configs.recommended,
];
