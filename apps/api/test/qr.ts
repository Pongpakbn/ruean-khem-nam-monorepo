import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { crc16 } from '@rkn/shared';
import { prepareZXingModule, writeBarcode } from 'zxing-wasm/writer';

const wasm = await readFile(
  fileURLToPath(import.meta.resolve('zxing-wasm/writer/zxing_writer.wasm')),
);
await prepareZXingModule({
  overrides: { wasmBinary: new Uint8Array(wasm).buffer },
  fireImmediately: true,
});

/** รูป PNG ที่มี QR ของข้อความนี้ สร้างขึ้นเองทั้งหมด ไม่ใช่สลิปจริง */
export async function qrImage(text: string): Promise<Uint8Array> {
  const { image, error } = await writeBarcode(text, { format: 'QRCode', scale: 4 });
  if (!image) throw new Error(error);
  return new Uint8Array(await image.arrayBuffer());
}

const field = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value;
export const signed = (body: string) => `${body}9104${crc16(`${body}9104`)}`;
export const slipText = (ref: string) =>
  signed(
    field('00', field('00', '000001') + field('01', '004') + field('02', ref)) + field('51', 'TH'),
  );
export const slipImage = (ref: string) => qrImage(slipText(ref));
export const promptPayText = signed(
  field('00', '01') +
    field('01', '11') +
    field('29', field('00', 'A000000677010111') + field('01', '0066000000000')) +
    field('53', '764') +
    field('58', 'TH'),
);
