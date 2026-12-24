import { existsSync } from 'node:fs';
import { backup, restore } from '../src/backup.ts';
import { whileInUse } from '../src/backup-files.ts';
import { appliedMigration } from '../src/migrate.ts';
import { databaseUrl } from '../src/url.ts';
import { withDatabase } from './run.ts';

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error(
    file
      ? `ไม่พบไฟล์ ${file}`
      : 'ใส่ชื่อไฟล์ด้วย เช่น pnpm db:restore backups/rkn-2027-01-31-12-00-00.sql.gz',
  );
  process.exit(1);
}
await withDatabase(
  () =>
    whileInUse(file, async () => {
      const url = databaseUrl();
      // เลือกไฟล์ผิดยังกลับมาได้ เครื่องใหม่ที่ยังว่างไม่มีอะไรให้สำรอง
      if ((await appliedMigration(url)) !== null)
        console.log(`สำรองข้อมูลปัจจุบันไว้ก่อน: ${await backup(url, 'before-restore')}`);
      await restore(url, file);
      console.log(`กู้จาก ${file} แล้ว`);
    }),
  { upgrade: false },
);
