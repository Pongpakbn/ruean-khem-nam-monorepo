import { expect, test } from 'vitest';
import { promptPayText } from './promptpay.ts';
import { slipRefOf } from './slip.ts';

test('เบอร์มือถือพร้อมยอด ตรงกับตัวอย่างที่รู้คำตอบ', () => {
  // ตัวอย่างเดียวกับที่ไลบรารี promptpay-qr ใช้ เบอร์ 000-000-0000 ยอด 4.22 บาท
  expect(promptPayText('0000000000', 4.22)).toBe(
    '00020101021229370016A000000677010111011300660000000005802TH530376454044.226304E469',
  );
});

test('เลข 13 หลักใช้ช่องเลขประจำตัว ยอดมีทศนิยมสองหลัก', () => {
  const text = promptPayText('0000000000000', 500);
  expect(text).toContain('02130000000000000');
  expect(text).toContain('5406500.00');
});

test('QR รับเงินไม่ถูกนับเป็นสลิป', () => {
  expect(slipRefOf(promptPayText('0000000000', 500))).toBeNull();
});
