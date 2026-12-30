import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type GuestBooking, promptPayText as paymentText } from '@rkn/shared';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { readBarcodes } from 'zxing-wasm/reader';
import { backupDaily } from '../src/daily-backup.ts';
import { getDb } from '../src/db.ts';
import { morningText, runJobs } from '../src/jobs.ts';
import { rclone } from '../src/rclone.ts';
import { act, admin, book, guest, line, mustAct, unavailable, upload } from './client.ts';
import { promptPayText, qrImage, slipImage, slipText } from './qr.ts';

// ยังเรียก rclone จริง เว้นแต่เทสต์นั้นสั่งแทน
vi.mock('../src/rclone.ts', { spy: true });

const at = (iso: string) => vi.setSystemTime(new Date(iso));
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const BANK = {
  bankName: 'ธนาคารตัวอย่าง',
  bankAccountName: 'ตัวอย่าง',
  bankAccountNumber: '000-0-00000-0',
};

let person = 0;
/** แต่ละคนใช้เน็ตคนละที่ เทสต์จึงไม่ชนเพดานจำนวนครั้ง */
const newAddress = () => `203.0.113.${++person % 250}`;
const post = (path: string, body: unknown, ip = newAddress()) =>
  guest(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: JSON.stringify(body),
  });
const form = (o: object = {}) => ({
  checkIn: '2027-01-20',
  checkOut: '2027-01-21',
  cabin: true,
  campGuests: 0,
  adults: 2,
  guestName: 'ลูกค้าเว็บ',
  phone: '081-111-1111',
  total: 1000,
  requestKey: crypto.randomUUID(),
  ...o,
});
async function reserve(o: object = {}): Promise<string> {
  const res = await post('/bookings', form(o));
  if (res.status !== 201) throw new Error(JSON.stringify(res));
  return res.body.token;
}
const view = async (token: string): Promise<GuestBooking> =>
  (await guest(`/bookings/${token}`)).body;
const attach = async (token: string, image: Uint8Array, ip = newAddress()) =>
  guest(`/bookings/${token}/slips`, {
    method: 'POST',
    headers: { 'content-type': 'image/png', 'cf-connecting-ip': ip },
    body: new Uint8Array(image),
  });
/** รายการเดียวกันจากฝั่งที่บ้าน */
const home = async (token: string) =>
  (await admin('GET', `/bookings/${(await view(token)).id}`)).body;
const setSettings = (o: object) => admin('PATCH', '/settings', o);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at('2027-01-10T12:00:00+07:00');
  line.sent = [];
  line.status = 200;
  line.broken = '';
  // ลองจองโดยไม่มีกุญแจกันบอตได้เฉพาะตอนพัฒนา
  vi.stubEnv('NODE_ENV', 'development');
  await setSettings({ ...BANK, campMaxGuests: 20, webBooking: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('จองจากเว็บ', () => {
  test('จองแล้วกันวัน 15 นาที เห็นเลขบัญชี และไม่แนบสลิปวันกลับมาว่าง', async () => {
    const token = await reserve();
    expect(await view(token)).toMatchObject({
      state: 'awaiting_transfer',
      total: 1000,
      deposit: 500,
      dueAtCheckIn: 500,
      holdLeft: 15 * 60_000,
      bank: { accountNumber: BANK.bankAccountNumber },
      canAttach: true,
    });
    expect(await unavailable()).toEqual(['2027-01-20']);
    expect((await home(token)).source).toBe('web');
    at('2027-01-10T12:15:00+07:00');
    expect(await view(token)).toMatchObject({ state: 'expired', bank: null, datesStillFree: true });
    expect(await unavailable()).toEqual([]);
  });

  test('ตั้งพร้อมเพย์แล้วหน้าโอนมี QR พร้อมยอด ว่างแล้วไม่มี', async () => {
    const without = await view(await reserve());
    expect(without.bank?.qr).toBeNull();
    expect((await setSettings({ promptPayId: '123' })).status).toBe(400);
    const saved = await setSettings({ promptPayId: '000-000-0000' });
    expect(saved.body.promptPayId).toBe('0000000000');
    const token = await reserve({
      checkIn: '2027-02-01',
      checkOut: '2027-02-02',
      phone: '0822222222',
    });
    const qr = (await view(token)).bank?.qr ?? '';
    const png = Buffer.from(qr.replace('data:image/png;base64,', ''), 'base64');
    // QR ของเราเองไม่ใช่สลิป แนบกลับมาแล้วต้องรอที่บ้านยืนยัน
    expect((await attach(token, new Uint8Array(png))).body.state).toBe('awaiting_confirmation');
    // ตัวอ่านถูกเตรียมไว้ตอนแนบสลิปแล้ว อ่านรูปกลับมาได้ข้อความเดิมและยอดถูก
    const [code] = await readBarcodes(new Uint8Array(png), { formats: ['QRCode'] });
    expect(code?.text).toBe(paymentText('0000000000', 500));
    await setSettings({ promptPayId: '' });
  });

  test('จองดึกก็ 15 นาที ไม่เลื่อนไปเช้า', async () => {
    at('2027-01-10T23:50:00+07:00');
    expect((await view(await reserve())).holdLeft).toBe(15 * 60_000);
  });

  test('จองคืนเดียวกันพร้อมกัน 10 คน ได้คนเดียว', async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => post('/bookings', form({ phone: `08200000${10 + i}` }))),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(new Set(results.filter((r) => r.status !== 201).map((r) => r.body.error.code))).toEqual(
      new Set(['night_taken']),
    );
  });

  test('ส่งรหัสสุ่มเดิมซ้ำได้การจองเดิม ทั้งพร้อมกันและส่งทีหลัง', async () => {
    const same = form();
    const ip = newAddress();
    const results = await Promise.all(Array.from({ length: 5 }, () => post('/bookings', same, ip)));
    expect(new Set(results.map((r) => r.body.token)).size).toBe(1);
    // เกินจำนวนครั้งต่อชั่วโมงแล้วก็ยังได้รายการเดิม
    for (let i = 0; i < 5; i++) expect((await post('/bookings', same, ip)).status).toBe(201);
    expect((await admin('GET', '/bookings')).body).toHaveLength(1);
  });

  test('เดารหัสผิดไม่พบ และข้อมูลที่ส่งกลับไม่มีชื่อ เบอร์ โน้ต หรือประวัติ', async () => {
    const token = await reserve();
    const b = await home(token);
    await admin('PATCH', `/bookings/${b.id}`, { version: b.version, note: 'โน้ตภายใน' });
    for (const wrong of [b.id, 'x'.repeat(32), `${token}x`, '%27or%271'])
      expect((await guest(`/bookings/${wrong}`)).body).not.toHaveProperty('state');
    expect((await guest(`/bookings/${'x'.repeat(32)}`)).status).toBe(404);
    const text = JSON.stringify(await view(token));
    for (const secret of ['ลูกค้าเว็บ', '0811111111', '1111', 'โน้ตภายใน', 'activity', 'slips', token])
      expect(text).not.toContain(secret);
    // ลิงก์ของลูกค้าไม่หลุดไปที่หลังบ้านด้วย
    expect(JSON.stringify(await home(token))).not.toContain(token);
  });

  test('ส่งส่วนลด ยกเว้นมัดจำ หรือที่มามาเองไม่ได้ และราคาไม่ตรงต้องดูใหม่', async () => {
    for (const extra of [
      { adjustment: -500 },
      { waiveDeposit: true },
      { source: 'phone' },
      { note: 'x' },
      { status: 'confirmed' },
    ])
      expect((await post('/bookings', form(extra))).status).toBe(400);
    expect((await post('/bookings', form({ total: 1 }))).body.error.code).toBe('stale');
    expect(await unavailable()).toEqual([]);
  });

  test('คิดราคาให้ดูก่อนโดยไม่กันวัน และไม่รับวันที่จองบนเว็บไม่ได้', async () => {
    const { guestName, phone, total, requestKey, ...stay } = form();
    expect((await post('/quote', stay)).body).toEqual({ total: 1000, deposit: 500 });
    expect(await unavailable()).toEqual([]);
    for (const bad of [
      { checkIn: '2027-01-10', checkOut: '2027-01-11' },
      { checkOut: '2027-01-24' },
      { checkIn: '2027-08-01', checkOut: '2027-08-02' },
      { cabin: false, campGuests: 21, adults: 21 },
      { extraBeds: 1 },
    ]) {
      expect((await post('/quote', { ...stay, ...bad })).status).toBe(400);
      expect((await post('/bookings', form(bad))).status).toBe(400);
    }
  });
});

