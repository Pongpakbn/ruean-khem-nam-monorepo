export const TIME_ZONE = 'Asia/Bangkok';

const bangkokDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** วันที่ตามเวลาไทยแบบ YYYY-MM-DD เพราะเซิร์ฟเวอร์ของ Cloudflare ใช้เวลา UTC */
export const todayInThailand = (now: Date = new Date()): string => bangkokDate.format(now);
