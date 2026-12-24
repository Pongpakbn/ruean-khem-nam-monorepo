import { expect, test } from 'vitest';
import { crc16, slipRefOf } from './slip.ts';

const field = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value;
const sign = (body: string) => `${body}9104${crc16(`${body}9104`)}`;
const slip = (o: { api?: string; bank?: string; ref?: string; country?: string } = {}) =>
  sign(
    field(
      '00',
      field('00', o.api ?? '000001') +
        field('01', o.bank ?? '004') +
        field('02', o.ref ?? 'TEST0000000000000001'),
    ) + field('51', o.country ?? 'TH'),
  );

test('ค่าตรวจสอบตรงกับค่ามาตรฐานของ CRC-16/CCITT-FALSE', () => {
  expect(crc16('123456789')).toBe('29B1');
});

test('อ่านเลขอ้างอิงจาก QR ของสลิป', () => {
  expect(slipRefOf(slip())).toBe('004:TEST0000000000000001');
});

test('QR อย่างอื่นหรือสลิปที่แก้ตัวเลขไม่นับ', () => {
  const promptPay = sign(
    field('00', '01') +
      field('01', '11') +
      field('29', field('00', 'A000000677010111') + field('01', '0066000000000')) +
      field('53', '764') +
      field('58', 'TH'),
  );
  for (const text of [
    '',
    'https://example.com/slip',
    'https://line.me/ti/p/example',
    promptPay,
    slip().replace('0000001', '0000002'),
    slip({ country: 'US' }),
    slip({ bank: 'ABC' }),
    slip({ api: '000009' }),
    slip().slice(0, -1),
    `${slip()}00`,
  ])
    expect(slipRefOf(text), text).toBeNull();
});