describe('รู้จักเราจากไหน', () => {
  const customerOf = async (token: string) =>
    (await admin('GET', `/customers/${(await home(token)).customerId}`)).body;
  /** ลูกค้าที่เคยจองมาแล้ว ยกเลิกรายการเดิมก่อนจึงจองบนเว็บได้อีก */
  const again = async (first: string, o: object) => {
    await mustAct(await home(first), 'cancel', { by: 'us', reason: 'ทดสอบ' });
    return reserve({ checkIn: '2027-01-22', checkOut: '2027-01-23', ...o });
  };

  test('ลูกค้าใหม่เลือกไว้ถูกบันทึกลงลูกค้า ค่าที่ไม่มีในตัวเลือกไม่รับ', async () => {
    const res = await post('/bookings', form({ heardFrom: 'radio' }));
    expect(res.status).toBe(400);
    const token = await reserve({ heardFrom: 'tiktok' });
    expect((await customerOf(token)).heardFrom).toBe('tiktok');
  });

  test('ลูกค้าเก่าที่ยังว่างได้ค่าจากการจองรอบใหม่', async () => {
    const first = await reserve();
    expect((await customerOf(first)).heardFrom).toBeNull();
    const second = await again(first, { heardFrom: 'friend' });
    expect((await customerOf(second)).heardFrom).toBe('friend');
  });

  test('ลูกค้าเก่าที่มีค่าแล้วไม่ถูกทับ', async () => {
    const first = await reserve({ heardFrom: 'facebook' });
    const second = await again(first, { heardFrom: 'google' });
    expect((await customerOf(second)).heardFrom).toBe('facebook');
  });
});

describe('เปิดและปิดรับจอง', () => {
  test('ปิดสวิตช์แล้วจองใหม่ไม่ได้ แต่คนที่จองแล้วยังดูและแนบสลิปได้', async () => {
    const token = await reserve();
    await setSettings({ webBooking: false });
    expect((await guest('/site')).body.webBooking).toBeNull();
    const res = await post(
      '/bookings',
      form({ checkIn: '2027-02-01', checkOut: '2027-02-02', phone: '0822222222' }),
    );
    expect(res).toMatchObject({ status: 429, body: { error: { code: 'limited' } } });
    expect((await attach(token, await slipImage('REF0000000000001'))).body.state).toBe('booked');
  });

  test('เปิดไม่ได้ถ้ายังไม่มีบัญชีหรือจำนวนคนของลาน และเปิดอยู่ลบออกไม่ได้', async () => {
    expect((await setSettings({ bankAccountNumber: '' })).status).toBe(400);
    expect((await setSettings({ campMaxGuests: null })).status).toBe(400);
    await setSettings({ webBooking: false });
    expect((await setSettings({ bankAccountNumber: '' })).status).toBe(200);
    expect((await setSettings({ webBooking: true })).body.error.field).toBe('bankAccountNumber');
  });

  test('เว็บบอกเลขบัญชีเฉพาะในหน้าการจอง ไม่บอกในหน้าแรก', async () => {
    const site = (await guest('/site')).body;
    expect(site.webBooking).toEqual({ campMaxGuests: 20, extraBedCount: null, botKey: '' });
    expect(JSON.stringify(site)).not.toContain(BANK.bankAccountNumber);
  });
});

