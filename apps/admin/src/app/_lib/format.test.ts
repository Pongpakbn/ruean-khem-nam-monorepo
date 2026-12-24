import { expect, test } from 'vitest';
import { customerSaved } from './format';

test('ใส่เบอร์ที่มีลูกค้าใช้อยู่ บอกว่าย้ายไปรวมกับใคร และอะไรไม่ได้บันทึก', () => {
  expect(customerSaved(1, { id: 1, name: 'ลูกค้า ก' })).toEqual({ title: 'บันทึกแล้ว' });
  const moved = customerSaved(1, { id: 2, name: 'ลูกค้า ข' });
  expect(moved.title).toContain('ลูกค้า ข');
  expect(moved.description).toMatch(/ชื่อ.*โน้ต.*ไม่ได้บันทึก/);
});
