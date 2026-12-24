/** แยกข้อความแบบ EMV: รหัส 2 หลัก ความยาว 2 หลัก แล้วตามด้วยค่า อ่านไม่ลงตัวคืน null */
function fieldsOf(text: string): Map<string, string> | null {
  const fields = new Map<string, string>();
  for (let at = 0; at < text.length; ) {
    const head = /^(\d{2})(\d{2})$/.exec(text.slice(at, at + 4));
    if (!head) return null;
    const value = text.slice(at + 4, at + 4 + Number(head[2]));
    if (value.length !== Number(head[2])) return null;
    fields.set(String(head[1]), value);
    at += 4 + value.length;
  }
  return fields;
}

/** CRC-16/CCITT-FALSE ตามมาตรฐาน EMV ทั้ง QR รับเงินและ QR ของสลิปใช้ตัวนี้ */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (const char of text) {
    crc ^= char.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
  }
  return (crc & 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

/**
 * เลขอ้างอิงจาก QR ที่ธนาคารใส่บนสลิป เป็น "รหัสธนาคาร:เลขอ้างอิง" ไม่ใช่ QR แบบนี้คืน null
 * QR รับเงินก็เป็น EMV และรหัสตรวจสอบถูกต้องเหมือนกัน ต่างกันที่ช่อง 00 ของสลิปมีช่องย่อยข้างใน
 * QR นี้บอกแค่ว่ามีการโอนเลขนี้ ไม่บอกยอดหรือผู้รับ
 */
export function slipRefOf(text: string): string | null {
  if (!/^[\x20-\x7e]{20,200}$/.test(text)) return null;
  const fields = fieldsOf(text);
  if (fields?.get('51') !== 'TH') return null;
  if (fields.get('91')?.toUpperCase() !== crc16(text.slice(0, -4))) return null;
  const slip = fieldsOf(fields.get('00') ?? '');
  const bank = slip?.get('01') ?? '';
  const ref = slip?.get('02') ?? '';
  if (slip?.get('00') !== '000001' || !/^\d{3}$/.test(bank) || !/^[A-Za-z0-9]{8,40}$/.test(ref))
    return null;
  return `${bank}:${ref}`;
}
