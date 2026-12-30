import { expect, test } from 'vitest';
import { moneyCsv } from './csv';

test('ไฟล์เงิน: เรียงตามวัน รายจ่ายติดลบ และชื่อที่เป็นสูตรไม่ถูกรัน', () => {
  const csv = moneyCsv({
    payments: [
      {
        ...{ id: 1, bookingId: 'K-1', kind: 'deposit', method: 'cash', amount: 500 },
        ...{ paidOn: '2027-01-10', guestName: '=HYPERLINK("x")' },
        split: { cabin: 500, camp: 0, extraBeds: 0, common: 0 },
      },
    ],
    expenses: [
      {
        ...{ id: 1, spentOn: '2027-01-05', category: 'water', amount: 70, note: '' },
        ...{ fileId: null, repairId: null },
      },
    ],
  });
  expect(csv.split('\r\n').slice(1)).toEqual([
    '"2027-01-05","ค่าน้ำ","","","","-70"',
    `"2027-01-10","มัดจำ","'=HYPERLINK(""x"")","K-1","เงินสด","500"`,
  ]);
});
