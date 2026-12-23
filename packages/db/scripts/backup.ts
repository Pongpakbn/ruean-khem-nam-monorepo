import { backup } from '../src/backup.ts';
import { databaseUrl } from '../src/url.ts';
import { withDatabase } from './run.ts';

await withDatabase(async () => console.log(`สำรองแล้ว: ${await backup(databaseUrl())}`));