describe('แนบสลิป', () => {
  test('ทันเวลาและมี QR ของสลิป จองสำเร็จและลงมัดจำให้เลย วันไม่หลุดเอง', async () => {
    const token = await reserve();
    at('2027-01-10T12:14:00+07:00');
    expect((await attach(token, await slipImage('REF0000000000001'))).body).toMatchObject({
      state: 'booked',
      bank: null,
      holdLeft: null,
    });
    at('2027-01-15T12:00:00+07:00');
    expect((await view(token)).state).toBe('booked');
    const b = await home(token);
    expect(b).toMatchObject({
      status: 'confirmed',
      paid: b.deposit,
      slips: [{ check: 'found' }],
      payments: [{ kind: 'deposit', method: 'transfer', amount: b.deposit }],
    });
    // QR ไม่ได้บอกว่าเงินเข้าจริง นับเป็นรายรับเมื่อที่บ้านเช็กแล้ว
    const money = async () => (await admin('GET', '/money?month=2027-01')).body;
    expect(await money()).toMatchObject({
      report: { income: 0 },
      unchecked: b.deposit,
      payments: [],
    });
    expect((await admin('GET', '/today')).body.month.income).toBe(0);
    await mustAct(b, 'confirm_money');
    expect(await money()).toMatchObject({ report: { income: b.deposit }, unchecked: 0 });
    expect((await admin('GET', '/today')).body.month.income).toBe(b.deposit);
    expect((await attach(token, JPG)).status).toBe(409);
  });

  test('ระบบยืนยันแล้วยังต้องเช็กเงิน ยังไม่กดจะเข้าพักไม่ได้ และเตือนจนกว่าจะกด', async () => {
    const token = await reserve();
    await attach(token, await slipImage('REF0000000000001'));
    at('2027-01-19T08:00:00+07:00');
    const today = (await admin('GET', '/today')).body;
    expect(today.slipBooked).toHaveLength(1);
    expect(morningText(today, Date.now())).toContain('เช็กเงินเข้า (ด่วน): ลูกค้าเว็บ');
    at('2027-01-20T14:00:00+07:00');
    let b = await home(token);
    for (const [action, o] of [
      ['check_in', {}],
      ['no_show', {}],
      ['receive_payment', { kind: 'balance', amount: 100 }],
      ['pay_refund', {}],
    ] as const)
      expect(await act(b, action, o)).toMatchObject({
        status: 409,
        body: { error: { message: expect.stringContaining('เช็กเงินเข้า') } },
      });
    b = await mustAct(b, 'confirm_money');
    expect(b).toMatchObject({ status: 'confirmed', paid: 500, slipAt: null });
    expect(b.activity[0]).toMatchObject({ action: 'confirm_money', detail: { amount: 500 } });
    expect((await act(b, 'confirm_money')).status).toBe(409);
    expect((await admin('GET', '/today')).body.slipBooked).toEqual([]);
    expect(await mustAct(b, 'check_in')).toMatchObject({ status: 'checked_in' });
  });

  test('ยกเลิกรายการที่ยังไม่เช็กเงินแล้วนำกลับมา ยังต้องเช็กเงินอยู่', async () => {
    const token = await reserve();
    await attach(token, await slipImage('REF0000000000001'));
    const cancelled = await mustAct(await home(token), 'cancel', { by: 'guest' });
    const b = await mustAct(cancelled, 'restore');
    expect(b).toMatchObject({ status: 'confirmed', slipAt: Date.now() });
    expect(b.actions).toContain('confirm_money');
  });

  test('ยกเลิกก่อนเช็กเงิน คืนเงินไม่ได้จนกว่าจะเช็ก และลูกค้าเห็นตามจริง', async () => {
    const token = await reserve();
    await attach(token, await slipImage('REF0000000000001'));
    expect(await view(token)).toMatchObject({ state: 'booked', moneyUnchecked: true });
    let b = await mustAct(await home(token), 'cancel', { by: 'guest' });
    expect(b).toMatchObject({ status: 'cancelled', refundDue: 500, slipAt: Date.now() });
    expect(b.actions).toEqual(expect.arrayContaining(['confirm_money', 'reject_slip']));
    expect(b.actions).not.toContain('pay_refund');
    expect((await act(b, 'pay_refund')).status).toBe(409);
    expect(await view(token)).toMatchObject({ moneyUnchecked: true, refund: null });
    const today = (await admin('GET', '/today')).body;
    expect(today).toMatchObject({ refunds: [], month: { income: 0 } });
    expect(today.slipBooked).toHaveLength(1);

    b = await mustAct(b, 'confirm_money');
    expect(b).toMatchObject({ status: 'cancelled', refundDue: 500, paid: 500, slipAt: null });
    expect((await admin('GET', '/today')).body.refunds).toHaveLength(1);
    expect(await view(token)).toMatchObject({
      moneyUnchecked: false,
      refund: { amount: 500, paidOn: null },
    });
    b = await mustAct(b, 'pay_refund');
    expect((await view(token)).refund).toEqual({ amount: 500, paidOn: '2027-01-10' });
    expect((await act(b, 'reject_slip')).status).toBe(409);
  });

  test('ยกเลิกแล้วเช็กไม่พบเงิน ไม่มียอดคืน และรายการยังเป็นยกเลิก', async () => {
    const token = await reserve();
    await attach(token, await slipImage('REF0000000000001'));
    const cancelled = await mustAct(await home(token), 'cancel', { by: 'us' });
    const b = await mustAct(cancelled, 'reject_slip');
    expect(b).toMatchObject({ status: 'cancelled', refundDue: 0, paid: 0, payments: [] });
    expect((await act(b, 'pay_refund')).status).toBe(409);
    expect((await admin('GET', '/today')).body.slipBooked).toEqual([]);
    expect(await unavailable()).toEqual([]);
    expect(await view(token)).toMatchObject({ moneyUnchecked: false, refund: null });
    // เงินเข้าทีหลังยังรับไว้ได้
    expect(b.actions).toContain('receive_late');
  });

  test('ยกเลิกช้าจนไม่มียอดคืน ก็ยังขึ้นให้เช็กเงิน และลบข้อมูลลูกค้าไม่ได้จนกว่าจะเช็ก', async () => {
    const token = await reserve();
    await attach(token, await slipImage('REF0000000000001'));
    at('2027-01-18T12:00:00+07:00');
    const b = await mustAct(await home(token), 'cancel', { by: 'guest' });
    expect(b.refundDue).toBe(0);
    expect((await admin('GET', '/today')).body.slipBooked).toHaveLength(1);
    const erase = await admin('POST', `/customers/${b.customerId}/erase`, {
      phone: '0811111111',
      others: [],
    });
    expect(erase.status).toBe(409);
    expect(JSON.stringify(erase.body)).toContain('ยังไม่ได้เช็กเงินเข้า');
    await mustAct(b, 'confirm_money');
    const today = (await admin('GET', '/today')).body;
    expect(today).toMatchObject({ slipBooked: [], refunds: [], month: { income: 500 } });
  });

  test('เบอร์เดิมมีรายการที่ยังไม่เช็กเงินได้รายการเดียว', async () => {
    const first = await reserve();
    await attach(first, await slipImage('REF0000000000001'));
    const more = { checkIn: '2027-02-01', checkOut: '2027-02-02' };
    expect(await post('/bookings', form(more))).toMatchObject({
      status: 429,
      body: { error: { code: 'limited' } },
    });
    // เบอร์อื่นไม่ติด
    await reserve({ checkIn: '2027-02-05', checkOut: '2027-02-06', phone: '0822222222' });
    await mustAct(await home(first), 'confirm_money');
    await reserve(more);
  });

  test('แนบสลิปช้าก็ข้ามเพดานต่อเบอร์ไม่ได้ แต่สลิปยังเก็บไว้ให้ที่บ้าน', async () => {
    const late = await reserve();
    at('2027-01-10T12:16:00+07:00');
    const next = await reserve({ checkIn: '2027-02-01', checkOut: '2027-02-02' });
    await attach(next, await slipImage('REF0000000000001'));
    expect((await attach(late, await slipImage('REF0000000000002'))).body).toMatchObject({
      state: 'expired',
      lateSlip: true,
    });
    expect((await admin('GET', '/today')).body.lateSlips).toHaveLength(1);
    expect(await unavailable()).toEqual(['2027-02-01']);
  });

  test('ระบบยืนยันแล้วแต่เงินไม่เข้า แจ้งปัญหาสลิปได้ มัดจำถูกเอาออกและลูกค้าต้องแนบใหม่', async () => {
    const token = await reserve();
    await attach(token, await slipImage('REF0000000000001'));
    const b = await mustAct(await home(token), 'reject_slip');
    expect(b).toMatchObject({ status: 'pending_deposit', paid: 0, payments: [], slipAt: null });
    expect((await view(token)).state).toBe('slip_rejected');
  });

  test('รูปที่ไม่มี QR ของสลิปไม่ขึ้นว่าจองสำเร็จ แต่เก็บไว้และกันวันให้', async () => {
    const broken = slipText('REF0000000000001').replace('0000001', '0000002');
    const images = [
      JPG,
      await qrImage(promptPayText),
      await qrImage('https://line.me/ti/p/example'),
      await qrImage('https://example.com/slip'),
      await qrImage(broken),
    ];
    for (const [i, image] of images.entries()) {
      const day = 10 + i * 2;
      const token = await reserve({
        checkIn: `2027-02-${day}`,
        checkOut: `2027-02-${day + 1}`,
        phone: `083000000${i}`,
      });
      expect((await attach(token, image)).body.state).toBe('awaiting_confirmation');
      const b = await home(token);
      expect(b).toMatchObject({ status: 'pending_review', slips: [{ check: 'not_found' }] });
      await mustAct(b, 'receive_deposit');
    }
    expect(await unavailable()).toHaveLength(images.length);
  });

  test('ไฟล์รูปที่บอกขนาดใหญ่ผิดปกติไม่ถูกเปิดอ่าน', async () => {
    const huge = await slipImage('REF0000000000001');
    new DataView(huge.buffer).setUint32(16, 60_000);
    new DataView(huge.buffer).setUint32(20, 60_000);
    expect((await attach(await reserve(), huge)).body.state).toBe('awaiting_confirmation');
  });

  test('สลิปที่ใช้กับการจองอื่นแล้วไม่รับ แม้ส่งมาพร้อมกัน ส่วนการจองเดิมแนบซ้ำได้', async () => {
    const slip = await slipImage('REF0000000000001');
    const a = await reserve();
    const b = await reserve({ checkIn: '2027-02-01', checkOut: '2027-02-02', phone: '0822222222' });
    const results = await Promise.all([attach(a, slip), attach(b, slip)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const [winner, loser] = results[0]?.status === 201 ? [a, b] : [b, a];
    // จองสำเร็จแล้วลูกค้าไม่ต้องแนบอีก ที่บ้านแนบใบเดิมเพิ่มได้โดยไม่นับว่าซ้ำ
    const again = await upload(`/bookings/${(await view(winner)).id}/slips`, slip, 'image/png');
    expect(again.body.slips.map((s: { check: string }) => s.check)).toEqual(['found', 'found']);
    expect((await view(loser)).state).toBe('awaiting_transfer');
    expect((await attach(loser, slip)).body.error.message).toContain('ใช้กับการจองอื่น');
    // แอดมินเห็นเงินเข้าเอง ยังแนบได้แต่มีคำเตือน
    const id = (await view(loser)).id;
    const res = await upload(`/bookings/${id}/slips`, slip, 'image/png');
    expect(res.body.slips).toMatchObject([{ check: 'reused' }]);
  });

  test('สลิปไม่ถูก ลูกค้าได้เวลาใหม่ แนบใบเดิมไม่ขึ้นว่าสำเร็จ แนบใบใหม่จึงสำเร็จ', async () => {
    const token = await reserve();
    const old = await slipImage('REF0000000000001');
    await attach(token, old);
    await mustAct(await home(token), 'reject_slip');
    expect(await view(token)).toMatchObject({
      state: 'slip_rejected',
      holdLeft: 3 * 3_600_000,
      bank: { name: BANK.bankName },
    });
    expect((await attach(token, old)).body.state).toBe('awaiting_confirmation');
    expect((await attach(token, await slipImage('REF0000000000002'))).body.state).toBe('booked');
  });

  test('แนบได้ไม่เกิน 5 รูป และรับเฉพาะรูป', async () => {
    const token = await reserve();
    const html = new TextEncoder().encode('<script>alert(1)</script>');
    expect((await attach(token, html)).status).toBe(400);
    for (let i = 0; i < 5; i++) expect((await attach(token, JPG)).status).toBe(201);
    expect((await view(token)).canAttach).toBe(false);
    expect((await attach(token, JPG)).status).toBe(409);
    expect((await attach('x'.repeat(32), JPG)).status).toBe(404);
  });
});

describe('แนบสลิปช้า', () => {
  const lateSlips = async () => (await admin('GET', '/today')).body.lateSlips;

  test('วันยังว่าง ได้วันเดิมคืนและจองสำเร็จ', async () => {
    const token = await reserve();
    at('2027-01-10T12:16:00+07:00');
    expect((await attach(token, await slipImage('REF0000000000001'))).body.state).toBe('booked');
    expect(await unavailable()).toEqual(['2027-01-20']);
    expect(await lateSlips()).toEqual([]);
  });

  test('มีคนจองไปแล้ว เก็บสลิปไว้ให้ที่บ้านเห็น เจอเงินแล้วย้ายวันได้', async () => {
    const token = await reserve();
    at('2027-01-10T12:16:00+07:00');
    const other = await book({ phone: '0899999999' });
    expect((await view(token)).datesStillFree).toBe(false);
    expect((await attach(token, await slipImage('REF0000000000001'))).body).toMatchObject({
      state: 'expired',
      lateSlip: true,
    });
    expect((await admin('GET', `/bookings/${other.id}`)).body.status).toBe('pending_deposit');
    expect(await lateSlips()).toHaveLength(1);
    const b = await mustAct(await home(token), 'receive_late', { amount: 500 });
    expect(await lateSlips()).toEqual([]);
    const moved = await admin('PATCH', `/bookings/${b.id}`, {
      version: b.version,
      checkIn: '2027-02-01',
      checkOut: '2027-02-02',
    });
    expect(moved.body.status).toBe('confirmed');
    expect(await view(token)).toMatchObject({ state: 'booked', checkIn: '2027-02-01' });
  });

  test('ช้าเกิน 24 ชม. หรือถึงวันเข้าพักแล้ว ไม่กันวันให้ แต่ยังเก็บสลิปไว้', async () => {
    const edge = await reserve();
    at('2027-01-11T12:15:00+07:00');
    expect((await attach(edge, JPG)).body.state).toBe('awaiting_confirmation');
    const token = await reserve({
      checkIn: '2027-01-30',
      checkOut: '2027-01-31',
      phone: '0822222222',
    });
    at('2027-01-12T12:30:01+07:00');
    expect(await view(token)).toMatchObject({ state: 'expired', datesStillFree: false });
    expect((await attach(token, JPG)).body.lateSlip).toBe(true);
    at('2027-01-12T23:50:00+07:00');
    const soon = await reserve({
      checkIn: '2027-01-13',
      checkOut: '2027-01-14',
      phone: '0833333333',
    });
    at('2027-01-13T00:10:00+07:00');
    expect((await attach(soon, JPG)).body).toMatchObject({ state: 'expired', lateSlip: true });
    expect(await unavailable()).toEqual(['2027-01-20']);
    expect(await lateSlips()).toHaveLength(2);
  });

  test('ตรวจแล้วไม่พบเงิน เอาออกจากเรื่องที่ต้องทำ และแนบอีกไม่ได้วันคืนเอง', async () => {
    const token = await reserve();
    at('2027-01-10T12:16:00+07:00');
    const other = await book({ phone: '0899999999' });
    await attach(token, JPG);
    let b = await home(token);
    b = await mustAct(b, 'dismiss_slip');
    expect(b.actions).not.toContain('dismiss_slip');
    expect((await act(b, 'dismiss_slip')).status).toBe(409);
    expect(await lateSlips()).toEqual([]);
    await mustAct(other, 'cancel', { by: 'guest' });
    expect((await attach(token, JPG)).body).toMatchObject({ state: 'expired', lateSlip: true });
    expect(await unavailable()).toEqual([]);
  });

  test('จองใหม่ด้วยเบอร์เดิมไว้แล้ว รายการเก่าไม่กลับมากันวันเพิ่ม', async () => {
    const old = await reserve();
    at('2027-01-10T12:16:00+07:00');
    await reserve({ checkIn: '2027-02-01', checkOut: '2027-02-02' });
    expect((await attach(old, JPG)).body).toMatchObject({ state: 'expired', lateSlip: true });
    expect(await unavailable()).toEqual(['2027-02-01']);
  });
});

describe('กันคนป่วน', () => {
  const day = (i: number) => ({
    checkIn: `2027-02-${String(1 + i * 2).padStart(2, '0')}`,
    checkOut: `2027-02-${String(2 + i * 2).padStart(2, '0')}`,
  });

  test('เบอร์เดียวกดพร้อมกัน 10 ครั้งคนละวันได้รายการเดียว แนบรูปมั่วแล้วจองต่อก็ไม่ได้', async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => post('/bookings', form(day(i)))),
    );
    const won = results.filter((r) => r.status === 201);
    expect(won).toHaveLength(1);
    await attach(won[0]?.body.token, JPG);
    // เขียนเบอร์คนละแบบก็เป็นคนเดิม
    const again = await post('/bookings', form({ ...day(12), phone: '+66811111111' }));
    expect(again.status).toBe(429);
  });

  test('คนละเบอร์จองจนเต็มเพดานทั้งเว็บ เว็บหยุดรับ ตรวจแล้วรับต่อ', async () => {
    await setSettings({ webOpenMax: 3 });
    const next = (i: number) => post('/bookings', form({ ...day(i), phone: `084000000${i}` }));
    const results = await Promise.all([0, 1, 2, 3, 4].map(next));
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect((await guest('/site')).body.webBooking).toBeNull();
    expect((await admin('GET', '/today')).body.webFull).toBe(true);
    const [first] = results.filter((r) => r.status === 201);
    await attach(first?.body.token, JPG);
    expect((await next(5)).status).toBe(429);
    await mustAct(await home(first?.body.token), 'receive_deposit');
    expect((await guest('/site')).body.webBooking).not.toBeNull();
    expect((await next(6)).status).toBe(201);
    // ปล่อยให้หมดเวลาก็รับต่อได้
    at('2027-01-10T12:15:00+07:00');
    expect((await guest('/site')).body.webBooking).not.toBeNull();
  });

  test('ที่อยู่เน็ตเดียวจองถี่ไม่ได้ คำตอบเหมือนกับตอนเบอร์ซ้ำ และครบชั่วโมงแล้วจองได้', async () => {
    const ip = '2001:db8:1:2::1';
    const bad = form({ total: 1 });
    for (let i = 0; i < 5; i++) expect((await post('/bookings', bad, ip)).status).toBe(409);
    const blocked = await post('/bookings', form(), '2001:db8:1:2:ffff::9');
    await reserve();
    const samePhone = await post('/bookings', form(day(1)));
    expect(blocked).toEqual(samePhone);
    at('2027-01-10T13:00:00+07:00');
    expect((await post('/bookings', form(), ip)).status).toBe(201);
  });

  test('แนบสลิปถี่เกินไม่ได้', async () => {
    const ip = newAddress();
    for (let i = 0; i < 10; i++) await attach('x'.repeat(32), JPG, ip);
    expect((await attach(await reserve(), JPG, ip)).status).toBe(429);
  });

  test('เปิดระบบกันบอตแล้ว ไม่ผ่านจองไม่ได้', async () => {
    vi.stubEnv('TURNSTILE_SITE_KEY', 'site');
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret');
    expect((await guest('/site')).body.webBooking.botKey).toBe('site');
    expect(JSON.stringify((await guest('/site')).body)).not.toContain('secret');
    expect((await post('/bookings', form())).status).toBe(409);
    expect((await post('/bookings', form({ botCheck: 'human' }))).status).toBe(201);
  });
});

