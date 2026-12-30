import { bookings } from '@rkn/db/schema';
import {
  type BotCheckState,
  commonFeeOf,
  type GuestBooking,
  type GuestState,
  hasLateMoney,
  isMoneyUnchecked,
  missingForWeb,
  nightsOf,
  type PublicSite,
  quote,
  ratesOf,
  refundOwed,
  type Settings,
  todayInThailand,
  type WebBooking,
  type WebQuote,
  type WebStay,
  webStayProblem,
} from '@rkn/shared';
import { eq } from 'drizzle-orm';
import {
  attachSlip,
  canRetake,
  createBooking,
  getBooking,
  guestCanAttach,
  webOpen,
} from './bookings.ts';
import type { Context } from './context.ts';
import { type Db, expireHolds, loadHolidays, loadSettings, takenAmong } from './db.ts';
import type { Image } from './files.ts';
import { AppError } from './http.ts';
import { webBusy } from './limits.ts';
import { promptPayQr } from './promptpay-qr.ts';

// เช็กแบบนี้เท่านั้น ไม่ได้ตั้ง NODE_ENV หรือตั้งเป็นค่าอื่นถือว่าใช้จริง มีแค่ pnpm dev ที่ตั้งเป็น development
const isDev = () => process.env.NODE_ENV === 'development';

/** กุญแจทดสอบที่ Cloudflare แจกให้ทุกคน เช่น 1x0000 ใช้แล้วผ่านหมดแม้เป็นบอต */
const TEST_KEY = /^[123]x0{10}/;

/** รหัสของระบบกันบอต (Cloudflare Turnstile) ใส่ครบทั้งคู่จึงเปิดใช้ */
const botCheck = () => {
  const { TURNSTILE_SITE_KEY: key = '', TURNSTILE_SECRET_KEY: secret = '' } = process.env;
  const fake = TEST_KEY.test(key) || TEST_KEY.test(secret);
  return key && secret && (!fake || isDev()) ? { key, secret } : null;
};

export function botCheckState(): BotCheckState {
  if (botCheck()) return 'on';
  return isDev() ? 'dev' : 'missing';
}

/** สวิตช์เปิดค้างอยู่แต่กุญแจกันบอตหาย ถือว่าปิด */
const isOpen = (s: Settings) =>
  s.webBooking && missingForWeb(s).length === 0 && botCheckState() !== 'missing';

/** เว็บหยุดรับจองเองเมื่อรายการที่ยังไม่จบเต็มเพดาน */
export async function webFull(db: Db, s: Settings): Promise<boolean> {
  return isOpen(s) && (await webOpen(db)).length >= s.webOpenMax;
}

/** สิ่งที่ฟอร์มจองต้องรู้ จองบนเว็บไม่ได้คืน null */
export async function webBookingFor(
  { db, now }: Pick<Context, 'db' | 'now'>,
  s: Settings,
): Promise<PublicSite['webBooking']> {
  if (!isOpen(s)) return null;
  await expireHolds(db, now);
  if (await webFull(db, s)) return null;
  return {
    campMaxGuests: s.campMaxGuests,
    extraBedCount: s.extraBedPrice === null ? null : s.extraBedCount,
    botKey: botCheck()?.key ?? '',
  };
}

function checkStay(stay: WebStay, now: number, settings: Settings) {
  const problem = webStayProblem(stay, todayInThailand(now), settings);
  if (problem) throw new AppError('invalid', problem.message, { field: problem.field });
}

export async function quoteStay({ db, now }: Context, stay: WebStay): Promise<WebQuote> {
  const [settings, holidays] = await Promise.all([
    loadSettings(db),
    loadHolidays(db, stay.checkIn, stay.checkOut),
  ]);
  checkStay(stay, now, settings);
  const { total, deposit } = quote(stay, ratesOf(settings), holidays);
  return { total, deposit };
}

async function passBotCheck(answer: string | undefined) {
  const check = botCheck();
  if (!check) {
    if (botCheckState() === 'dev') return;
    throw webBusy();
  }
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret: check.secret, response: answer ?? '' }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  const result = (await res?.json().catch(() => null)) as { success?: boolean } | null | undefined;
  if (result?.success !== true)
    throw new AppError('not_allowed', 'ตรวจว่าไม่ใช่บอตไม่ผ่าน ลองกดจองอีกครั้ง');
}

/** การจองที่เกิดจากการกดครั้งเดียวกัน กดซ้ำหรือเน็ตหลุดแล้วส่งใหม่จึงได้รายการเดิม */
export async function bookedWith(db: Db, requestKey: string): Promise<{ token: string } | null> {
  const [row] = await db
    .select({ token: bookings.publicToken })
    .from(bookings)
    .where(eq(bookings.requestKey, requestKey));
  return row?.token ? { token: row.token } : null;
}

