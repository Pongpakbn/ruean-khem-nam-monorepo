import { DEFAULT_SETTINGS } from '@rkn/shared';
import { expect, test } from 'vitest';
import { phonesOf } from './contact.ts';

test('หลายเบอร์ในช่องเดียว โทรได้ทีละเบอร์', () => {
  const two = [
    { label: '081-0000001', href: 'tel:0810000001' },
    { label: '02 000 0002', href: 'tel:020000002' },
  ];
  for (const sep of [', ', ' / ', ' หรือ '])
    expect(phonesOf(`081-0000001${sep}02 000 0002`)).toEqual(two);
  expect(phonesOf('')).toEqual([]);
  expect(phonesOf(DEFAULT_SETTINGS.sitePhone)).toHaveLength(2);
});