describe('ไม่มีกุญแจกันบอต', () => {
  const on = () => setSettings({ webBooking: true });
  const setKeys = (key: string, secret: string) => {
    vi.stubEnv('TURNSTILE_SITE_KEY', key);
    vi.stubEnv('TURNSTILE_SECRET_KEY', secret);
  };
  const state = async () => (await admin('GET', '/bot-check')).body.state;

  test.each([
    ['production', 'production'],
    ['ไม่ได้ตั้ง', undefined],
    ['ค่าว่าง', ''],
    ['ค่าที่ไม่รู้จัก', 'staging'],
    ['สะกดไม่ตรง', 'Development'],
  ])('NODE_ENV เป็น %s เปิดสวิตช์ไม่ได้ และสวิตช์ที่เปิดค้างอยู่ก็จองไม่ได้', async (_, env) => {
    vi.stubEnv('NODE_ENV', env);
    expect(await state()).toBe('missing');
    expect((await guest('/site')).body.webBooking).toBeNull();
    for (const botCheck of [undefined, 'human'])
      expect(await post('/bookings', form({ botCheck }))).toMatchObject({
        status: 429,
        body: { error: { code: 'limited' } },
      });
    expect((await admin('GET', '/bookings')).body).toEqual([]);
    // เปิดค้างอยู่ยังแก้ค่าอื่นและปิดได้ แต่ปิดแล้วเปิดใหม่ไม่ได้
    expect((await setSettings({ cabinPrice: 1100 })).status).toBe(200);
    expect((await setSettings({ webBooking: false })).status).toBe(200);
    const res = await on();
    expect(res).toMatchObject({ status: 400, body: { error: { field: 'webBooking' } } });
    expect(res.body.error.message).toContain('Turnstile');
    expect((await admin('GET', '/settings')).body.webBooking).toBe(false);
  });

  test('production ต้องมีกุญแจจริงครบทั้งคู่ กุญแจทดสอบของ Cloudflare ไม่นับ', async () => {
    await setSettings({ webBooking: false });
    vi.stubEnv('NODE_ENV', 'production');
    for (const [key, secret] of [
      ['site', ''],
      ['', 'secret'],
      ['1x00000000000000000000AA', '1x0000000000000000000000000000000AA'],
      ['site', '1x0000000000000000000000000000000AA'],
    ] as const) {
      setKeys(key, secret);
      expect((await on()).status).toBe(400);
    }
    setKeys('site', 'secret');
    expect(await state()).toBe('on');
    expect((await on()).status).toBe(200);
    expect((await post('/bookings', form())).status).toBe(409);
    expect((await post('/bookings', form({ botCheck: 'human' }))).status).toBe(201);
  });

  test('ตอนพัฒนาเปิดและจองได้โดยไม่มีกุญแจ', async () => {
    await setSettings({ webBooking: false });
    expect(await state()).toBe('dev');
    expect((await on()).status).toBe(200);
    await reserve();
  });

  test('กุญแจหายหลังลูกค้าจองแล้ว ยังเปิดลิงก์และแนบสลิปได้', async () => {
    const token = await reserve();
    vi.stubEnv('NODE_ENV', 'production');
    expect((await attach(token, await slipImage('REF0000000000001'))).body.state).toBe('booked');
  });
});