export async function bookFromWeb(ctx: Context, input: WebBooking): Promise<{ token: string }> {
  const { db, now } = ctx;
  const { total, requestKey, botCheck: answer, guestName, phone, heardFrom, ...stay } = input;
  const settings = await loadSettings(db);
  if (!isOpen(settings)) throw webBusy();
  checkStay(stay, now, settings);
  await passBotCheck(answer);
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url');
  try {
    await createBooking(
      ctx,
      { ...stay, guestName, phone, note: '', adjustment: 0, source: 'other', waiveDeposit: false },
      { token, requestKey, openMax: settings.webOpenMax, seenTotal: total, heardFrom },
    );
    return { token };
  } catch (error) {
    // กดสองครั้งพร้อมกัน ครั้งที่แพ้เห็นว่าวันไม่ว่าง ทั้งที่คนที่ได้ไปคือตัวเอง
    const same = await bookedWith(db, requestKey);
    if (same) return same;
    throw error;
  }
}

async function idOf(db: Db, token: string): Promise<string> {
  const [row] = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(eq(bookings.publicToken, token));
  if (!row) throw new AppError('not_found', 'ไม่พบการจองนี้');
  return row.id;
}

type Detail = Awaited<ReturnType<typeof getBooking>>;

function stateOf(b: Detail): GuestState {
  const has = (check: Detail['slips'][number]['check']) => b.slips.some((s) => s.check === check);
  switch (b.status) {
    case 'pending_deposit':
      return has('rejected') ? 'slip_rejected' : 'awaiting_transfer';
    case 'pending_review':
      return has('found') ? 'booked' : 'awaiting_confirmation';
    case 'confirmed':
    case 'checked_in':
    case 'checked_out':
      return 'booked';
    case 'expired':
      return 'expired';
    default:
      return 'cancelled';
  }
}

/** ยอดที่คืนแล้วหรือจะคืน ไม่บอกตัวเลขจนกว่าจะเช็กว่าเงินเข้าจริง */
function refundOf(b: Detail): GuestBooking['refund'] {
  if (!['cancelled', 'no_show', 'expired'].includes(b.status) || isMoneyUnchecked(b)) return null;
  // โอนมาหลังหมดเวลายังเลือกย้ายวันแทนได้ จึงยังไม่บอกว่าจะคืน
  const owed = hasLateMoney(b) ? 0 : refundOwed(b);
  if (owed > 0) return { amount: owed, paidOn: null };
  const paid = b.payments.filter((p) => p.kind === 'refund');
  const last = paid.at(-1);
  if (!last || hasLateMoney(b)) return null;
  return { amount: paid.reduce((sum, p) => sum + p.amount, 0), paidOn: last.paidOn };
}

export async function viewBooking(ctx: Context, token: string): Promise<GuestBooking> {
  const { db, now } = ctx;
  const id = await idOf(db, token);
  const [b, settings] = await Promise.all([getBooking(ctx, id), loadSettings(db)]);
  const state = stateOf(b);
  const toPay = state === 'awaiting_transfer' || state === 'slip_rejected';
  const lateSlip = b.status === 'expired' && (b.slipAt !== null || b.paid > 0);
  const datesStillFree =
    !lateSlip &&
    canRetake(b, now) &&
    (await takenAmong(db, nightsOf(b.checkIn, b.checkOut))).length === 0;
  const bank = toPay
    ? {
        name: settings.bankName,
        accountName: settings.bankAccountName,
        accountNumber: settings.bankAccountNumber,
        qr: settings.promptPayId ? await promptPayQr(settings.promptPayId, b.deposit) : null,
      }
    : null;
  return {
    id,
    state,
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    cabin: b.cabin,
    campGuests: b.campGuests,
    extraBeds: b.extraBeds,
    adults: b.adults,
    children: b.children,
    total: b.total,
    commonFee: commonFeeOf(b, b.rates),
    deposit: b.deposit,
    dueAtCheckIn: b.total - b.writtenOff - (b.paid || b.deposit),
    holdLeft: b.holdExpiresAt === null ? null : Math.max(0, b.holdExpiresAt - now),
    bank,
    canAttach: guestCanAttach(b.status, b.slips.length),
    datesStillFree,
    lateSlip,
    moneyUnchecked: isMoneyUnchecked(b),
    refund: refundOf(b),
  };
}

export async function attachGuestSlip(ctx: Context, token: string, image: Image) {
  await attachSlip(ctx, await idOf(ctx.db, token), image, true);
  return viewBooking(ctx, token);
}
