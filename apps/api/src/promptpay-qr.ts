import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promptPayText } from '@rkn/shared';
import { prepareZXingModule, writeBarcode } from 'zxing-wasm/writer';

let ready: Promise<unknown> | undefined;
/** ใช้ตัววาดที่อยู่ในเครื่อง ค่าเดิมของไลบรารีโหลดจากเน็ต */
function prepare() {
  ready ??= readFile(fileURLToPath(import.meta.resolve('zxing-wasm/writer/zxing_writer.wasm')))
    .then((file) =>
      prepareZXingModule({
        overrides: { wasmBinary: new Uint8Array(file).buffer },
        fireImmediately: true,
      }),
    )
    // โหลดพลาดครั้งเดียว ครั้งหน้าต้องลองใหม่ได้
    .catch((error) => {
      ready = undefined;
      throw error;
    });
  return ready;
}

/**
 * รูป QR พร้อมเพย์เป็น data URL วาดในเครื่องเราเอง ไม่เรียกบริการภายนอก
 * วาดไม่ได้คืน null หน้าโอนยังมีเลขบัญชีให้ใช้
 */
export async function promptPayQr(id: string, baht: number): Promise<string | null> {
  try {
    await prepare();
    const { image, error } = await writeBarcode(promptPayText(id, baht), {
      format: 'QRCode',
      // ใหญ่พอให้บันทึกแล้วแอปธนาคารอ่านจากรูปได้
      scale: 10,
      options: 'ecLevel=M',
    });
    if (!image) throw new Error(error);
    return `data:image/png;base64,${Buffer.from(await image.arrayBuffer()).toString('base64')}`;
  } catch (error) {
    console.error('วาด QR พร้อมเพย์ไม่ได้', error);
    return null;
  }
}
