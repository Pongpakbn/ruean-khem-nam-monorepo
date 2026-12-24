import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { slipRefOf } from '@rkn/shared';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import type { Image } from './files.ts';

/** รูปจากมือถือไม่เกินนี้ ไฟล์เล็กที่ขยายแล้วใหญ่ผิดปกติจะกินหน่วยความจำจนระบบล่ม จึงไม่เปิดอ่าน */
const MAX_PIXELS = 40_000_000;

/** ขนาดภาพจากหัวไฟล์ JPEG โดยไม่ต้องขยายทั้งภาพ */
function jpegPixels(b: Buffer): number | null {
  for (let at = 2; at + 9 < b.length && b[at] === 0xff; ) {
    const marker = b[at + 1] ?? 0;
    // C4 C8 CC อยู่ในช่วงเดียวกันแต่ไม่ใช่หัวที่บอกขนาด
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return b.readUInt16BE(at + 5) * b.readUInt16BE(at + 7);
    at += 2 + b.readUInt16BE(at + 2);
  }
  return null;
}

const pixelsOf = ({ mime, data }: Image): number | null => {
  if (mime === 'image/jpeg') return jpegPixels(data);
  if (mime === 'image/png' && data.length > 24)
    return data.readUInt32BE(16) * data.readUInt32BE(20);
  return null;
};

let ready: Promise<unknown> | undefined;
/** ใช้ตัวอ่านที่อยู่ในเครื่อง ค่าเดิมของไลบรารีโหลดจากเน็ต */
function prepare() {
  ready ??= readFile(
    fileURLToPath(import.meta.resolve('zxing-wasm/reader/zxing_reader.wasm')),
  ).then((file) =>
    prepareZXingModule({
      overrides: { wasmBinary: new Uint8Array(file).buffer },
      fireImmediately: true,
    }),
  );
  return ready;
}

/**
 * เลขอ้างอิงของสลิปจาก QR ในรูป อ่านในเครื่องเราเอง ไม่ส่งรูปออกไปไหน
 * อ่านไม่ได้ไม่ว่าเพราะอะไรถือว่าไม่พบ QR รูปยังต้องเก็บไว้ให้ที่บ้านดูเสมอ
 */
export async function readSlipRef(image: Image): Promise<string | null> {
  const pixels = pixelsOf(image);
  if (pixels === null || pixels > MAX_PIXELS) return null;
  try {
    await prepare();
    const codes = await readBarcodes(new Uint8Array(image.data), {
      formats: ['QRCode'],
      tryHarder: true,
      maxNumberOfSymbols: 10,
    });
    for (const code of codes) {
      const ref = slipRefOf(code.text);
      if (ref) return ref;
    }
  } catch (error) {
    console.error('อ่าน QR ของสลิปไม่ได้', error);
  }
  return null;
}