describe('แจ้งเตือน', () => {
  const tick = () => runJobs(Date.now());
  const texts = () => line.sent.map((m) => m.text);
  beforeEach(async () => {
    vi.stubEnv('LINE_CHANNEL_ACCESS_TOKEN', 'token');
    vi.stubEnv('LINE_TO', 'U1');
    await setSettings({ notifyMorning: false, notifyEvening: false });
  });

  test('กดจองเฉย ๆ ไม่เตือน มีสลิปเข้าบอกครั้งเดียว ค้างเกิน 24 ชม. เตือนอีกครั้ง', async () => {
    const token = await reserve();
    await tick();
    expect(texts()).toEqual([]);
    await attach(token, JPG);
    await attach(token, JPG);
    await tick();
    await tick();
    expect(texts()).toHaveLength(1);
    expect(texts()[0]).toContain('มีสลิปเข้า: ลูกค้าเว็บ');
    expect(texts()[0]).toContain('500 บาท');
    expect(texts()[0]).not.toContain('0811111111');
    at('2027-01-11T12:00:00+07:00');
    await tick();
    await tick();
    expect(texts()).toHaveLength(2);
    expect(texts()[1]).toContain('ค้างตรวจเกิน 24 ชม.');
    // ให้แนบใหม่ เป็นสลิปรอบใหม่ที่ต้องบอกอีก
    await mustAct(await home(token), 'reject_slip');
    await attach(token, JPG);
    await tick();
    expect(texts()).toHaveLength(3);
  });

  test('LINE ล่ม จองและแนบสลิปได้ ขึ้นเตือนในแดชบอร์ด กลับมาแล้วส่งให้เอง', async () => {
    const problems = async () => (await admin('GET', '/today')).body.problems;
    const token = await reserve();
    line.status = 500;
    expect((await attach(token, JPG)).status).toBe(201);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(tick()).rejects.toThrow('LINE');
    expect(await problems()).toMatchObject([{ key: 'line', at: Date.now() }]);
    line.status = 200;
    await tick();
    expect(texts()).toHaveLength(1);
    expect(await problems()).toEqual([]);
  });

  test('แนบช้าและวันไม่ว่าง กับเต็มเพดาน เตือนทาง LINE', async () => {
    const token = await reserve();
    at('2027-01-10T12:16:00+07:00');
    await book({ phone: '0899999999' });
    await attach(token, JPG);
    await tick();
    expect(texts()).toHaveLength(1);
    expect(texts()[0]).toContain('วันเดิมหลุดไปแล้ว');
    await setSettings({ webOpenMax: 1 });
    await reserve({ checkIn: '2027-02-01', checkOut: '2027-02-02' });
    await tick();
    await tick();
    expect(texts()).toHaveLength(2);
    expect(texts()[1]).toContain('เต็มเพดาน');
  });

  test('ทุกเย็นส่งคืนที่จองและคืนที่ปิด 14 วัน ครั้งเดียว ไม่มีเบอร์ลูกค้า', async () => {
    await setSettings({ notifyEvening: true });
    await reserve({ checkIn: '2027-01-12', checkOut: '2027-01-14', total: 2000 });
    await admin('POST', '/closures', { from: '2027-01-15', to: '2027-01-15', reason: 'ซ่อม' });
    await tick();
    expect(texts()).toEqual([]);
    at('2027-01-10T12:10:00+07:00');
    const b = (await admin('GET', '/bookings')).body[0];
    await mustAct(b, 'waive_deposit');
    at('2027-01-10T18:00:00+07:00');
    await tick();
    await tick();
    expect(texts()).toHaveLength(1);
    const rows = String(texts()[0]).split('\n');
    expect(rows).toHaveLength(15);
    expect(rows.filter((r) => r.endsWith('ลูกค้าเว็บ'))).toHaveLength(2);
    expect(rows.filter((r) => r.endsWith('ปิด ซ่อม'))).toHaveLength(1);
    expect(rows.filter((r) => r.endsWith('ว่าง'))).toHaveLength(11);
    expect(texts()[0]).not.toContain('0811111111');
  });
});

