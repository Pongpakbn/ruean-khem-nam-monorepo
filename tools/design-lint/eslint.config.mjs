// ตรวจเฉพาะกฎของ Workspace Design System ส่วนกฎทั่วไปใช้ Biome
// แยกเป็นแพ็กเกจของตัวเองเพราะตัวอ่านของ ESLint ยังไม่รองรับ TypeScript 7 ที่โปรเจกต์ใช้
import wds from '@pongpakbn/eslint-plugin';
import tseslint from 'typescript-eslint';

const admin = 'apps/web/src/app/admin';

export default [
  // หน้าที่ยังไม่ย้าย เอาออกจากรายการนี้เมื่อย้ายแล้ว
  {
    ignores: [
      `${admin}/{assets,bookings,calendar,customers,money,settings}/**`,
      `${admin}/*missing*/**`,
      `${admin}/_components/{BookingForm,BookingPanel,BookingRow,BookingTable,MonthChart,MonthGrid,ui}.tsx`,
    ],
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  wds.configs.recommended,
];
