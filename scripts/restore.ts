import { access } from 'node:fs/promises';
import { backup, restore } from './postgres.ts';

const file = process.argv[2];
if (!file) {
  console.error('ใส่ชื่อไฟล์ด้วย เช่น pnpm db:restore backups/rkn-2027-01-31-12-00-00.dump');
  process.exit(1);
}
try {
  await access(file);
  // เลือกไฟล์ผิดยังกลับมาได้
  console.log(`สำรองข้อมูลปัจจุบันไว้ก่อน: ${await backup('before-restore')}`);
  await restore(file);
  console.log(`กู้จาก ${file} แล้ว`);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
