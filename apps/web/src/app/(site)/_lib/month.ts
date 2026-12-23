import { addDays, addMonths, nightsOf } from '@rkn/shared';

export const monthOf = (date: string) => `${date.slice(0, 7)}-01`;
export const monthEnd = (month: string) => addDays(addMonths(month, 1), -1);

/** อาทิตย์เป็น 0 */
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** คืนทั้งเดือน blanks คือช่องว่างหน้าวันที่ 1 */
export const monthDaysOf = (month: string) => ({
  blanks: weekday(month),
  nights: nightsOf(month, addMonths(month, 1)),
});

export type NightState = 'past' | 'unknown' | 'full' | 'free';

/** full เป็น null คือยังโหลดไม่เสร็จหรือโหลดไม่ได้ */
export function nightState(
  night: string,
  today: string,
  full: ReadonlySet<string> | null,
): NightState {
  if (night < today) return 'past';
  if (!full) return 'unknown';
  return full.has(night) ? 'full' : 'free';
}
