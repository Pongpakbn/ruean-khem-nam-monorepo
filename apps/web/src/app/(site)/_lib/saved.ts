const KEY = 'rkn-booking';

// บางเครื่องปิดการจำข้อมูลของเว็บไว้ จำไม่ได้ก็ยังต้องจองได้

/** ลิงก์การจองล่าสุดของเครื่องนี้ ไว้กลับไปแนบสลิปต่อเมื่อเผลอปิดหน้า */
export function savedBooking(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveBooking(token: string) {
  try {
    localStorage.setItem(KEY, token);
  } catch {}
}

/** ลบเฉพาะรายการนี้ เครื่องเดียวกันอาจจองรายการใหม่ไว้แล้ว */
export function forgetBooking(token: string) {
  try {
    if (localStorage.getItem(KEY) === token) localStorage.removeItem(KEY);
  } catch {}
}
