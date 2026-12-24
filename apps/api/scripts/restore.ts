import { existsSync } from 'node:fs';
import { withDatabase } from '@rkn/db/run';
import { databaseUrl } from '@rkn/db/url';
import { restoreBackup, WITHOUT_LIST } from '../src/restore.ts';

const args = process.argv.slice(2);
const file = args.find((arg) => arg !== WITHOUT_LIST);
if (!file || !existsSync(file)) {
  console.error(
    file
      ? `ไม่พบไฟล์ ${file}`
      : 'ใส่ชื่อไฟล์ด้วย เช่น pnpm db:restore backups/rkn-2027-01-31-12-00-00.sql.gz',
  );
  process.exit(1);
}
await withDatabase(
  async () => {
    for (const note of await restoreBackup(databaseUrl(), file, args.includes(WITHOUT_LIST)))
      console.log(note);
    console.log(`กู้จาก ${file} แล้ว`);
  },
  { upgrade: false },
);
