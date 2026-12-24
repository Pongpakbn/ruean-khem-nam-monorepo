import { backup } from '../src/backup.ts';
import { appliedMigration } from '../src/migrate.ts';
import { databaseUrl } from '../src/url.ts';
import { withDatabase } from './run.ts';

await withDatabase(
  async () => {
    const url = databaseUrl();
    if ((await appliedMigration(url)) === null) throw new Error('ฐานข้อมูลยังว่าง ไม่มีอะไรให้สำรอง');
    console.log(`สำรองแล้ว: ${await backup(url)}`);
  },
  { upgrade: false },
);