describe('สำรองทุกวัน', () => {
  let folder = '';
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'rkn-daily-'));
    vi.stubEnv('BACKUP_DIR', folder);
  });
  afterEach(async () => {
    vi.mocked(rclone).mockReset();
    await rm(folder, { recursive: true, force: true });
  });
  const run = () => backupDaily(getDb(), Date.now());

  test('วันละไฟล์ เก็บ 14 ไฟล์ล่าสุด และไม่ลบไฟล์สำรองแบบอื่น', async () => {
    await writeFile(join(folder, 'before-update-2020-01-01.sql.gz'), '');
    for (let i = 10; i < 25; i++)
      await writeFile(join(folder, `daily-2026-12-${i}-01-00-00.sql.gz`), '');
    await run();
    await run();
    const files = (await readdir(folder)).sort();
    expect(files.filter((f) => f.startsWith('daily-'))).toHaveLength(14);
    expect(files).toContain('before-update-2020-01-01.sql.gz');
    expect(files.filter((f) => f.startsWith('daily-2027'))).toHaveLength(1);
    at('2027-01-11T12:00:00+07:00');
    await run();
    expect((await readdir(folder)).filter((f) => f.startsWith('daily-2027'))).toHaveLength(2);
  });

  test('ลองใหม่หลายรอบในวันเดียว ไฟล์ของวันก่อนยังอยู่', async () => {
    await writeFile(join(folder, 'daily-2027-01-08-01-00-00.sql.gz'), '');
    for (let i = 10; i < 24; i++)
      await writeFile(join(folder, `daily-2027-01-09-${i}-00-00.sql.gz`), '');
    await run();
    const files = await readdir(folder);
    expect(files).toContain('daily-2027-01-08-01-00-00.sql.gz');
    expect(files.filter((f) => f.startsWith('daily-2027-01-09'))).toEqual([
      'daily-2027-01-09-23-00-00.sql.gz',
    ]);
  });

  test('กู้อยู่ตอนถึงรอบสำรอง ป้ายไม่ถูกนับเป็นไฟล์สำรอง และไฟล์ที่กำลังใช้ไม่ถูกลบ', async () => {
    const put = (name: string) => writeFile(join(folder, name), '');
    const used = 'daily-2026-12-01-01-00-00.sql.gz';
    await put(used);
    for (let i = 10; i < 25; i++) await put(`daily-2026-12-${i}-01-00-00.sql.gz`);
    const latest = 'daily-2026-12-24-01-00-00.sql.gz';
    const label = async (name: string, at: number) => {
      await put(`${name}.in-use`);
      await utimes(join(folder, `${name}.in-use`), new Date(at), new Date(at));
    };
    await label(used, Date.now());
    // เครื่องดับระหว่างกู้ ป้ายค้างอยู่
    await label(latest, Date.now() - 2 * 86_400_000);
    await run();
    const files = await readdir(folder);
    expect(files).toContain(latest);
    expect(files).toContain(used);
    expect(files.filter((f) => /^daily-.*gz$/.test(f))).toHaveLength(15);

    // ป้ายที่ค้างเกินวันไม่กันไฟล์ไว้ตลอดไป และหายไปพร้อมไฟล์
    at('2027-01-13T12:00:00+07:00');
    await run();
    const later = await readdir(folder);
    expect(later.filter((f) => f.startsWith(used))).toEqual([]);
    expect(later.filter((f) => /^daily-.*gz$/.test(f))).toHaveLength(14);
  });

  test('ลบเฉพาะไฟล์ที่ชื่อครบตามที่ระบบตั้ง ไฟล์ที่คนตั้งชื่อเองไม่นับและไม่ลบ', async () => {
    const own = [
      'daily-2027-01-10-ก่อนแก้.sql.gz',
      'daily-note.txt',
      'daily-2027-01-10-23-59-59.sql',
    ];
    for (const name of own) await writeFile(join(folder, name), '');
    for (const h of ['01', '02'])
      await writeFile(join(folder, `daily-2026-12-20-${h}-00-00.sql.gz`), '');
    await run();
    const files = await readdir(folder);
    expect(files).toEqual(expect.arrayContaining(own));
    expect(files.filter((f) => f.startsWith('daily-2026'))).toEqual([
      'daily-2026-12-20-02-00-00.sql.gz',
    ]);
  });

  test('สำรองไม่ได้ เตือนใน LINE ครั้งเดียวและในแดชบอร์ด แล้วลองใหม่จนสำเร็จ', async () => {
    vi.stubEnv('LINE_CHANNEL_ACCESS_TOKEN', 'token');
    vi.stubEnv('LINE_TO', 'U1');
    const file = join(folder, 'file');
    await writeFile(file, '');
    vi.stubEnv('BACKUP_DIR', file);
    await expect(run()).rejects.toThrow();
    await expect(run()).rejects.toThrow();
    expect(line.sent).toHaveLength(1);
    expect((await admin('GET', '/today')).body.problems).toMatchObject([{ key: 'backup' }]);
    vi.stubEnv('BACKUP_DIR', folder);
    await run();
    expect((await admin('GET', '/today')).body.problems).toEqual([]);
  });

  const gone = 'daily-2026-01-01-01-00-00.sql.gz';

  test('สั่งลบถาวรเฉพาะตอนลบสำเนาที่ครบอายุ คำสั่งอื่นไม่ได้ตัวเลือกนี้ และไม่สั่งล้างถังขยะ', async () => {
    // Windows เปิดสคริปต์ที่ทำแทน rclone ไม่ได้ จึงดักที่ฟังก์ชัน
    vi.mocked(rclone).mockResolvedValue('');
    vi.stubEnv('BACKUP_REMOTE', 'backup:');
    await run();
    const lines = vi.mocked(rclone).mock.calls.map((args) => args.join(' '));
    const permanent = lines.filter((l) => l.includes('trash'));
    expect(permanent).toHaveLength(1);
    expect(permanent[0]).toMatch(/^delete backup: .*--min-age 90d .*--drive-use-trash=false$/);
    expect(lines.join()).not.toMatch(/cleanup|purge/);
  });

  // ใช้ rclone จริงกับโฟลเดอร์ในเครื่อง เครื่องที่ไม่มี rclone ข้ามข้อนี้
  test.skipIf(spawnSync('rclone', ['version']).error)(
    'ผ่าน crypt จริง ลบเฉพาะสำเนาประจำวันที่เกิน 90 วัน ไฟล์อื่นและโฟลเดอร์ย่อยอยู่ครบ',
    async () => {
      const away = join(folder, 'away');
      const source = join(folder, 'source');
      vi.stubEnv('RCLONE_CONFIG', join(folder, 'rclone.conf'));
      await rclone(
        'config',
        'create',
        'backup',
        'crypt',
        `remote=${away}`,
        'password=x',
        '--obscure',
      );
      await mkdir(join(source, 'sub'), { recursive: true });
      const put = async (name: string, days: number) => {
        await writeFile(join(source, name), 'x');
        const time = new Date(performance.timeOrigin + performance.now() - days * 86_400_000);
        await utimes(join(source, name), time, time);
      };
      const kept = [
        'daily-2026-10-01-01-00-00.sql.gz',
        'daily-2026-01-01-ก่อนแก้.sql.gz',
        'daily-2026-01-01-01-00-00.sql.gz.txt',
        'my-daily-2026-01-01-01-00-00.sql.gz',
        'daily-note.txt',
        'rkn-2026-01-01-01-00-00.sql.gz',
        `sub/${gone}`,
      ];
      for (const name of kept) await put(name, 200);
      await put('daily-2026-10-01-01-00-00.sql.gz', 89);
      await put(gone, 91);
      const list = { version: 1, entries: [] };
      await writeFile(join(source, 'erased-list.json'), JSON.stringify(list));
      await utimes(join(source, 'erased-list.json'), 1, 1);
      await rclone('copy', source, 'backup:');

      vi.stubEnv('BACKUP_REMOTE', 'backup:');
      await run();
      const left = (await rclone('lsf', 'backup:', '-R', '--files-only')).trim().split('\n');
      const today = left.filter((f) => f.startsWith('daily-2027-01-10'));
      expect(today).toHaveLength(1);
      expect(left.sort()).toEqual([...kept, 'erased-list.json', ...today].sort());
    },
  );

  test('ส่งออกนอกบ้านไม่ได้ถือว่ายังไม่สำเร็จ', async () => {
    vi.stubEnv('BACKUP_REMOTE', 'none:x');
    vi.stubEnv('PATH', '');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(run()).rejects.toThrow('นอกบ้าน');
    expect((await admin('GET', '/today')).body.problems[0].message).toContain('นอกบ้าน');
  });
});
